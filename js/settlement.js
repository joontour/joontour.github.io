/* =============================================================
   준투어 — 정산서 (settlement.html)
   -------------------------------------------------------------
   ▶ 데이터 : Supabase (joontour-board · public.settlements)
   ▶ 권한  : site_admins 에 등록된 관리자 이메일만 읽기/쓰기 (RLS)
   ▶ 입금  : NH / KB 표 · 은행 거래내역 붙여넣기로 줄 단위 자동 정리
   ▶ 출금  : 항목별 NH / KB · 항공 소계 자동
   ▶ 계산  : 수익 = 입금 합계 − 출금 합계  (DB 저장 안 함)
   ▶ 총 여행요금 = 1인 여행요금 × 인원 + 추가비용 (상단 표 맨 오른쪽, 자동 표시)
   ▶ 인쇄  : @page A4 portrait 10mm · #paper 만 1장 출력
   ============================================================= */
(function () {
  'use strict';

  const SUPABASE_URL = 'https://lexomgfpawzxqoqbzrfp.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxleG9tZ2ZwYXd6eHFvcWJ6cmZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMzk0NzYsImV4cCI6MjExMTcxNTQ3Nn0.bL-TJprbdzyIMvLMdZytcjaNebX-q2AG_EHWj4T-m6c';

  /* 기본 출금 행 — 항공 2줄(소계 포함) · 지상비 · 잔금 · 비자 · 보험 */
  const DEFAULT_WD = [
    { item: '항공', nh: null, kb: null, memo: '' },
    { item: '항공', nh: null, kb: null, memo: '' },
    { item: '지상비', nh: null, kb: null, memo: '' },
    { item: '잔금', nh: null, kb: null, memo: '' },
    { item: '비자', nh: null, kb: null, memo: '' },
    { item: '보험', nh: null, kb: null, memo: '' }
  ];

  /* 기본 입금 행 — 빈 5줄 */
  function defaultDep() {
    const rows = [];
    for (let i = 0; i < 5; i++) rows.push({ date: '', name: '', nh: null, kb: null, memo: '' });
    return rows;
  }

  /* 박수 — itinerary("5박"·"14박"·"5+1박")에서 표시용 문자열을 뽑는다.
     "5+1박"처럼 더하기가 붙은 값도 잘리지 않게 통째로 읽는다. */
  const NIGHTS_MEMO = '박수 ';
  function nightsFromItinerary(it) {
    const s = String(it == null ? '' : it);
    const m = s.match(/(\d+(?:\s*\+\s*\d+)*)\s*박/) || s.match(/(\d+)\s*[Nn](?:\s|$)/);
    if (!m) return null;
    return m[1].replace(/\s+/g, '');
  }
  /* 표시용 박수 → DB integer nights ("5" → 5, "5+1" → 6) */
  function nightsNumber(label) {
    const s = String(label == null ? '' : label).replace(/\s+/g, '');
    if (!s) return null;
    if (/^\d+$/.test(s)) return Number(s);
    if (/^\d+(?:\+\d+)+$/.test(s)) return s.split('+').reduce(function (a, b) { return a + Number(b); }, 0);
    return null;
  }
  /* 저장된 행에서 박수 표시값 — "5+1"처럼 정수가 아닌 값은 memo(박수 …)에 보관한다 */
  function nightsLabelOf(row) {
    if (!row) return '';
    const memo = String(row.memo || '');
    if (memo.indexOf(NIGHTS_MEMO) === 0) {
      const lab = memo.slice(NIGHTS_MEMO.length).trim();
      if (lab) return lab;
    }
    if (row.nights_label) return String(row.nights_label);
    return row.nights ? String(row.nights) : '';
  }

  const BANK_STOP = ['폰카카오', '카카오뱅크', '인터넷', '모바일', 'ATM', '자동이체', '자동', '창구',
    '급여', '이체', '입금', '출금', '농협', '농은', '국민', '신한', '하나', '우리', '기업', '토스',
    '카카오', '뱅크', '은행', '계좌', '폰뱅킹', '스마트', '간편'];

  const $ = function (s) { return document.querySelector(s); };
  const $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  const state = {
    sb: null,
    user: null,
    isAdmin: false,
    id: null,
    bookingId: null,
    list: [],
    bookings: null,
    memoBase: '',
    dep: [],
    wd: [],
    parsed: [],
    q: '',
    dirty: false,
    edited: false,
    busy: false
  };

  /* =============================================================
     공통 유틸
     ============================================================= */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function digits(v) { return String(v == null ? '' : v).replace(/[^0-9]/g, ''); }
  function num(v) {
    if (v === null || v === undefined || v === '') return 0;
    const n = Number(String(v).replace(/[^0-9.-]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function numOrNull(v) { const d = digits(v); return d === '' ? null : Number(d); }
  function won(v) { return num(v).toLocaleString('ko-KR'); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function todayKST() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }
  function nowStamp() {
    const d = new Date();
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  /* 날짜 해석: 261125 / 2026-11-25 / 26.11.25 / 11/25 → 'YYYY-MM-DD' */
  function parseDateInput(raw) {
    let s = String(raw == null ? '' : raw).trim().replace(/\s+/g, '');
    if (!s) return null;
    let y = 0, mo = 0, d = 0, m;
    if (/^\d{8}$/.test(s)) { y = +s.slice(0, 4); mo = +s.slice(4, 6); d = +s.slice(6, 8); }
    else if (/^\d{6}$/.test(s)) { y = 2000 + (+s.slice(0, 2)); mo = +s.slice(2, 4); d = +s.slice(4, 6); }
    else if ((m = s.match(/^(\d{4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})\.?$/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = s.match(/^(\d{2})[.\-\/](\d{1,2})[.\-\/](\d{1,2})\.?$/))) { y = 2000 + (+m[1]); mo = +m[2]; d = +m[3]; }
    else if ((m = s.match(/^(\d{1,2})[.\-\/](\d{1,2})\.?$/))) { y = +todayKST().slice(0, 4); mo = +m[1]; d = +m[2]; }
    else return undefined;
    if (!(mo >= 1 && mo <= 12) || !(d >= 1 && d <= 31)) return undefined;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return undefined;
    if (y < 1990 || y > 2100) return undefined;
    return y + '-' + pad(mo) + '-' + pad(d);
  }
  function isoToYmd(iso) { return iso ? iso.slice(2, 4) + iso.slice(5, 7) + iso.slice(8, 10) : ''; }
  function isoToShort(iso) { return iso ? iso.slice(2, 4) + '.' + iso.slice(5, 7) + '.' + iso.slice(8, 10) : ''; }
  function ymdToDots(v) {
    const s = String(v || '');
    if (/^\d{6}$/.test(s)) return s.slice(0, 2) + '.' + s.slice(2, 4) + '.' + s.slice(4, 6);
    return s;
  }

  let toastTimer = null;
  function toast(msg, isError) {
    const el = $('#toast');
    el.textContent = msg;
    el.style.background = isError ? '#7d2f22' : '';
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 3200);
  }

  function setDirty(on) {
    state.dirty = !!on;
    if (!on) state.edited = false;
    const s = $('#saveState');
    s.classList.toggle('is-dirty', state.dirty);
    $('#saveStateText').textContent = state.dirty ? '저장 안 됨' : '저장됨';
  }
  /* 사용자가 실제로 고친 경우 — 예약에서 불러오기만 한 상태와 구별한다 */
  function markEdited() { state.edited = true; setDirty(true); }

  /* =============================================================
     로그인 게이트
     ============================================================= */
  function setView(name) {
    $('#viewLogin').hidden = name !== 'login';
    $('#viewDenied').hidden = name !== 'denied';
    $('#viewApp').hidden = name !== 'app';
    window.scrollTo(0, 0);
  }
  function authMsg(text, ok) {
    const el = $('#authMsg');
    if (!text) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = text;
    el.className = 'gate__msg' + (ok ? ' gate__msg--ok' : '');
  }
  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.textContent; btn.disabled = true; btn.textContent = label || '처리 중…'; }
    else { btn.disabled = false; if (btn.dataset.label) btn.textContent = btn.dataset.label; }
  }
  function authErrorText(error) {
    const m = (error && error.message) ? String(error.message) : '';
    if (/Invalid login credentials/i.test(m)) return '이메일 또는 비밀번호가 맞지 않습니다.';
    if (/Email not confirmed/i.test(m)) return '이메일 확인이 필요합니다. 받은 메일의 확인 링크를 눌러 주세요.';
    if (/rate limit|too many/i.test(m)) return '시도가 너무 잦습니다. 잠시 뒤 다시 시도해 주세요.';
    return m || '처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
  }

  async function enterApp(user) {
    state.user = user;
    $('#appUser').textContent = user && user.email ? user.email : '';
    let admin = false;
    try {
      const res = await state.sb.rpc('is_admin');
      if (!res.error) admin = res.data === true;
    } catch (e) { /* ignore */ }
    state.isAdmin = admin;
    if (!admin) {
      $('#deniedEmail').textContent = (user && user.email ? user.email + ' ' : '') + '계정으로 로그인되어 있습니다.';
      setView('denied');
      return;
    }
    setView('app');
    await bootData();
  }

  async function handleSession(session) {
    if (session && session.user) await enterApp(session.user);
    else {
      state.user = null; state.isAdmin = false; state.list = [];
      setView('login');
    }
  }

  async function signOut() {
    try { await state.sb.auth.signOut(); } catch (e) {}
    setView('login');
  }

  /* =============================================================
     데이터
     ============================================================= */
  function settleProfit(row) {
    const dep = Array.isArray(row.deposits) ? row.deposits : [];
    const wd = Array.isArray(row.withdrawals) ? row.withdrawals : [];
    let inT = 0, outT = 0;
    dep.forEach(function (d) { inT += num(d.nh) + num(d.kb); });
    wd.forEach(function (w) { outT += num(w.nh) + num(w.kb); });
    return { inT: inT, outT: outT, profit: inT - outT };
  }

  function rowLabel(row) {
    const no = row.depart_date ? isoToYmd(row.depart_date) : '—';
    const who = row.leader_name || '대표자 없음';
    return { no: no, name: who + (row.region ? ' · ' + row.region : '') };
  }

  /* 예약(bookings) 대표자 — leader_name, 없으면 customer_name */
  function bookingLeader(b) {
    const lead = (b && b.leader_name ? String(b.leader_name) : '').trim();
    if (lead) return lead;
    const cust = (b && b.customer_name ? String(b.customer_name) : '').trim();
    return (cust && cust !== '미입력') ? cust : '대표자 없음';
  }
  function bookingRegion(b) {
    return (b && (b.region || b.course)) ? String(b.region || b.course) : '';
  }

  async function loadList() {
    const box = $('#listItems');
    let res = await state.sb.from('settlements').select('*').order('depart_date', { ascending: false, nullsFirst: false });
    if (res.error) {
      await new Promise(function (r) { setTimeout(r, 700); });
      res = await state.sb.from('settlements').select('*').order('depart_date', { ascending: false, nullsFirst: false });
    }
    if (res.error) {
      box.innerHTML = '<p class="slist__empty">목록을 불러오지 못했습니다.<br>' + esc(res.error.message) + '</p>';
      return;
    }
    state.list = res.data || [];
    renderList();
  }

  /* =============================================================
     좌측 목록 = public.bookings 전체 + 정산서(settlements)
     -------------------------------------------------------------
     booking_id 로 짝지어 한 줄로 보여 주고, 예약과 연결되지 않은
     단독 정산서도 같은 목록에 섞는다. 정렬은 admin.html 과 같이
     출발일 오름차순, 출발일 미정은 맨 아래.
     ============================================================= */
  function buildItems() {
    const byBooking = {};
    const bookingIds = {};
    (state.bookings || []).forEach(function (b) { bookingIds[b.id] = true; });
    state.list.forEach(function (r) { if (r.booking_id) byBooking[r.booking_id] = r; });

    const items = [];

    (state.bookings || []).forEach(function (b) {
      const row = byBooking[b.id] || null;
      items.push({
        key: row ? 's:' + row.id : 'b:' + b.id,
        kind: row ? 'settle' : 'booking',
        row: row,
        booking: b,
        date: (row && row.depart_date) || b.depart_date || null,
        no: ((row && row.depart_date) || b.depart_date) ? isoToYmd((row && row.depart_date) || b.depart_date) : '—',
        name: (row && row.leader_name) ? row.leader_name : bookingLeader(b),
        region: (row && row.region) ? row.region : bookingRegion(b),
        pax: row ? row.pax : b.pax,
        manager: row ? (row.manager || '') : (b.land_company || b.agency || ''),
        tail: b.created_at || '',
        order: 1
      });
    });

    state.list.forEach(function (r) {
      if (r.booking_id && bookingIds[r.booking_id]) return; // 위에서 이미 한 줄로 표시
      const lab = rowLabel(r);
      items.push({
        key: 's:' + r.id,
        kind: 'settle',
        row: r,
        booking: null,
        date: r.depart_date || null,
        no: lab.no,
        name: r.leader_name || '대표자 없음',
        region: r.region || '',
        pax: r.pax,
        manager: r.manager || '',
        tail: r.created_at || '',
        order: 0
      });
    });

    items.sort(function (a, b) {
      if (a.date && b.date) {
        if (a.date !== b.date) return a.date < b.date ? -1 : 1;
        if (a.order !== b.order) return a.order - b.order;
        return String(a.tail).localeCompare(String(b.tail));
      }
      if (a.date) return -1;
      if (b.date) return 1;
      return String(a.tail).localeCompare(String(b.tail));
    });
    return items;
  }

  function renderList() {
    const box = $('#listItems');
    const q = state.q.trim().toLowerCase();
    const all = buildItems();
    const items = all.filter(function (it) {
      if (!q) return true;
      if (q === '미작성') return it.kind === 'booking';
      return [it.name, it.region, it.manager, it.date || ''].join(' ').toLowerCase().indexOf(q) >= 0;
    });

    const countEl = $('#listCount');
    if (countEl) countEl.textContent = items.length + '건';

    if (!items.length) {
      box.innerHTML = '<p class="slist__empty">' + (all.length ? '검색 결과가 없습니다.' : '표시할 예약·정산서가 없습니다.<br>예약관리에서 예약을 등록하거나 새 정산서를 써 보세요.') + '</p>';
      return;
    }

    let html = '';
    items.forEach(function (it) {
      const active = it.kind === 'settle'
        ? (!!state.id && !!it.row && it.row.id === state.id)
        : (!state.id && !!state.bookingId && !!it.booking && it.booking.id === state.bookingId);
      const cls = 'sitem' + (it.kind === 'booking' ? ' sitem--booking' : '') + (active ? ' is-on' : '');
      const label = esc(it.name) + (it.region ? ' · ' + esc(it.region) : '');

      if (it.kind === 'booking') {
        html += '<button type="button" class="' + cls + '" data-booking="' + esc(it.booking.id) + '">'
          + '<span class="sitem__top"><span class="sitem__no">' + esc(it.no) + '</span>'
          + '<span class="sitem__name">' + esc(it.name) + '</span>'
          + '<span class="sitem__badge">미작성</span></span>'
          + '<span class="sitem__sub">' + (it.pax ? it.pax + '명' : '인원 미정') + (it.region ? ' · ' + esc(it.region) : '') + '</span>'
          + '</button>';
      } else {
        const p = settleProfit(it.row);
        html += '<button type="button" class="' + cls + '" data-open="' + esc(it.row.id) + '">'
          + '<span class="sitem__top"><span class="sitem__no">' + esc(it.no) + '</span>'
          + '<span class="sitem__name" title="' + label + '">' + label + '</span></span>'
          + '<span class="sitem__sub">' + (it.pax ? it.pax + '명' : '인원 미정') + ' · 수익 <b>' + won(p.profit) + '</b>원</span>'
          + '</button>';
      }
    });
    box.innerHTML = html;
  }

  function findRow(id) {
    for (let i = 0; i < state.list.length; i++) if (state.list[i].id === id) return state.list[i];
    return null;
  }

  function setDocTitle(text) { $('#docTitle').textContent = text; }

  /* PDF 저장 파일명 — 출발일(YYMMDD) 여행사 대표자 박수 */
  function pdfFileTitle() {
    const parts = [];
    const depRaw = $('#fDepart') ? $('#fDepart').value : '';
    const depIso = parseDateInput(depRaw);
    if (depIso) parts.push(isoToYmd(depIso));
    else {
      const d = digits(depRaw);
      if (d) parts.push(d);
    }
    let agency = '';
    if (state.bookingId) {
      const b = (state.bookings || []).filter(function (x) { return x && x.id === state.bookingId; })[0];
      if (b) agency = String(b.agency || '').trim();
    }
    if (!agency) agency = String(($('#fManager') ? $('#fManager').value : '') || '').trim();
    if (agency) parts.push(agency);
    const leader = String(($('#fLeader') ? $('#fLeader').value : '') || '').trim();
    if (leader) parts.push(leader);
    const nights = String(($('#fNights') ? $('#fNights').value : '') || '').trim();
    if (nights) parts.push(/박$/.test(nights) ? nights : nights + '박');
    const name = parts.join(' ').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
    return name || '준투어 관리자 — 정산서';
  }

  function syncPageTitle() {
    document.title = pdfFileTitle();
  }

  function docTitleFor(row) {
    const lab = rowLabel(row);
    return lab.no + ' ' + lab.name;
  }

  /* ---------------- 화면 채우기 ---------------- */
  function fillFields(row) {
    $('#fDepart').value = row.depart_date ? isoToShort(row.depart_date) : '';
    $('#fLeader').value = row.leader_name || '';
    $('#fPax').value = row.pax ? String(row.pax) : '';
    $('#fPrice').value = row.price_per_person ? won(row.price_per_person) : '';
    $('#fNights').value = nightsLabelOf(row);
    $('#fRegion').value = row.region || '';
    $('#fManager').value = row.manager || '';
    $('#fExtra').value = row.extra_cost ? won(row.extra_cost) : '';
    syncPageTitle();
  }

  function clearFields() {
    ['#fDepart', '#fLeader', '#fPax', '#fPrice', '#fNights', '#fRegion', '#fManager', '#fExtra'].forEach(function (id) {
      $(id).value = '';
      $(id).classList.remove('is-bad');
    });
    syncPageTitle();
  }

  function openRow(row) {
    if (!row) return;
    state.id = row.id;
    state.memoBase = String(row.memo || '').indexOf('박수 ') === 0 ? '' : String(row.memo || '');
    state.bookingId = row.booking_id || null;
    fillFields(row);
    const depSrc = Array.isArray(row.deposits) && row.deposits.length ? row.deposits : defaultDep();
    state.dep = depSrc.map(function (d) {
      return { date: d.date || '', name: d.name || '', nh: d.nh == null ? null : num(d.nh), kb: d.kb == null ? null : num(d.kb), memo: d.memo || '' };
    });
    const wdSrc = Array.isArray(row.withdrawals) && row.withdrawals.length ? row.withdrawals : DEFAULT_WD;
    state.wd = wdSrc.map(function (w) {
      return { item: w.item || '', nh: w.nh == null ? null : num(w.nh), kb: w.kb == null ? null : num(w.kb), memo: w.memo || '' };
    });
    renderRows();
    recalc();
    setDocTitle(docTitleFor(row));
    syncPageTitle();
    setDirty(false);
    renderList();
    try { history.replaceState(null, '', location.pathname + '?id=' + row.id); } catch (e) {}
  }

  function newDoc() {
    state.id = null;
    state.bookingId = null;
    state.memoBase = '';
    clearFields();
    state.dep = defaultDep();
    state.wd = DEFAULT_WD.map(function (w) { return { item: w.item, nh: null, kb: null, memo: '' }; });
    renderRows();
    recalc();
    setDocTitle('새 정산서');
    syncPageTitle();
    setDirty(false);
    renderList();
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
    try { $('#fDepart').focus(); } catch (e) {}
  }

  /* =============================================================
     표 렌더
     ============================================================= */
  function moneyCell(kind, i, k, v) {
    const shown = (v == null || Number(v) === 0) ? '' : won(v);
    return '<input class="cell num" data-t="' + kind + '" data-i="' + i + '" data-k="' + k + '" inputmode="numeric" autocomplete="off" value="' + shown + '">';
  }
  function textCell(kind, i, k, v, cls, ph) {
    return '<input class="cell ' + (cls || '') + '" data-t="' + kind + '" data-i="' + i + '" data-k="' + k + '" autocomplete="off" value="' + esc(v || '') + '" placeholder="' + esc(ph || '') + '">';
  }

  function renderDep() {
    let html = '';
    state.dep.forEach(function (d, i) {
      html += '<tr data-row="' + i + '">'
        + '<td class="no">' + (i + 1) + '<button type="button" class="rowdel" data-del="dep" data-i="' + i + '" title="이 행 삭제" aria-label="행 삭제">✕</button></td>'
        + '<td>' + textCell('dep', i, 'date', isoToShort(d.date), 'ctr', '26.11.10') + '</td>'
        + '<td>' + textCell('dep', i, 'name', d.name, 'ctr') + '</td>'
        + '<td>' + moneyCell('dep', i, 'nh', d.nh) + '</td>'
        + '<td>' + moneyCell('dep', i, 'kb', d.kb) + '</td>'
        + '<td>' + textCell('dep', i, 'memo', d.memo) + '</td>'
        + '</tr>';
    });
    if (!state.dep.length) {
      html = '<tr><td colspan="6" class="ctr" style="color:#8a9490;font-size:8pt">입금 내역이 없습니다 · 아래 “입금 행 추가”를 누르세요</td></tr>';
    }
    $('#depRows').innerHTML = html;
    $('#depCount').textContent = state.dep.length + '건';
  }

  function airTotal() {
    let n = 0;
    state.wd.forEach(function (w) { if (String(w.item || '').indexOf('항공') >= 0) n += num(w.nh) + num(w.kb); });
    return n;
  }

  function isAirItem(w) { return String((w && w.item) || '').indexOf('항공') >= 0; }

  /* '항공 소계' 행 — 표를 통째로 다시 그리지 않고 이 행만 마지막 항공 줄 뒤로 옮긴다.
     (입력칸 DOM을 유지해야 한글 IME 조합이 끊기지 않는다) */
  function ensureAirSub() {
    const tbody = $('#wdRows');
    if (!tbody) return;
    const trs = Array.prototype.slice.call(tbody.querySelectorAll('tr[data-row]'));
    let sub = tbody.querySelector('tr.airsub');
    let lastAir = -1;
    trs.forEach(function (tr) {
      const i = +tr.getAttribute('data-row');
      if (isAirItem(state.wd[i])) lastAir = i;
    });
    if (lastAir < 0) { if (sub) sub.parentNode.removeChild(sub); return; }
    if (!sub) {
      sub = document.createElement('tr');
      sub.className = 'sub airsub';
      sub.innerHTML = '<td colspan="4" class="num" style="text-align:left;padding-left:2mm">항공 소계</td>'
        + '<td class="num" data-airsub="1">' + won(airTotal()) + '</td>';
    }
    let target = null;
    trs.forEach(function (tr) { if (+tr.getAttribute('data-row') === lastAir) target = tr; });
    const after = target ? target.nextElementSibling : null;
    if (after) {
      if (sub.nextElementSibling !== after || sub.parentNode !== tbody) tbody.insertBefore(sub, after);
    } else if (tbody.lastElementChild !== sub) {
      tbody.appendChild(sub);
    }
  }

  function renderWd() {
    let html = '';
    const rows = state.wd;
    rows.forEach(function (w, i) {
      html += '<tr data-row="' + i + '">'
        + '<td class="no">' + (i + 1) + '<button type="button" class="rowdel" data-del="wd" data-i="' + i + '" title="이 행 삭제" aria-label="행 삭제">✕</button></td>'
        + '<td>' + textCell('wd', i, 'item', w.item, '', '항목') + '</td>'
        + '<td>' + moneyCell('wd', i, 'nh', w.nh) + '</td>'
        + '<td>' + moneyCell('wd', i, 'kb', w.kb) + '</td>'
        + '<td>' + textCell('wd', i, 'memo', w.memo) + '</td>'
        + '</tr>';
    });
    if (!rows.length) html = '<tr><td colspan="5" class="ctr" style="color:#8a9490;font-size:8pt">출금 내역이 없습니다</td></tr>';
    $('#wdRows').innerHTML = html;
    $('#wdCount').textContent = rows.length + '건';
    ensureAirSub();
  }

  function renderRows() { renderDep(); renderWd(); }

  /* ---------------- 계산 ---------------- */
  function sums() {
    let dNH = 0, dKB = 0, wNH = 0, wKB = 0;
    state.dep.forEach(function (d) { dNH += num(d.nh); dKB += num(d.kb); });
    state.wd.forEach(function (w) { wNH += num(w.nh); wKB += num(w.kb); });
    const inT = dNH + dKB, outT = wNH + wKB;
    const pax = num($('#fPax').value), price = num($('#fPrice').value), extra = num($('#fExtra').value);
    const contract = price * pax + extra;
    return { dNH: dNH, dKB: dKB, inT: inT, wNH: wNH, wKB: wKB, outT: outT, profit: inT - outT, contract: contract };
  }

  function recalc() {
    const s = sums();
    $('#depSumNH').textContent = won(s.dNH);
    $('#depSumKB').textContent = won(s.dKB);
    $('#depSumTotal').textContent = won(s.inT);
    $('#wdSumNH').textContent = won(s.wNH);
    $('#wdSumKB').textContent = won(s.wKB);
    $('#wdSumTotal').textContent = won(s.outT);
    const air = $('[data-airsub]');
    if (air) air.textContent = won(airTotal());
    $('#contractVal').textContent = won(s.contract);
    /* 상단 행사 정보 표 맨 오른쪽 '총 여행요금' — 읽기 전용 칸에 바로 표시 */
    const totEl = $('#fTotal');
    if (totEl) totEl.textContent = s.contract > 0 ? won(s.contract) : '';
    $('#contractWrap').hidden = !(s.contract > 0);
    $('#inVal').textContent = won(s.inT);
    $('#outVal').textContent = won(s.outT);
    $('#profitVal').textContent = won(s.profit);
    $('#profitVal').classList.toggle('is-minus', s.profit < 0);
    const due = s.contract - s.inT;
    $('#dueWrap').hidden = !(s.contract > 0 && due > 0);
    $('#dueVal').textContent = won(due);
    /* 입금 머리글 옆 '미수' 배지 — 실시간 */
    const badge = $('#depDueBadge');
    if (badge) {
      if (!(s.contract > 0)) {
        badge.hidden = true;
        badge.textContent = '';
      } else if (due > 0) {
        badge.hidden = false;
        badge.className = 'sechead__due is-due';
        badge.textContent = '미수 ' + won(due) + '원';
      } else {
        const over = s.inT - s.contract;
        badge.hidden = false;
        badge.className = 'sechead__due is-paid';
        badge.textContent = over > 0 ? '완납 · 초과 ' + won(over) + '원' : '완납 · 미수 0원';
      }
    }
    $('#paperMeta').textContent = '출력 ' + nowStamp() + ' · joontour.com';
  }

  /* =============================================================
     입력 처리 (#paper 위임)
     ============================================================= */

  /* ---------------- 방향키 이동 도우미 ---------------- */
  function isCell(el) {
    return !!(el && el.classList && el.classList.contains('cell'));
  }

  /* 같은 행에서 왼쪽(←)·오른쪽(→) 의 입력칸 */
  function siblingCell(el, dir) {
    let td = el.closest('td');
    if (!td) return null;
    td = dir < 0 ? td.previousElementSibling : td.nextElementSibling;
    while (td) {
      const inp = td.querySelector('input.cell');
      if (inp) return inp;
      td = dir < 0 ? td.previousElementSibling : td.nextElementSibling;
    }
    return null;
  }

  /* 같은 표(dep·wd)에서 같은 열의 다음·이전 행 — 입력칸이 없는 줄(항공 소계)은 건너뛴다 */
  function sameColumnCell(el, dir) {
    const t = el.getAttribute('data-t'), k = el.getAttribute('data-k');
    if (!t || !k) return null;
    const tr = el.closest('tr');
    if (!tr) return null;
    let row = tr;
    while ((row = dir < 0 ? row.previousElementSibling : row.nextElementSibling)) {
      if (row.tagName !== 'TR') continue;
      const inp = row.querySelector('input.cell[data-t="' + t + '"][data-k="' + k + '"]');
      if (inp) return inp;
    }
    return null;
  }

  /* ←/→ 로 넘어갈 자리인지 — 값이 비었거나, 전체 선택이거나, 커서가 크기의 끝에 있을 때만 */
  function caretAtEdge(el, dir) {
    const len = (el.value || '').length;
    let s = 0, e2 = len;
    try { s = el.selectionStart; e2 = el.selectionEnd; } catch (err) { return true; }
    if (s == null || e2 == null) return true;
    if (s === 0 && e2 === len) return true;               /* 전체 선택 */
    return dir < 0 ? (s === 0 && e2 === 0) : (s === len && e2 === len);
  }

  function placeCaret(el, dir) {
    try {
      if (dir < 0) { const l = (el.value || '').length; el.setSelectionRange(l, l); }
      else el.setSelectionRange(0, 0);
    } catch (err) {}
  }

  function bindPaper() {
    const paper = $('#paper');
    let composing = false;          /* 한글 IME 조합 중인가 */

    /* 조합 중에는 표를 다시 그리지 않는다 — DOM을 새로 그리면 조합이 강제로 끊긴다 */
    paper.addEventListener('compositionstart', function () { composing = true; });
    paper.addEventListener('compositionend', function (e) {
      composing = false;
      const el = e.target;
      if (isCell(el) && el.getAttribute('data-k') === 'item') {
        ensureAirSub();
        recalc();
      }
    });

    paper.addEventListener('focusin', function (e) {
      const el = e.target;
      if (!el.classList || !el.classList.contains('cell')) return;
      if (el.dataset.k === 'nh' || el.dataset.k === 'kb') {
        const d = digits(el.value);
        el.value = d;
        try { el.select(); } catch (err) {}
      }
      if (el.dataset.k === 'date' && el.value) {
        try { el.select(); } catch (err) {}
      }
    });

    paper.addEventListener('input', function (e) {
      const el = e.target;
      if (!el.classList || !el.classList.contains('cell')) return;
      const k = el.dataset.k;
      if (k === 'nh' || k === 'kb') {
        const d = digits(el.value);
        if (el.value !== d) el.value = d;
        const obj = (el.dataset.t === 'dep' ? state.dep : state.wd)[+el.dataset.i];
        if (obj) obj[k] = d === '' ? null : Number(d);
        if (el.dataset.t === 'wd') {
          const nextAir = $('[data-airsub]');
          if (nextAir) nextAir.textContent = won(airTotal());
        }
        recalc();
        markEdited();
        return;
      }
      if (k === 'item') {
        const obj = state.wd[+el.dataset.i];
        if (obj) obj.item = el.value;
        /* 예전에는 여기서 renderWd()로 표를 다시 그려 포커스를 잃으며 한글이 끊겼다.
           이제는 입력칸을 그대로 두고 '항공 소계' 행 위치만 옮긴다. */
        if (!composing && !e.isComposing) ensureAirSub();
        recalc();
        markEdited();
        return;
      }
      const obj = (el.dataset.t === 'dep' ? state.dep : state.wd)[+el.dataset.i];
      if (obj) obj[k] = el.value;
      if (k === 'name' || k === 'memo') markEdited();
    });

    paper.addEventListener('blur', function (e) {
      const el = e.target;
      if (!el.classList || !el.classList.contains('cell')) return;
      const k = el.dataset.k;
      if (k === 'nh' || k === 'kb') {
        const v = digits(el.value);
        el.value = v === '' ? '' : won(v);
        return;
      }
      if (k === 'date') {
        const raw = el.value.trim();
        if (!raw) { el.value = ''; el.classList.remove('is-bad'); return; }
        const iso = parseDateInput(raw);
        if (iso === undefined) { el.classList.add('is-bad'); return; }
        el.classList.remove('is-bad');
        el.value = iso ? isoToShort(iso) : '';
        const obj = state.dep[+el.dataset.i];
        if (obj) obj.date = iso || '';
      }
    }, true);

    paper.addEventListener('click', function (e) {
      const del = e.target.closest('[data-del]');
      if (del) {
        const t = del.getAttribute('data-del'), i = +del.getAttribute('data-i');
        const arr = t === 'dep' ? state.dep : state.wd;
        arr.splice(i, 1);
        if (!arr.length) arr.push(t === 'dep' ? { date: '', name: '', nh: null, kb: null, memo: '' } : { item: '', nh: null, kb: null, memo: '' });
        renderRows();
        recalc();
        markEdited();
      }
    });

    /* ---------------- 방향키·Enter 로 엑셀처럼 칸 이동 ----------------
       ↑/↓ : 같은 표의 위·아래 행, 같은 열 (입력칸이 없는 '항공 소계' 줄은 건너뜀)
       ←/→ : 커서가 첫자리(←)·끝자리(→)이거나 전체 선택일 때 옆 칸으로
       한글 조합 중(e.isComposing)에는 가로채지 않는다. */
    paper.addEventListener('keydown', function (e) {
      const el = e.target;
      if (!isCell(el)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const key = e.key;

      if (key === 'Enter') {
        if (!el.getAttribute('data-t')) return;          /* 행사 정보 칸은 기본 동작 */
        e.preventDefault();
        el.blur();                                        /* 숫자·날짜 서식 마무리 */
        const to = sameColumnCell(el, e.shiftKey ? -1 : 1);
        if (to) { to.focus(); try { to.select(); } catch (err) {} }
        else el.focus();
        return;
      }

      const vertical = key === 'ArrowUp' || key === 'ArrowDown';
      if (!vertical && key !== 'ArrowLeft' && key !== 'ArrowRight') return;
      if (e.isComposing || composing || e.keyCode === 229) return;   /* IME 조합 중 */
      const dir = (vertical ? (key === 'ArrowUp' ? -1 : 1) : (key === 'ArrowLeft' ? -1 : 1));

      if (vertical) {
        const to = sameColumnCell(el, dir);
        if (!to) return;                                  /* 표 끝 — 기본 동작 */
        e.preventDefault();
        el.blur();
        to.focus();
        try { to.select(); } catch (err) {}
        return;
      }
      if (!caretAtEdge(el, dir)) return;                  /* 글자 중간 고칠 때는 커서만 */
      const to = siblingCell(el, dir);
      if (!to) return;
      e.preventDefault();
      el.blur();
      to.focus();
      placeCaret(to, dir);
    });

    // 행사 정보 칸
    ['#fPax', '#fPrice', '#fExtra'].forEach(function (id) {
      const el = $(id);
      el.addEventListener('focusin', function () { el.value = digits(el.value); try { el.select(); } catch (e) {} });
      el.addEventListener('input', function () {
        const d = digits(el.value);
        if (el.value !== d) el.value = d;
        recalc(); markEdited();
      });
      el.addEventListener('blur', function () {
        const d = digits(el.value);
        el.value = d === '' ? '' : won(d);
        recalc();
      });
    });
    $('#fNights').addEventListener('input', function () {
      const el = $('#fNights');
      // "5" 뿐 아니라 "5+1" 같은 표기도 그대로 두고 숫자·+ 만 남긴다
      const v = el.value.replace(/[^0-9+]/g, '');
      if (el.value !== v) el.value = v;
      markEdited();
      syncPageTitle();
    });
    ['#fLeader', '#fRegion', '#fManager', '#fNights'].forEach(function (id) {
      $(id).addEventListener('input', function () { markEdited(); syncPageTitle(); });
    });
    ['#fLeader', '#fNights', '#fManager'].forEach(function (id) {
      $(id).addEventListener('blur', syncPageTitle);
    });
    $('#fDepart').addEventListener('focusin', function () {
      const el = $('#fDepart');
      el.dataset.orig = el.value;
    });
    $('#fDepart').addEventListener('blur', function () {
      const el = $('#fDepart');
      const raw = el.value.trim();
      const orig = el.dataset.orig || '';
      if (!raw) { el.classList.remove('is-bad'); if (orig !== '') markEdited(); syncPageTitle(); return; }
      const iso = parseDateInput(raw);
      if (iso === undefined) { el.classList.add('is-bad'); syncPageTitle(); return; }
      el.classList.remove('is-bad');
      el.value = isoToShort(iso);
      if (el.value !== orig) markEdited();
      syncPageTitle();
    });
    $('#fDepart').addEventListener('input', function () { $('#fDepart').classList.remove('is-bad'); syncPageTitle(); });
  }

  /* =============================================================
     은행 거래내역 파싱
     ============================================================= */
  function parseBankLine(raw) {
    let line = String(raw || '').replace(/\t/g, ' ').replace(/\s+/g, ' ').trim();
    if (!line) return null;
    const out = { raw: line, bank: '', amount: null, balance: null, date: '', time: '', name: '', memo: '' };
    let rest = ' ' + line + ' ';

    const mDate = rest.match(/(\d{2,4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})\.?/);
    if (mDate) {
      let y = +mDate[1];
      if (String(mDate[1]).length < 4) y = 2000 + (+String(mDate[1]).slice(-2));
      const mo = +mDate[2], d = +mDate[3];
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) out.date = y + '-' + pad(mo) + '-' + pad(d);
      rest = rest.replace(mDate[0], ' ');
    }
    const mTime = rest.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (mTime) { out.time = mTime[0]; rest = rest.replace(mTime[0], ' '); }

    const nums = [];
    rest.replace(/(-?\d[\d,]*)\s*원?/g, function (m0, g1) {
      const plain = String(g1).replace(/,/g, '');
      const v = Number(plain);
      if (isFinite(v) && plain.replace(/[^0-9]/g, '').length >= 4) nums.push(v);
      return m0;
    });
    rest = rest.replace(/-?\d[\d,]*\s*원?/g, ' ');

    const nonZero = nums.filter(function (v) { return v !== 0; });
    if (nonZero.length) out.amount = nonZero[0];
    if (nonZero.length > 1) out.balance = nonZero[1];

    // 남은 글자에서 입금자·메모 추정
    const tokens = rest.split(/[^0-9A-Za-z가-힣()]+/).filter(function (t) { return t; });
    const keep = [];
    tokens.forEach(function (t) {
      if (BANK_STOP.indexOf(t) >= 0) { if (t.indexOf('카카오') >= 0 || t === '폰카카오') keep.push(t); return; }
      if (/^[가-힣]{2,4}$/.test(t)) keep.push(t);
      else if (t.length >= 2) keep.push(t);
    });
    // 뒤에서부터 사람 이름처럼 보이는 토큰
    for (let i = keep.length - 1; i >= 0; i--) {
      const t = keep[i];
      if (/^[가-힣]{2,4}$/.test(t) && ['입금', '출금', '이체'].indexOf(t) < 0) { out.name = t; keep.splice(i, 1); break; }
    }
    out.memo = keep.join(' ').trim();

    if (/농협|NH|농은|nonghyup/i.test(line)) out.bank = 'NH';
    else if (/국민|KB|kbstar/i.test(line) || /국민은행/.test(line)) out.bank = 'KB';
    return out;
  }

  function renderParsed() {
    const box = $('#parseList');
    if (!state.parsed.length) {
      box.innerHTML = '<p class="bp__empty">붙여넣은 줄이 여기에 정리됩니다.<br>금액·입금자·은행을 확인한 뒤 입금 표에 넣으세요.</p>';
      return;
    }
    let html = '';
    state.parsed.forEach(function (p, i) {
      const cls = 'pitem' + (p.on ? '' : ' is-off') + (p.bank ? '' : ' is-unknown');
      html += '<div class="' + cls + '" data-pi="' + i + '">'
        + '<div class="pitem__top">'
        + '<input type="checkbox" class="pitem__chk" data-pi-chk="' + i + '"' + (p.on ? ' checked' : '') + '>'
        + '<span class="pitem__when">' + (p.date ? isoToShort(p.date) : '날짜 없음') + (p.time ? ' ' + p.time : '') + '</span>'
        + (p.balance != null ? '<span class="pitem__bal">잔액 ' + won(p.balance) + '</span>' : '')
        + '</div>'
        + '<div class="pitem__row">'
        + '<select data-pi-bank="' + i + '" aria-label="은행">'
        + '<option value=""' + (p.bank ? '' : ' selected') + '>?</option>'
        + '<option value="NH"' + (p.bank === 'NH' ? ' selected' : '') + '>NH</option>'
        + '<option value="KB"' + (p.bank === 'KB' ? ' selected' : '') + '>KB</option>'
        + '</select>'
        + '<input class="pi-amt" data-pi-amt="' + i + '" inputmode="numeric" value="' + (p.amount == null ? '' : won(p.amount)) + '" placeholder="금액">'
        + '<input class="pi-name" data-pi-name="' + i + '" value="' + esc(p.name || '') + '" placeholder="입금자">'
        + '</div>'
        + (p.memo ? '<div class="pitem__bal" style="text-align:left;margin-top:4px">' + esc(p.memo) + '</div>' : '')
        + '</div>';
    });
    box.innerHTML = html;
  }

  function doParse() {
    const text = $('#bankPaste').value || '';
    const lines = text.replace(/\r/g, '').split('\n');
    const out = [];
    lines.forEach(function (l) {
      if (!l.trim()) return;
      const p = parseBankLine(l);
      if (p && (p.amount != null || /\d/.test(l))) { p.on = true; out.push(p); }
    });
    state.parsed = out;
    renderParsed();
    if (!out.length) toast('나눌 거래내역이 없습니다. 은행에서 복사한 줄을 붙여넣어 주세요.', true);
    else toast(out.length + '줄을 나눴습니다. 은행·금액을 확인하세요.');
  }

  function applyParsed() {
    const picked = state.parsed.filter(function (p) { return p.on && p.amount != null; });
    if (!picked.length) { toast('넣을 줄을 선택해 주세요.', true); return; }
    const noBank = picked.filter(function (p) { return !p.bank; });
    if (noBank.length) { toast('은행(NH/KB)을 고르지 않은 줄이 ' + noBank.length + '개 있습니다.', true); return; }
    let added = 0;
    picked.forEach(function (p) {
      // 같은 날짜·금액·은행 줄이 이미 있으면 건너뜀
      const dup = state.dep.some(function (d) {
        return d.date === p.date && num(p.bank === 'NH' ? d.nh : d.kb) === p.amount;
      });
      if (dup) return;
      state.dep.push({
        date: p.date || '',
        name: p.name || '',
        nh: p.bank === 'NH' ? p.amount : null,
        kb: p.bank === 'KB' ? p.amount : null,
        memo: p.memo || ''
      });
      added += 1;
    });
    // 빈 기본 행 정리 — 붙여넣은 줄을 넣은 뒤 남은 빈 줄은 지운다
    if (added) {
      state.dep = state.dep.filter(function (d) {
        return (d.date && d.date.trim()) || (d.name && d.name.trim()) || d.nh != null || d.kb != null || (d.memo && d.memo.trim());
      });
      if (!state.dep.length) state.dep = defaultDep();
    }
    renderDep();
    recalc();
    markEdited();
    $('#bankPaste').value = '';
    state.parsed = [];
    renderParsed();
    toast(added + '줄을 입금 표에 넣었습니다.' + (added < picked.length ? ' (중복 ' + (picked.length - added) + '줄 제외)' : ''));
  }

  /* =============================================================
     저장 / 삭제
     ============================================================= */
  function collect() {
    const depIso = parseDateInput($('#fDepart').value);
    const okDate = depIso && depIso !== undefined ? depIso : null;
    const dep = state.dep.filter(function (d) {
      return (d.date && d.date.trim()) || (d.name && d.name.trim()) || d.nh != null || d.kb != null || (d.memo && d.memo.trim());
    });
    const wd = state.wd.filter(function (w) {
      return (w.item && w.item.trim()) || w.nh != null || w.kb != null || (w.memo && w.memo.trim());
    });
    return {
      booking_id: state.bookingId || null,
      depart_date: okDate,
      leader_name: ($('#fLeader').value || '').trim(),
      pax: numOrNull($('#fPax').value),
      price_per_person: numOrNull($('#fPrice').value) || 0,
      nights: nightsNumber($('#fNights').value),
      memo: (function () {
        const lab = String($('#fNights').value || '').replace(/\s+/g, '');
        if (lab && !/^\d+$/.test(lab)) return NIGHTS_MEMO + lab;
        return state.memoBase || '';
      })(),
      region: ($('#fRegion').value || '').trim(),
      manager: ($('#fManager').value || '').trim(),
      extra_cost: numOrNull($('#fExtra').value) || 0,
      deposits: dep.map(function (d) { return { date: d.date || '', name: d.name || '', nh: d.nh == null ? 0 : d.nh, kb: d.kb == null ? 0 : d.kb, memo: d.memo || '' }; }),
      withdrawals: wd.map(function (w) { return { item: w.item || '', nh: w.nh == null ? 0 : w.nh, kb: w.kb == null ? 0 : w.kb, memo: w.memo || '' }; })
    };
  }

  /* =============================================================
     정산서 수익 → 예약관리(bookings) 수익 연동
     -------------------------------------------------------------
     booking_id 로 이어진 예약이면, 방금 저장한 정산서의 수익(입금 − 출금)을
     그 예약 행의 수익에도 맞춘다. 수익은 3분할(직판수익·여행사수익·항공수익) 중
     그 예약의 주 모객 구분(직판 > 여행사 > 항공) 잔에 넣는다. 저장 형식은
     admin.html 과 같다:
       · bookings 에 profit_direct 등 정식 칼럼이 있으면 그 칼럼
       · 아직 없으면 depositor 에 "PAX 직판/여행사/항공 · 수익 직판/여행사/항공"
     입금·출금이 모두 0인 빈 정산서는 예약관리의 수익을 0으로 덮어쓰지 않는다.
     ============================================================= */
  async function syncBookingProfit(bookingId, profit, inT, outT) {
    if (!bookingId) return null;
    if (!(inT > 0 || outT > 0)) return null;
    try {
      const cur = await state.sb.from('bookings').select('*').eq('id', bookingId).single();
      if (cur.error) {
        toast('예약관리 수익을 맞추지 못했습니다 · ' + cur.error.message, true);
        return null;
      }
      const r = cur.data || {};
      const has = function (k) { return Object.prototype.hasOwnProperty.call(r, k); };

      /* 그 행의 모객 인원 — 정식 칼럼이 있으면 그 값, 없으면 depositor 에서 */
      let d = 0, a = 0, v = 0;
      if (has('direct_pax')) {
        d = num(r.direct_pax); a = num(r.agency_pax); v = num(r.air_pax);
      } else {
        const s = String(r.depositor || '');
        const m = s.match(/PAX\s*(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)/i);
        if (m) { d = num(m[1]); a = num(m[2]); v = num(m[3]); }
        else if (Number(r.pax) > 0) {
          const memo = String(r.memo || '');
          if (/저수익|항공만/.test(memo)) v = Number(r.pax);
          else if (/여행사모객/.test(memo)) a = Number(r.pax);
          else d = Number(r.pax);
        }
      }
      const main = d > 0 ? 'direct' : (a > 0 ? 'agency' : (v > 0 ? 'air' : 'direct'));

      let patch;
      if (has('profit_direct')) {
        patch = { profit_direct: 0, profit_agency: 0, profit_air: 0 };
        patch['profit_' + main] = profit;
      } else if (has('direct_pax')) {
        patch = { profit: profit };   /* 인원 칼럼만 있고 수익 3열은 아직 없을 때 */
      } else {
        patch = {
          depositor: 'PAX ' + d + '/' + a + '/' + v + ' · 수익 ' +
            (main === 'direct' ? profit : 0) + '/' +
            (main === 'agency' ? profit : 0) + '/' +
            (main === 'air' ? profit : 0)
        };
      }
      const res = await state.sb.from('bookings').update(patch).eq('id', bookingId);
      if (res.error) {
        toast('예약관리 수익을 맞추지 못했습니다 · ' + res.error.message, true);
        return null;
      }
      return { ok: true };
    } catch (err) {
      toast('예약관리 수익을 맞추지 못했습니다 · ' + (err && err.message ? err.message : err), true);
      return null;
    }
  }

  async function save(silent) {
    if (state.busy) return false;
    const payload = collect();
    const calc = sums();
    if (!payload.depart_date && !payload.leader_name) {
      if (!silent) toast('출발일이나 대표자를 먼저 입력해 주세요.', true);
      return false;
    }
    state.busy = true;
    const btn = $('#saveBtn');
    const btnBottom = $('#saveBtnBottom');
    busy(btn, true, '저장 중…');
    busy(btnBottom, true, '저장 중…');
    let res;
    try {
      if (state.id) res = await state.sb.from('settlements').update(payload).eq('id', state.id).select().single();
      else res = await state.sb.from('settlements').insert(payload).select().single();
    } catch (err) {
      res = { error: err };
    }
    busy(btn, false);
    busy(btnBottom, false);
    state.busy = false;
    if (res.error) {
      toast('저장하지 못했습니다 · ' + (res.error.message || res.error), true);
      return false;
    }
    const row = res.data;
    state.id = row.id;
    state.bookingId = row.booking_id || null;
    setDocTitle(docTitleFor(row));
    syncPageTitle();
    setDirty(false);
    try { history.replaceState(null, '', location.pathname + '?id=' + row.id); } catch (e) {}
    /* 예약과 이어진 정산서면 예약관리 수익도 같이 맞춘다 */
    const synced = await syncBookingProfit(row.booking_id || state.bookingId, calc.profit, calc.inT, calc.outT);
    await loadList();
    recalc();
    if (!silent) {
      if (synced && synced.ok) toast('정산서를 저장했습니다. 예약관리 수익도 ' + won(calc.profit) + '원으로 반영했습니다.');
      else toast('정산서를 저장했습니다.');
    }
    return true;
  }

  async function removeDoc() {
    if (!state.id) { newDoc(); toast('새 정산서로 비웠습니다.'); return; }
    const row = findRow(state.id);
    const lab = row ? docTitleFor(row) : '이 정산서';
    if (!window.confirm(lab + ' 정산서를 삭제할까요?\n삭제하면 되돌릴 수 없습니다.')) return;
    const res = await state.sb.from('settlements').delete().eq('id', state.id);
    if (res.error) { toast('삭제하지 못했습니다 · ' + res.error.message, true); return; }
    toast('삭제했습니다.');
    await loadList();
    newDoc();
  }

  /* =============================================================
     예약에서 불러오기
     ============================================================= */
  async function loadBookings() {
    if (state.bookings) return state.bookings;
    const res = await state.sb.from('bookings')
      .select('id,depart_date,leader_name,customer_name,region,course,pax,price_per_person,extra_cost,itinerary,status,land_company,agency,created_at')
      .order('depart_date', { ascending: false, nullsFirst: false })
      .limit(500);
    state.bookings = res.error ? [] : (res.data || []);
    const withDoc = {};
    state.list.forEach(function (r) { if (r.booking_id) withDoc[r.booking_id] = true; });
    const sel = $('#bookingPick');
    let html = '<option value="">예약에서 불러오기…</option>';
    state.bookings.forEach(function (b) {
      const no = b.depart_date ? isoToYmd(b.depart_date) : '—';
      const lab = no + ' ' + bookingLeader(b) + (bookingRegion(b) ? ' · ' + bookingRegion(b) : '') + (b.pax ? ' ' + b.pax + '명' : '')
        + (withDoc[b.id] ? ' · 정산서 있음' : '');
      html += '<option value="' + esc(b.id) + '">' + esc(lab) + '</option>';
    });
    sel.innerHTML = html;
    renderList();
    return state.bookings;
  }

  async function openBooking(bookingId) {
    if (!bookingId) return;
    const exist = state.list.filter(function (r) { return r.booking_id === bookingId; })[0];
    if (exist) { openRow(exist); toast('이 예약의 정산서가 이미 있어 불러왔습니다.'); return; }

    let b = (state.bookings || []).filter(function (x) { return x.id === bookingId; })[0];
    if (!b) {
      const res = await state.sb.from('bookings').select('*').eq('id', bookingId).single();
      if (res.error) { toast('예약을 불러오지 못했습니다.', true); return; }
      b = res.data;
    }
    state.id = null;
    state.bookingId = bookingId;
    state.memoBase = '';
    state.dep = defaultDep();
    state.wd = DEFAULT_WD.map(function (w) { return { item: w.item, nh: null, kb: null, memo: '' }; });
    fillFields({
      depart_date: b.depart_date, leader_name: bookingLeader(b), pax: b.pax,
      price_per_person: b.price_per_person,
      nights_label: nightsFromItinerary(b.itinerary), nights: nightsNumber(nightsFromItinerary(b.itinerary)),
      region: bookingRegion(b), manager: b.land_company || b.agency || '', extra_cost: b.extra_cost
    });
    renderRows();
    recalc();
    setDocTitle((b.depart_date ? isoToYmd(b.depart_date) : '—') + ' ' + bookingLeader(b) + (bookingRegion(b) ? ' · ' + bookingRegion(b) : '') + ' (예약에서 불러옴)');
    syncPageTitle();
    setDirty(true);
    renderList();
    try { history.replaceState(null, '', location.pathname + '?booking=' + encodeURIComponent(bookingId)); } catch (e) {}
    toast('예약 정보를 불러왔습니다. 입금·출금을 채워 주세요.');
    try { $('#fDepart').focus(); } catch (e) {}
  }

  /* =============================================================
     인쇄
     ============================================================= */
  async function doPrint() {
    if (state.dirty) {
      const ok = await save(true);
      if (!ok) return;
    }
    try { await document.fonts.ready; } catch (e) {}
    // A4 1장에 들어가는지 확인 (210mm 폭에서 1mm ≈ 3.7795px, A4 높이 297mm ≈ 1123px)
    const paper = $('#paper');
    paper.style.setProperty('--print-zoom', '1');
    const h = paper.scrollHeight;
    const limit = 1123 - 6;
    if (h > limit) {
      paper.style.setProperty('--print-zoom', Math.max(0.68, (limit / h)).toFixed(3));
    }
    setTimeout(function () { syncPageTitle(); window.print(); }, 60);
  }

  /* =============================================================
     시작
     ============================================================= */
  async function bootData() {
    await loadList();
    await loadBookings();
    const params = new URLSearchParams(location.search);
    const id = params.get('id');
    const booking = params.get('booking');
    if (id) {
      let row = findRow(id);
      if (!row) {
        const one = await state.sb.from('settlements').select('*').eq('id', id).single();
        row = one && one.data ? one.data : null;
      }
      if (row && row.id) { openRow(row); return; }
    }
    if (booking) { await openBooking(booking); return; }
    if (state.list.length) { openRow(state.list[0]); return; }
    newDoc();
  }

  function bindUi() {
    $('#loginForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      const email = $('#loginEmail').value.trim();
      const pw = $('#loginPw').value;
      if (!email || !pw) { authMsg('이메일과 비밀번호를 입력해 주세요.'); return; }
      const btn = $('#loginBtn');
      busy(btn, true, '로그인 중…');
      const res = await state.sb.auth.signInWithPassword({ email: email, password: pw });
      busy(btn, false);
      if (res.error) { authMsg(authErrorText(res.error)); return; }
      authMsg('');
      await handleSession(res.data.session);
    });
    $('#logoutBtn').addEventListener('click', signOut);
    $('#deniedLogout').addEventListener('click', signOut);

    $('#addDep').addEventListener('click', function () {
      state.dep.push({ date: '', name: '', nh: null, kb: null, memo: '' });
      renderDep(); recalc(); markEdited();
      const rows = $('#depRows').querySelectorAll('tr[data-row]');
      const last = rows[rows.length - 1];
      const inp = last && last.querySelector('input[data-k="date"]');
      if (inp) inp.focus();
    });
    $('#addWd').addEventListener('click', function () {
      state.wd.push({ item: '', nh: null, kb: null, memo: '' });
      renderWd(); recalc(); markEdited();
      const rows = $('#wdRows').querySelectorAll('tr[data-row]');
      const last = rows[rows.length - 1];
      const inp = last && last.querySelector('input[data-k="item"]');
      if (inp) inp.focus();
    });
    $('#newBtn').addEventListener('click', function () {
      if (state.edited && !window.confirm('저장하지 않은 변경이 있습니다. 새로 시작할까요?')) return;
      newDoc();
    });
    $('#saveBtn').addEventListener('click', function () { save(false); });
    const saveBtnBottom = $('#saveBtnBottom');
    if (saveBtnBottom) saveBtnBottom.addEventListener('click', function () { save(false); });
    $('#printBtn').addEventListener('click', doPrint);
    $('#delBtn').addEventListener('click', removeDoc);

    $('#listSearch').addEventListener('input', function (e) {
      state.q = e.target.value;
      renderList();
    });
    $('#listItems').addEventListener('click', function (e) {
      const openBtn = e.target.closest('[data-open]');
      const bookBtn = e.target.closest('[data-booking]');
      if (!openBtn && !bookBtn) return;
      if (state.edited && !window.confirm('저장하지 않은 변경이 있습니다. 다른 정산서를 열까요?')) return;
      if (openBtn) {
        const row = findRow(openBtn.getAttribute('data-open'));
        if (row) openRow(row);
        return;
      }
      openBooking(bookBtn.getAttribute('data-booking'));
    });
    $('#bookingPick').addEventListener('change', async function (e) {
      const v = e.target.value;
      if (!v) return;
      if (state.edited && !window.confirm('저장하지 않은 변경이 있습니다. 예약 정보로 채울까요?')) { e.target.value = ''; return; }
      await openBooking(v);
      e.target.value = '';
    });

    $('#parseBtn').addEventListener('click', doParse);
    $('#applyBtn').addEventListener('click', applyParsed);
    $('#clearPaste').addEventListener('click', function () {
      $('#bankPaste').value = '';
      state.parsed = [];
      renderParsed();
    });
    $('#bankPaste').addEventListener('paste', function () {
      setTimeout(doParse, 40);
    });
    $('#parseList').addEventListener('change', function (e) {
      const el = e.target;
      if (el.hasAttribute('data-pi-chk')) {
        const i = +el.getAttribute('data-pi-chk');
        if (state.parsed[i]) state.parsed[i].on = el.checked;
        el.closest('.pitem').classList.toggle('is-off', !el.checked);
      }
      if (el.hasAttribute('data-pi-bank')) {
        const i = +el.getAttribute('data-pi-bank');
        if (state.parsed[i]) state.parsed[i].bank = el.value;
        el.closest('.pitem').classList.toggle('is-unknown', !el.value);
      }
    });
    $('#parseList').addEventListener('input', function (e) {
      const el = e.target;
      if (el.hasAttribute('data-pi-amt')) {
        const i = +el.getAttribute('data-pi-amt');
        const v = digits(el.value);
        if (state.parsed[i]) state.parsed[i].amount = v === '' ? null : Number(v);
      }
      if (el.hasAttribute('data-pi-name')) {
        const i = +el.getAttribute('data-pi-name');
        if (state.parsed[i]) state.parsed[i].name = el.value;
      }
    });
    $('#parseList').addEventListener('blur', function (e) {
      const el = e.target;
      if (el.hasAttribute && el.hasAttribute('data-pi-amt')) {
        const v = digits(el.value);
        el.value = v === '' ? '' : won(v);
      }
    }, true);

    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        save(false);
      }
    });
    window.addEventListener('beforeunload', function (e) {
      if (state.edited) { e.preventDefault(); e.returnValue = ''; }
    });
    window.addEventListener('beforeprint', syncPageTitle);
  }

  async function boot() {
    if (!window.supabase || !window.supabase.createClient) {
      authMsg('데이터 연결 모듈을 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 새로고침해 주세요.');
      return;
    }
    state.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    bindUi();
    bindPaper();
    renderParsed();
    state.sb.auth.onAuthStateChange(function (event, session) {
      if (event === 'SIGNED_OUT') handleSession(null);
    });
    let res = await state.sb.auth.getSession();
    if (!(res && res.data && res.data.session)) {
      // 관리자 화면에서 바로 넘어올 때 토큰 갱신이 겹치면 한 번 더 확인
      await new Promise(function (r) { setTimeout(r, 900); });
      res = await state.sb.auth.getSession();
    }
    if (res && res.data && res.data.session) await handleSession(res.data.session);
    else setView('login');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
