/* =============================================================
   준투어 — 엑셀형 예약관리 (admin.html)
   -------------------------------------------------------------
   ▶ 데이터 : Supabase (joontour-board · public.bookings)
   ▶ 권한  : site_admins 에 등록된 관리자 이메일만 읽기/쓰기 (RLS)
   ▶ 셀 클릭 → 바로 입력 → Enter/Tab/포커스 아웃 시 자동 저장
   ▶ 계산 : 전체 여행요금 = 1인 × 인원 / 잔금 = 전체 + 추가비용 − 예약금
   ============================================================= */
(function () {
  'use strict';

  const SUPABASE_URL = 'https://lexomgfpawzxqoqbzrfp.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxleG9tZ2ZwYXd6eHFvcWJ6cmZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMzk0NzYsImV4cCI6MjExMTcxNTQ3Nn0.bL-TJprbdzyIMvLMdZytcjaNebX-q2AG_EHWj4T-m6c';

  const STATUSES = ['상담·가예약', '계약금 입금', '완납', '여행완료', '취소'];

  const $ = function (s) { return document.querySelector(s); };
  const $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  const state = {
    sb: null,
    user: null,
    isAdmin: false,
    rows: [],
    status: 'all',
    q: '',
    authMode: 'login',
    menuId: null,
    adding: false,
    view: 'sheet',
    cal: null,
    month: 'all',   /* 월별 탭 — 'all' | 'undated' | 'YYYY-MM' */
    dense: false,   /* 요약 보기 — 금액 5열(1인·전체·추가비용·예약금·잔금) + 총수익 숨김 */
    /* 상담 일지 */
    crows: [],
    cq: '',
    cstat: 'all',
    cpage: 1,      /* 100건씩 페이지 나누기 — 지금 페이지 */
    cHayVer: 0,    /* 검색용 문자열 캐시 버전 (행을 고치면 올린다) */
    cLoaded: false,
    cError: '',
    cAdding: false,
    cMenuId: null,
  };

  /* ---------------- 공통 유틸 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function num(v) { const n = Number(String(v == null ? '' : v).replace(/[^0-9.-]/g, '')); return isFinite(n) ? n : 0; }
  function digits(v) { return String(v == null ? '' : v).replace(/[^0-9]/g, ''); }
  function won(v) { return num(v).toLocaleString('ko-KR'); }
  function pad(n) { return String(n).padStart(2, '0'); }

  function todayKST() {
    // en-CA → YYYY-MM-DD
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }
  function nowHM() {
    const d = new Date();
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function daysFromToday(iso) {
    if (!iso) return null;
    const t = todayKST();
    const a = Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10));
    const b = Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
    if (!isFinite(a) || !isFinite(b)) return null;
    return Math.round((b - a) / 86400000);
  }

  /* 날짜 입력 해석: 261225 / 2026-12-25 / 26-12-25 / 26.12.25 / 12/25 / 12월 25일
     → 'YYYY-MM-DD' · 빈값은 null · 못 알아보면 undefined */
  function parseDateInput(raw) {
    let s = String(raw == null ? '' : raw).trim();
    if (!s) return null;
    s = s.replace(/\s+/g, '');
    let y = 0, mo = 0, d = 0, m;
    if (/^\d{8}$/.test(s)) {
      y = +s.slice(0, 4); mo = +s.slice(4, 6); d = +s.slice(6, 8);
    } else if (/^\d{6}$/.test(s)) {
      y = 2000 + (+s.slice(0, 2)); mo = +s.slice(2, 4); d = +s.slice(4, 6);
    } else if ((m = s.match(/^(\d{4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})\.?$/))) {
      y = +m[1]; mo = +m[2]; d = +m[3];
    } else if ((m = s.match(/^(\d{2})[.\-\/](\d{1,2})[.\-\/](\d{1,2})\.?$/))) {
      y = 2000 + (+m[1]); mo = +m[2]; d = +m[3];
    } else if ((m = s.match(/^(\d{1,2})[.\-\/](\d{1,2})\.?$/))) {
      y = +todayKST().slice(0, 4); mo = +m[1]; d = +m[2];
    } else if ((m = s.match(/^(\d{1,2})월(\d{1,2})일?$/))) {
      y = +todayKST().slice(0, 4); mo = +m[1]; d = +m[2];
    } else {
      return undefined;
    }
    if (!(mo >= 1 && mo <= 12) || !(d >= 1 && d <= 31)) return undefined;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return undefined;
    if (y < 1990 || y > 2100) return undefined;
    return y + '-' + pad(mo) + '-' + pad(d);
  }

  function fmtCellDate(iso) {
    if (!iso) return '';
    const p = String(iso).split('-');
    if (p.length < 3) return iso;
    return p[0].slice(2) + '.' + p[1] + '.' + p[2];
  }
  function fmtLongDate(iso) {
    if (!iso) return '';
    return iso.slice(0, 4) + '.' + iso.slice(5, 7) + '.' + iso.slice(8, 10);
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

  /* ---------------- 화면 전환 ---------------- */
  function setView(name) {
    $('#viewLogin').hidden = name !== 'login';
    $('#viewReset').hidden = name !== 'reset';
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

  function setAuthMode(mode) {
    state.authMode = mode;
    const isLogin = mode === 'login';
    const isSignup = mode === 'signup';
    const isRecover = mode === 'recover';
    $('#loginForm').hidden = !isLogin;
    $('#signupForm').hidden = !isSignup;
    $('#recoverForm').hidden = !isRecover;
    $('#authTitle').textContent = isSignup ? '관리자 계정 만들기' : isRecover ? '비밀번호 재설정' : '관리자 로그인';
    $('#authDesc').textContent = isSignup
      ? '관리자로 등록된 이메일로만 계정을 만들 수 있습니다.'
      : isRecover
        ? '가입한 이메일로 재설정 링크를 보내 드립니다.'
        : '예약 관리는 관리자 계정으로만 열립니다.';
    $('#authSwitch').hidden = isRecover;
    $('#recoverSwitch').hidden = !isLogin;
    $('#switchText').textContent = isSignup ? '이미 계정이 있으신가요?' : '처음이신가요?';
    $('#switchBtn').textContent = isSignup ? '로그인' : '계정 만들기';
    authMsg('');
    const focusEl = isSignup ? $('#signupEmail') : isRecover ? $('#recoverEmail') : $('#loginEmail');
    setTimeout(function () { try { focusEl.focus(); } catch (e) {} }, 60);
  }

  function busy(btn, on, label) {
    if (!btn) return;
    if (on) {
      btn.dataset.label = btn.textContent;
      btn.disabled = true;
      btn.textContent = label || '처리 중…';
    } else {
      btn.disabled = false;
      if (btn.dataset.label) btn.textContent = btn.dataset.label;
    }
  }

  function authErrorText(error) {
    const m = (error && error.message) ? String(error.message) : '';
    if (/Invalid login credentials/i.test(m)) return '이메일 또는 비밀번호가 맞지 않습니다.';
    if (/Email not confirmed/i.test(m)) return '이메일 확인이 필요합니다. 받은 메일의 확인 링크를 눌러 주세요.';
    if (/already registered|already been registered/i.test(m)) return '이미 가입된 이메일입니다. 로그인해 주세요.';
    if (/Password should be at least/i.test(m)) return '비밀번호가 너무 짧습니다. 8자 이상으로 정해 주세요.';
    if (/rate limit|too many/i.test(m)) return '시도가 너무 잦습니다. 잠시 뒤 다시 시도해 주세요.';
    if (/User not found/i.test(m)) return '가입되지 않은 이메일입니다.';
    return m || '처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
  }

  /* ---------------- 로그인 흐름 ---------------- */
  async function enterApp(user) {
    state.user = user;
    $('#appUser').textContent = user && user.email ? user.email : '';
    let admin = false;
    try {
      const res = await state.sb.rpc('is_admin');
      if (!res.error) admin = res.data === true;
    } catch (e) { /* 네트워크 오류 등 */ }
    state.isAdmin = admin;
    if (!admin) {
      $('#deniedEmail').textContent = (user && user.email ? user.email + ' ' : '') + '계정으로 로그인되어 있습니다.';
      setView('denied');
      return;
    }
    setView('app');
    await loadBookings();
  }

  async function handleSession(session) {
    if (session && session.user) {
      await enterApp(session.user);
    } else {
      state.user = null;
      state.isAdmin = false;
      state.rows = [];
      didAutoScrollToday = false;   /* 다시 로그인하면 오늘 날짜로 다시 맞춘다 */
      setAuthMode('login');
      setView('login');
    }
  }

  async function signOut() {
    try { await state.sb.auth.signOut(); } catch (e) {}
    state.rows = [];
    state.crows = [];
    state.cLoaded = false;
    state.cError = '';
    didAutoScrollToday = false;
    setAuthMode('login');
    setView('login');
  }

  /* ---------------- 데이터 ---------------- */
  /* 모객 3분할(직판·여행사·항공) + 수익 3분할(직판수익·여행사수익·항공수익)
     · DB에 정식 컬럼(direct_pax/agency_pax/air_pax/profit_direct/profit_agency/profit_air)이
       있으면 그 값을 쓴다.
     · 아직 컬럼을 만들지 않았으면 bookings.depositor(화면에는 보이지 않는 칸)에
       "PAX 4/2/1 · 수익 685080/0/0" 형태로 보관한다.
     · 예전 단일 수익("· 수익 685080" · profit 컬럼)은 그 행의 주 모객 구분
       (직판 > 여행사 > 항공)으로 넣어 읽는다 — 저장은 다시 3개 형식으로 한다. */
  function allocateProfit(direct, agency, air, profit) {
    const out = { direct: 0, agency: 0, air: 0 };
    if (!profit) return out;
    if (direct > 0) out.direct = profit;
    else if (agency > 0) out.agency = profit;
    else if (air > 0) out.air = profit;
    else out.direct = profit;   /* 모객 구분이 비어 있으면 직판으로 둔다 */
    return out;
  }

  function parseExtra(r) {
    const hasPax = Object.prototype.hasOwnProperty.call(r, 'direct_pax');
    const hasSplit = Object.prototype.hasOwnProperty.call(r, 'profit_direct');
    if (hasPax || hasSplit) {
      const direct = num(r.direct_pax), agency = num(r.agency_pax), air = num(r.air_pax);
      let pd = num(r.profit_direct), pa = num(r.profit_agency), pv = num(r.profit_air);
      if (!hasSplit) {
        const al = allocateProfit(direct, agency, air, num(r.profit));
        pd = al.direct; pa = al.agency; pv = al.air;
      }
      return {
        direct: direct, agency: agency, air: air,
        pDirect: pd, pAgency: pa, pAir: pv,
        native: true, split: hasSplit, legacyProfit: 0
      };
    }
    const s = String(r.depositor || '');
    const m = s.match(/PAX\s*(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)/i);
    const out = {
      direct: 0, agency: 0, air: 0,
      pDirect: 0, pAgency: 0, pAir: 0,
      native: false, split: false, legacyProfit: 0
    };
    if (m) {
      out.direct = num(m[1]); out.agency = num(m[2]); out.air = num(m[3]);
    } else if (r.pax > 0) {
      /* 아직 옮기지 않은 예약 — 메모 태그로 갈래를 정한다 */
      const memo = String(r.memo || '');
      if (/저수익|항공만/.test(memo)) out.air = Number(r.pax);
      else if (/여행사모객/.test(memo)) out.agency = Number(r.pax);
      else out.direct = Number(r.pax);
    }
    const split = s.match(/수익\s*(-?\d+)\s*\/\s*(-?\d+)\s*\/\s*(-?\d+)/);
    if (split) {
      out.pDirect = num(split[1]); out.pAgency = num(split[2]); out.pAir = num(split[3]);
      out.split = true;
    } else {
      const legacy = s.match(/수익\s*(-?\d+)/);
      if (legacy) {
        out.legacyProfit = num(legacy[1]);
        const al = allocateProfit(out.direct, out.agency, out.air, out.legacyProfit);
        out.pDirect = al.direct; out.pAgency = al.agency; out.pAir = al.air;
      }
    }
    return out;
  }

  function toInt(v, max) {
    const d = digits(v);
    if (!d) return 0;
    const n = Number(d);
    return max && n > max ? max : n;
  }

  /* 화면 행 → DB에 쓸 모객·수익 값 (정식 컬럼 또는 보관용 depositor) */
  function extraPatch(row) {
    if (row.nativeExtra) {
      const patch = {
        direct_pax: row.direct || 0, agency_pax: row.agencyPax || 0, air_pax: row.air || 0
      };
      if (row.splitNative) {
        patch.profit_direct = row.pDirect || 0;
        patch.profit_agency = row.pAgency || 0;
        patch.profit_air = row.pAir || 0;
      } else {
        patch.profit = (row.pDirect || 0) + (row.pAgency || 0) + (row.pAir || 0);
      }
      return patch;
    }
    return {
      depositor: 'PAX ' + (row.direct || 0) + '/' + (row.agencyPax || 0) + '/' + (row.air || 0) +
        ' · 수익 ' + (row.pDirect || 0) + '/' + (row.pAgency || 0) + '/' + (row.pAir || 0)
    };
  }

  function normalizeRow(r) {
    const leader = r.leader_name
      ? r.leader_name
      : (r.customer_name && r.customer_name !== '미입력' ? r.customer_name : '');
    const ex = parseExtra(r);
    return {
      id: r.id,
      status: r.status || '상담·가예약',
      reserved_at: r.reserved_at || null,   /* 예약일은 저장된 값만 표시 — 비어 있으면 빈 칸(등록일로 대신 채우지 않음) */
      depart_date: r.depart_date || null,
      itinerary: r.itinerary || '',
      agency: r.agency || '',
      leader: leader,
      customer: r.customer_name || '',
      pax: r.pax == null ? null : Number(r.pax),
      direct: ex.direct,
      agencyPax: ex.agency,
      air: ex.air,
      pDirect: ex.pDirect,
      pAgency: ex.pAgency,
      pAir: ex.pAir,
      legacyProfit: ex.legacyProfit || 0,
      splitStored: !!ex.split,
      nativeExtra: ex.native,
      splitNative: !!ex.split,
      depositor: r.depositor || '',
      region: r.region || r.course || '',
      land: r.land_company || '',
      price: Number(r.price_per_person || 0),
      extra: Number(r.extra_cost || 0),
      deposit: Number(r.deposit_amount || 0),
      legacyTotal: Number(r.total_amount || 0),
      memo: r.memo || '',
      created_at: r.created_at || ''
    };
  }

  /* 수익 합계 */
  function profitTotal(row) {
    return (Number(row.pDirect) || 0) + (Number(row.pAgency) || 0) + (Number(row.pAir) || 0);
  }

  /* 인원 합계 = 직판 + 여행사 + 항공  */
  function sumPax(row) {
    return (Number(row.direct) || 0) + (Number(row.agencyPax) || 0) + (Number(row.air) || 0);
  }
  function paxTotal(row) {
    const s = sumPax(row);
    if (s > 0) return s;
    return row.pax && row.pax > 0 ? Number(row.pax) : 0;
  }

  function effPax(row) {
    const p = paxTotal(row);
    return p > 0 ? p : 1;
  }
  function totalOf(row) {
    if (row.price > 0) return row.price * effPax(row);
    return row.legacyTotal || 0;
  }
  function extraOf(row) { return row.extra || 0; }
  function dueOf(row) { return Math.max(0, totalOf(row) + extraOf(row) - (row.deposit || 0)); }
  function ddayOf(row) { return daysFromToday(row.depart_date); }

  /* 출발일 기준 행 채우기 구분
     cancel = 취소(가장 어두운 색·최우선) · past = 이미 출발(남색) ·
     soon = 오늘~D-15(연노랑) · '' = 기본 배경 */
  function rowTone(iso, status) {
    if (status === '취소') return 'cancel';
    const d = daysFromToday(iso || null);
    if (d === null) return '';
    if (d < 0) return 'past';
    if (d <= 15) return 'soon';
    return '';
  }

  function sortRows() {
    state.rows.sort(function (a, b) {
      const ad = a.depart_date || '';
      const bd = b.depart_date || '';
      if (ad && bd && ad !== bd) return ad < bd ? -1 : 1;
      if (ad && !bd) return -1;
      if (!ad && bd) return 1;
      return String(a.created_at || '').localeCompare(String(b.created_at || ''));
    });
  }

  async function loadBookings() {
    const tbody = $('#rows');
    tbody.innerHTML = '<tr><td colspan="22" style="text-align:center;color:#6f7a74;padding:34px">예약을 불러오는 중…</td></tr>';
    const res = await state.sb.from('bookings').select('*');
    if (res.error) {
      tbody.innerHTML = '';
      $('#rows').innerHTML = '<tr><td colspan="22" style="text-align:center;color:#a6402f;padding:34px">예약을 불러오지 못했습니다 · ' + esc(res.error.message) + '</td></tr>';
      toast('목록을 불러오지 못했습니다', true);
      return;
    }
    state.rows = (res.data || []).map(normalizeRow);
    sortRows();
    render();
    markSaved();
    normalizeLegacyProfit();
  }

  /* 예전 단일 수익("· 수익 685080")으로 저장되어 있던 행을
     세 칸 형식("· 수익 685080/0/0")으로 한 번만 다시 저장한다.
     정산서 연동·인원 수정이 수익을 다른 칸으로 옮기지 않게 하기 위함이다. */
  async function normalizeLegacyProfit() {
    const targets = state.rows.filter(function (r) {
      return !r.nativeExtra && r.legacyProfit && !r.splitStored;
    });
    if (!targets.length) return;
    let done = 0;
    for (let i = 0; i < targets.length; i++) {
      const r = targets[i];
      const patch = extraPatch({
        direct: r.direct, agencyPax: r.agencyPax, air: r.air,
        pDirect: r.pDirect, pAgency: r.pAgency, pAir: r.pAir, nativeExtra: false
      });
      try {
        const res = await state.sb.from('bookings').update(patch).eq('id', r.id);
        if (res.error) continue;
        r.depositor = patch.depositor;
        r.legacyProfit = 0;
        r.splitStored = true;
        done += 1;
      } catch (e) { /* 다음 행으로 */ }
    }
    if (done) markSaved();
  }

  /* ---------------- 필터·검색 ---------------- */
  function passesSearch(r) {
    const q = state.q.trim().toLowerCase();
    if (!q) return true;
    const hay = [r.leader, r.region, r.land, r.agency, r.memo, r.itinerary, r.status].join(' ').toLowerCase();
    return hay.indexOf(q) >= 0;
  }

  function matchesTab(r, tab) {
    const d = ddayOf(r);
    const closed = r.status === '여행완료' || r.status === '취소';
    if (tab === 'all') return true;
    if (tab === 'upcoming') return !closed && (d === null || d >= 0);
    if (tab === 'soon') return d !== null && d >= 0 && d <= 15 && r.status !== '취소';
    if (tab === 'done') return closed || (d !== null && d < 0);
    return true;
  }

  /* 월별 탭 — 출발일의 연월로 묶는다. 월이 바뀌면 요약 카드·상태바·표가
     모두 그 달 기준으로 다시 계산된다. */
  function monthKeyOf(r) { return r.depart_date ? String(r.depart_date).slice(0, 7) : ''; }
  function monthLabel(key) {
    if (!key) return '출발일 미정';
    return key.slice(2, 4) + '.' + key.slice(5, 7);
  }
  function monthLongLabel(key) {
    if (!key) return '출발일 미정';
    return key.slice(0, 4) + '년 ' + (+key.slice(5, 7)) + '월';
  }
  function matchesMonth(r, key) {
    if (!key || key === 'all') return true;
    if (key === 'undated') return !r.depart_date;
    return monthKeyOf(r) === key;
  }
  /* 데이터에 있는 연월을 오름차순으로 — 마지막에 출발일 미정 */
  function monthKeys(rows) {
    const seen = {};
    let undated = 0;
    rows.forEach(function (r) {
      const k = monthKeyOf(r);
      if (!k) { undated += 1; return; }
      seen[k] = (seen[k] || 0) + 1;
    });
    const keys = Object.keys(seen).sort();
    return { keys: keys, count: seen, undated: undated };
  }

  function baseRows() { return state.rows.filter(passesSearch); }
  function monthRows() { return baseRows().filter(function (r) { return matchesMonth(r, state.month); }); }
  function visibleRows() { return monthRows().filter(function (r) { return matchesTab(r, state.status); }); }

  /* ---------------- 렌더 ---------------- */
  function render() {
    renderTabs();
    renderMonthTabs();
    const base = monthRows();
    const rows = base.filter(function (r) { return matchesTab(r, state.status); });
    renderSummary(rows);
    renderSheet(rows);
    renderFoot();
    renderStatusbar(rows);
    if (state.view === 'cal') renderCalendar();
    if (state.view === 'consult' && state.cLoaded && !state.cError) renderConsult();
    if (state.dense) fitDenseWidth();
    scheduleTodayScroll(rows);
  }

  /* ---------------- 오늘 날짜로 자동 스크롤 -------------
     페이지를 열고 표가 처음 그려졌을 때만, 오늘 이후 가장 가까운 출발일
     (취소 제외) 행을 표 위쪽(머리글 아래 살짝)에 보여 준다.
     지난 기록은 그대로 위에 남아 있어 마우스 휠로 올려 보면 된다.
     한 번만 움직이도록 didAutoScrollToday 를 두어, 이후 셀 편집·필터·월 탭·
     직접 스크롤로 표가 다시 그려져도 강제로 내려가지 않는다. */
  let didAutoScrollToday = false;
  const SHEET_HEAD_H = 48;   /* sticky 머리글 높이 — 열 문자 줄 15 + 열 이름 줄 33 */

  function scheduleTodayScroll(rows) {
    if (didAutoScrollToday || state.view !== 'sheet') return;
    if (!rows || !rows.length) return;
    const run = function (tries) { scrollToTodayRow(rows, tries || 0); };
    if (window.requestAnimationFrame) {
      /* 앱 화면이 막 열린 직후라 두 프레임 뒤에 높이를 재야 정확하다 */
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () { run(0); });
      });
    } else {
      setTimeout(function () { run(0); }, 60);
    }
  }

  function scrollToTodayRow(rows, tries) {
    if (didAutoScrollToday || state.view !== 'sheet') return;
    const scroll = $('#sheetScroll');
    if (!scroll) return;
    /* 표가 아직 화면에 안 붙었거나 높이가 0이면 잠깐 뒤에 다시 시도한다 */
    if (scroll.clientHeight < 40) {
      if (tries < 12) { setTimeout(function () { scrollToTodayRow(rows, tries + 1); }, 50); }
      return;
    }
    const today = todayKST();
    let target = null;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (r.status === '취소' || !r.depart_date) continue;
      if (String(r.depart_date).slice(0, 10) >= today) { target = r; break; }
    }
    /* 오늘 이후 출발이 없으면 맨 아래(가장 최근 지난 출발)로 */
    if (!target) {
      didAutoScrollToday = true;
      scroll.scrollTop = scroll.scrollHeight;
      return;
    }
    const trs = $$('#rows tr[data-id]');
    let tr = null;
    for (let j = 0; j < trs.length; j++) {
      if (trs[j].getAttribute('data-id') === String(target.id)) { tr = trs[j]; break; }
    }
    if (!tr) {
      didAutoScrollToday = true;
      scroll.scrollTop = scroll.scrollHeight;
      return;
    }
    /* 휴대폰처럼 표가 페이지 전체로 늘어나 안쪽 스크롤이 없는 화면은
       페이지 자체를 움직이고, 이미 눈앞에 있으면 그대로 둔다 */
    if (scroll.scrollHeight <= scroll.clientHeight + 4) {
      const rect = tr.getBoundingClientRect();
      const bar = document.querySelector('.xbar');
      const barH = bar ? bar.getBoundingClientRect().height : 0;
      const vh = window.innerHeight || 800;
      if (rect.top < barH + 12 || rect.top > vh - 80) {
        const y = Math.max(0, rect.top + (window.pageYOffset || 0) - barH - 8);
        if (window.scrollTo) window.scrollTo(0, y);
        else window.scrollTop = y;
      }
      didAutoScrollToday = true;
      return;
    }
    const delta = tr.getBoundingClientRect().top - scroll.getBoundingClientRect().top;
    scroll.scrollTop = Math.max(0, scroll.scrollTop + delta - SHEET_HEAD_H - 6);
    didAutoScrollToday = true;
  }

  /* 상태 탭 숫자 — 지금 고른 달 안에서 센다 (전체 달이면 예전과 같다) */
  function renderTabs() {
    const base = monthRows();
    const tabs = [
      { key: 'all', label: '전체' },
      { key: 'upcoming', label: '출발 예정' },
      { key: 'soon', label: 'D-15 이내' },
      { key: 'done', label: '완료' }
    ];
    let html = '';
    tabs.forEach(function (t) {
      const n = base.filter(function (r) { return matchesTab(r, t.key); }).length;
      html += '<button class="xtab' + (state.status === t.key ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' + (state.status === t.key) + '" data-tab="' + t.key + '">' + t.label + ' <b>' + n + '</b></button>';
    });
    $('#statusTabs').innerHTML = html;
  }

  /* 월별 탭 — 실제 데이터에 있는 연월만 오름차순으로 (미정은 맨 뒤) */
  function renderMonthTabs() {
    const box = $('#monthTabs');
    if (!box) return;
    const all = baseRows();
    const m = monthKeys(all);
    let html = '<button class="xtab xtab--month' + (state.month === 'all' ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' + (state.month === 'all') + '" data-month="all">전체 <b>' + all.length + '</b></button>';
    m.keys.forEach(function (k) {
      html += '<button class="xtab xtab--month' + (state.month === k ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' + (state.month === k) + '" data-month="' + k + '" title="' + monthLongLabel(k) + ' 출발">'
        + monthLabel(k) + ' <b>' + m.count[k] + '</b></button>';
    });
    if (m.undated) {
      html += '<button class="xtab xtab--month xtab--undated' + (state.month === 'undated' ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' + (state.month === 'undated') + '" data-month="undated" title="출발일이 비어 있는 예약">미정 <b>' + m.undated + '</b></button>';
    }
    box.innerHTML = html;
  }

  /* 보기 범위 — 전체 보기 / 요약 보기 (금액 5열 + 총수익 숨김, 값과 입력은 그대로) */
  function setDense(on, silent) {
    const changed = state.dense !== !!on;
    state.dense = !!on;
    const grid = $('#grid');
    if (grid) grid.classList.toggle('is-sum', state.dense);
    const bAll = $('#modeAll'), bSum = $('#modeSum');
    if (bAll) { bAll.classList.toggle('is-on', !state.dense); bAll.setAttribute('aria-selected', String(!state.dense)); }
    if (bSum) { bSum.classList.toggle('is-on', state.dense); bSum.setAttribute('aria-selected', String(state.dense)); }
    try { localStorage.setItem(DENSE_KEY, state.dense ? 'sum' : 'all'); } catch (e) {}
    if (state.dense) {
      /* 숨겨진 칸에 커서가 남아 있으면 빠져나온다 */
      const act = document.activeElement;
      if (act && act.classList && act.classList.contains('cellin')) {
        const td = act.closest('td');
        if (td && td.classList.contains('xc-money')) act.blur();
      }
      closeMenu();
    }
    if (!silent && changed) toast(state.dense ? '요약 보기 — 금액 5열과 총수익을 숨겼습니다' : '전체 보기 — 모든 열을 보여 줍니다');
    fitDenseWidth();
  }

  /* 요약 보기에서 남는 가로 폭을 메모 열에 준다 (표가 화면 폭을 채우도록) */
  const COL_W = { all: 0, dense: 0, memo: 230 };
  function measureCols() {
    const memoCol = $('#grid colgroup col.xc-memo');
    COL_W.memo = memoCol ? (parseFloat(memoCol.style.width) || 230) : 230;
    let all = 0, dense = 0;
    $$('#grid colgroup col').forEach(function (c) {
      const w = parseFloat(c.style.width) || 0;
      all += w;
      if (!c.classList.contains('xc-money')) dense += w;
    });
    COL_W.all = all;
    COL_W.dense = dense;
  }
  function fitDenseWidth() {
    const grid = $('#grid');
    if (!grid) return;
    const memoCol = grid.querySelector('colgroup col.xc-memo');
    const scroll = $('#sheetScroll');
    if (!state.dense || !memoCol || !scroll) {
      grid.style.width = '';
      if (memoCol) memoCol.style.width = '';
      return;
    }
    if (!COL_W.dense) measureCols();
    const avail = scroll.clientWidth;
    if (!avail || avail < 400) return;   /* 달력 보기 등으로 숨겨져 있을 때 */
    const base = COL_W.dense - COL_W.memo;
    const table = Math.max(COL_W.dense, avail - 2);
    memoCol.style.width = (table - base) + 'px';
    grid.style.width = table + 'px';
  }

  const DENSE_KEY = 'joontour.admin.viewScope';

  function renderSummary(rows) {
    let paxSum = 0, total = 0, extra = 0, due = 0, dueCount = 0, paidCount = 0, soon = 0, nearest = null;
    let dSum = 0, aSum = 0, vSum = 0, pdSum = 0, paSum = 0, pvSum = 0;
    const today = todayKST();
    rows.forEach(function (r) {
      paxSum += paxTotal(r);
      dSum += (Number(r.direct) || 0);
      aSum += (Number(r.agencyPax) || 0);
      vSum += (Number(r.air) || 0);
      pdSum += (Number(r.pDirect) || 0);
      paSum += (Number(r.pAgency) || 0);
      pvSum += (Number(r.pAir) || 0);
      total += totalOf(r);
      extra += extraOf(r);
      const d = dueOf(r);
      due += d;
      if (d > 0) dueCount += 1; else paidCount += 1;
      const dd = ddayOf(r);
      if (dd !== null && dd >= 0 && dd <= 15 && r.status !== '취소') {
        soon += 1;
        if (nearest === null || dd < nearest.dd) nearest = { dd: dd, date: r.depart_date };
      }
    });
    const profitSum = pdSum + paSum + pvSum;

    $('#sumCount').innerHTML = rows.length + '<small>건</small> <span style="font-size:13px;color:#8a9791;font-weight:500">/</span> ' + paxSum + '<small>명</small>';
    const profitBoxEl = $('#sumProfitBox');
    if (profitBoxEl) profitBoxEl.innerHTML = won(profitSum) + '<small>원</small>';
    setPaxNum($('#sumPaxDirect'), dSum);
    setPaxNum($('#sumPaxAgency'), aSum);
    setPaxNum($('#sumPaxAir'), vSum);
    setPaxWon($('#sumWonDirect'), pdSum);
    setPaxWon($('#sumWonAgency'), paSum);
    setPaxWon($('#sumWonAir'), pvSum);
    const profitEl = $('#sumProfit');
    if (profitEl) profitEl.textContent = '총 수익 ' + won(profitSum) + '원';
    $('#sumTotal').innerHTML = won(total) + '<small>원</small>';
    $('#sumExtra').textContent = extra > 0 ? '추가비용 ' + won(extra) + '원 별도' : '추가비용 없음';
    $('#sumDue').innerHTML = won(due) + '<small>원</small>';
    $('#sumDueSub').textContent = due > 0 ? dueCount + '건 미수 · 완납 ' + paidCount + '건' : '미수 없음';
    $('#sumSoon').innerHTML = soon + '<small>건</small>';
    $('#sumSoonSub').textContent = nearest
      ? '가장 빠른 출발 D-' + nearest.dd + ' · ' + nearest.date.slice(5, 7) + '/' + nearest.date.slice(8, 10)
      : (today ? '예정된 출발 없음' : '');
  }

  /* 요약 카드1의 3열 표 — 구분별 인원을 큰 숫자로 */
  function setPaxNum(el, pax) {
    if (el) el.innerHTML = pax + '<small>명</small>';
  }
  /* 그 바로 아래 줄 — 그 구분의 수익(쉼표 포함) */
  function setPaxWon(el, profit) {
    if (el) el.innerHTML = won(profit) + '<small>원</small>';
  }

  function renderStatusbar(rows) {
    let pax = 0, total = 0, due = 0, pd = 0, pa = 0, pv = 0;
    rows.forEach(function (r) {
      pax += paxTotal(r); total += totalOf(r); due += dueOf(r);
      pd += (Number(r.pDirect) || 0); pa += (Number(r.pAgency) || 0); pv += (Number(r.pAir) || 0);
    });
    $('#stRows').innerHTML = '행 <b>' + rows.length + '</b>건';
    $('#stPax').innerHTML = '인원 합계 <b>' + pax + '</b>명';
    $('#stTotal').innerHTML = '전체 여행요금 합계 <b>' + won(total) + '</b>원';
    $('#stDue').innerHTML = '미수 잔금 <b>' + won(due) + '</b>원';
    const pEl = $('#stProfit');
    if (pEl) {
      pEl.innerHTML = '수익 합계 <b>' + won(pd + pa + pv) + '</b>원' +
        '<span class="xstatusbar__split"> · 직판 <b>' + won(pd) + '</b> · 여행사 <b>' +
        won(pa) + '</b> · 항공 <b>' + won(pv) + '</b></span>';
    }
  }

  /* =============================================================
     달력 보기
     ============================================================= */
  const WEEK_KO = ['일', '월', '화', '수', '목', '금', '토'];

  function paxText(r) { const p = paxTotal(r); return p ? p + '명' : '인원 미정'; }
  function leaderText(r) { return r.leader || '대표자 없음'; }

  /* 여행사 칸에 여행사가 아닌 구분값(직판·항공만·준투어 등)이 들어 있는 경우 —
     달력에는 여행사명으로 붙이지 않는다. 실제 여행사명이 들어 있을 때만 붙인다. */
  const NON_AGENCY_NAMES = ['항공만', '항공', '직판', '준투어', '개인', '개인모객', '여행사', '없음', '미정', '-', '—'];
  function agencyName(r) {
    const a = String(r.agency || '').replace(/\s+/g, ' ').trim();
    if (!a) return '';
    if (NON_AGENCY_NAMES.indexOf(a) >= 0) return '';
    if (/^(직판|준투어)(\s|·|\/|$)/.test(a)) return '';
    return a;
  }
  /* 달력에 쓰는 이름 — 여행사 팀은 '여행사명 대표자명', 그 밖에는 대표자명만 */
  function whoText(r) {
    const a = agencyName(r);
    if (a && r.leader) return a + ' ' + r.leader;
    if (a) return a;
    return leaderText(r);
  }
  function calBadgeHtml(r) {
    const a = agencyName(r);
    let who;
    if (a) who = '<b class="calb__ag">' + esc(a) + '</b>' + (r.leader ? ' ' + esc(r.leader) : '');
    else who = esc(leaderText(r));
    return who + ' · ' + esc(paxText(r)) + (r.region ? ' · ' + esc(r.region) : '');
  }
  function calBadgeTitle(r) {
    return whoText(r) + ' · ' + paxText(r) +
      (r.itinerary ? ' · ' + r.itinerary : '') +
      (r.region ? ' · ' + r.region : '') +
      ' · ' + r.status + ' · 잔금 ' + won(dueOf(r)) + '원';
  }

  function calInitMonth() {
    if (state.cal) return;
    const t = todayKST();
    state.cal = { y: +t.slice(0, 4), m: +t.slice(5, 7) - 1 };
  }

  /* ---------------- 달력의 보는 달 ↔ 상단 '출발월' 탭 ----------------
     둘을 같은 달로 맞춘다. 12월 탭이 켜진 채 1월로 넘어가 달력이 비어
     보이거나, 출발월 버튼을 눌러도 달력이 그 달로 가지 않던 문제를 막는다. */
  function calKeyOf(y, m) { return y + '-' + pad(m + 1); }
  function hasTeamsIn(key) {
    return baseRows().some(function (r) {
      return r.depart_date && String(r.depart_date).slice(0, 7) === key;
    });
  }
  /* '전체'를 눌렀을 때 보여 줄 달 — 이번 달에 예약이 있으면 이번 달,
     없으면 가장 가까운(앞으로 먼저) 예약 달 */
  function calDefaultKey() {
    const keys = monthKeys(baseRows()).keys;
    const todayKey = todayKST().slice(0, 7);
    if (!keys.length) return todayKey;
    if (keys.indexOf(todayKey) >= 0) return todayKey;
    for (let i = 0; i < keys.length; i++) if (keys[i] > todayKey) return keys[i];
    return keys[keys.length - 1];
  }
  /* 달력을 그 달로 옮기고, 그 달에 출발 팀이 있으면 출발월 탭도 그 달로;
     없으면 '전체'로 둔다(탭에 없는 달에 묶여 비어 보이지 않게) */
  function calMoveTo(key) {
    if (!/^\d{4}-\d{2}$/.test(key)) return;
    state.cal = { y: +key.slice(0, 4), m: +key.slice(5, 7) - 1 };
    state.month = hasTeamsIn(key) ? key : 'all';
  }
  /* 달력은 언제나 지금 보고 있는 달의 팀을 그린다 — 상태·검색만 적용하고
     월 필터에는 묶이지 않는다(월은 달력의 이전/다음 달 버튼이 정한다). */
  function calRows() {
    return baseRows().filter(function (r) {
      return !!r.depart_date && matchesTab(r, state.status);
    });
  }

  function calShift(delta) {
    calInitMonth();
    const d = new Date(Date.UTC(state.cal.y, state.cal.m + delta, 1));
    state.cal = { y: d.getUTCFullYear(), m: d.getUTCMonth() };
    calMoveTo(calKeyOf(state.cal.y, state.cal.m));
    render();          /* 출발월 탭과 달력이 같은 달을 가리키도록 함께 다시 그린다 */
  }

  function calGoToday() {
    calInitMonth();
    const t = todayKST();
    state.cal = { y: +t.slice(0, 4), m: +t.slice(5, 7) - 1 };
    calMoveTo(t.slice(0, 7));
    render();
  }

  function setAdminView(v) {
    state.view = (v === 'cal' || v === 'consult') ? v : 'sheet';
    const isCal = state.view === 'cal';
    const isConsult = state.view === 'consult';
    const bSheet = $('#viewSheet'), bCal = $('#viewCal'), bCons = $('#viewConsult');
    if (bSheet) { bSheet.classList.toggle('is-on', !isCal && !isConsult); bSheet.setAttribute('aria-selected', String(!isCal && !isConsult)); }
    if (bCal) { bCal.classList.toggle('is-on', isCal); bCal.setAttribute('aria-selected', String(isCal)); }
    if (bCons) { bCons.classList.toggle('is-on', isConsult); bCons.setAttribute('aria-selected', String(isConsult)); }
    const sheet = $('#sheetPanel'), fx = $('.xformula'), sb = $('.xstatusbar'), cal = $('#calPanel'), cons = $('#consultPanel');
    if (sheet) sheet.hidden = isCal || isConsult;
    if (fx) fx.hidden = isCal || isConsult;
    if (sb) sb.hidden = isCal || isConsult;
    if (cal) cal.hidden = !isCal;
    if (cons) cons.hidden = !isConsult;
    /* 툴바 — 상담 일지는 자기 상태 필터·검색·추가 버튼을 쓴다 */
    ['#statusTabs', '#searchWrap', '#csvBtn', '#newBtn', '#monthBar'].forEach(function (s) {
      const el = $(s); if (el) el.hidden = isConsult;
    });
    ['#cTabs', '#cSearchWrap', '#cNewBtn'].forEach(function (s) {
      const el = $(s); if (el) el.hidden = !isConsult;
    });
    if (isCal) {
      closeMenu(); closeCMenu(); closeCalModal();
      /* 표에서 고른 출발월이 있으면 달력도 그 달부터 연다 */
      if (state.month === 'undated') state.month = 'all';
      if (/^\d{4}-\d{2}$/.test(state.month)) {
        state.cal = { y: +state.month.slice(0, 4), m: +state.month.slice(5, 7) - 1 };
      }
      renderCalendar();
    }
    else if (isConsult) { closeMenu(); closeCalModal(); if (!state.cLoaded) loadConsultations(); else renderConsult(); }
    else fitDenseWidth();
  }

  function renderCalendar() {
    calInitMonth();
    const y = state.cal.y, m = state.cal.m;
    const titleEl = $('#calTitle');
    if (titleEl) titleEl.textContent = y + '년 ' + (m + 1) + '월';

    const rows = calRows();
    const byDate = {};
    rows.forEach(function (r) {
      if (!byDate[r.depart_date]) byDate[r.depart_date] = [];
      byDate[r.depart_date].push(r);
    });

    const prefix = y + '-' + pad(m + 1) + '-';
    let teams = 0, pax = 0, due = 0;
    Object.keys(byDate).forEach(function (d) {
      if (d.indexOf(prefix) !== 0) return;
      byDate[d].forEach(function (r) {
        if (r.status === '취소') return;
        teams += 1; pax += paxTotal(r); due += dueOf(r);
      });
    });
    const sumEl = $('#calSum');
    if (sumEl) {
      sumEl.innerHTML = '이 달 출발 <b>' + teams + '팀</b> · <b>' + pax + '명</b>' +
        (due > 0 ? ' · 잔금 <b>' + won(due) + '원</b>' : '');
    }

    const undated = baseRows().filter(function (r) { return !r.depart_date; }).length;
    const footEl = $('#calFoot');
    if (footEl) {
      let legend = '';
      STATUSES.forEach(function (s) {
        legend += '<span class="calleg"><i data-st="' + esc(s) + '"></i>' + esc(s) + '</span>';
      });
      footEl.innerHTML = legend +
        (undated ? '<span class="xcal__note">출발일 미정 <b>' + undated + '건</b>은 달력에 나오지 않습니다 · 표 보기에서 출발일을 넣어 주세요</span>' :
          '<span class="xcal__note">날짜를 누르면 그날 출발 팀의 대표자 · 인원 · 일정 · 지역이 열립니다</span>');
    }

    const grid = $('#calGrid');
    if (!grid) return;
    const startDow = new Date(Date.UTC(y, m, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const cells = Math.ceil((startDow + daysInMonth) / 7) * 7;
    const today = todayKST();

    let html = '<div class="caldow">';
    WEEK_KO.forEach(function (w, i) {
      html += '<div class="' + (i === 0 ? 'is-sun' : (i === 6 ? 'is-sat' : '')) + '">' + w + '</div>';
    });
    html += '</div>';

    for (let i = 0; i < cells; i++) {
      const dt = new Date(Date.UTC(y, m, i - startDow + 1));
      const iso = dt.getUTCFullYear() + '-' + pad(dt.getUTCMonth() + 1) + '-' + pad(dt.getUTCDate());
      const out = dt.getUTCMonth() !== m;
      const dow = dt.getUTCDay();
      const list = byDate[iso] || [];
      const cls = ['calcell'];
      if (out) cls.push('is-out');
      if (dow === 0) cls.push('is-sun');
      if (dow === 6) cls.push('is-sat');
      if (iso === today) cls.push('is-today');
      if (list.length) cls.push('is-has');
      html += '<div class="' + cls.join(' ') + '" data-date="' + iso + '"' +
        (list.length ? ' role="button" tabindex="0" aria-label="' + esc((+iso.slice(5, 7)) + '월 ' + (+iso.slice(8, 10)) + '일 출발 ' + list.length + '팀') + '"' : '') + '>';
      html += '<div class="calcell__d"><span>' + dt.getUTCDate() + '</span>' +
        (iso === today ? '<em>오늘</em>' : '') +
        (list.length ? '<b>' + list.length + '</b>' : '') + '</div>';
      if (list.length) {
        html += '<div class="calcell__b">';
        list.slice(0, 3).forEach(function (r) {
          html += '<button type="button" class="calb" data-date="' + iso + '" data-st="' + esc(r.status) + '" title="' + esc(calBadgeTitle(r)) + '">' + calBadgeHtml(r) + '</button>';
        });
        if (list.length > 3) html += '<span class="calb__more">+' + (list.length - 3) + '</span>';
        html += '</div>';
      }
      html += '</div>';
    }
    grid.innerHTML = html;
  }

  function calDayRows(iso) {
    return calRows().filter(function (r) { return r.depart_date === iso; });
  }

  function closeCalModal() {
    const m = $('#calModal');
    if (!m) return;
    m.hidden = true;
  }

  function openCalDay(iso) {
    const list = calDayRows(iso);
    if (!list.length) return;
    const dt = new Date(iso + 'T00:00:00Z');
    const today = todayKST();
    const head = (iso.slice(0, 4) === today.slice(0, 4) ? '' : iso.slice(0, 4) + '년 ') +
      (dt.getUTCMonth() + 1) + '월 ' + dt.getUTCDate() + '일 (' + WEEK_KO[dt.getUTCDay()] + ')';
    $('#calModalTitle').textContent = head;

    let pax = 0, due = 0;
    list.forEach(function (r) { pax += paxTotal(r); due += dueOf(r); });
    $('#calModalSub').textContent = '출발 ' + list.length + '팀 · ' + (pax > 0 ? pax + '명' : '인원 미정') + ' · 잔금 ' + won(due) + '원';

    let html = '';
    list.forEach(function (r) {
      let dl = '';
      function row(label, value, cls) {
        return '<div' + (cls ? ' class="' + cls + '"' : '') + '><dt>' + label + '</dt><dd>' + value + '</dd></div>';
      }
      dl += row('인원', (function () {
        const p = paxTotal(r);
        if (!p) return '미정';
        const bits = [];
        if (r.direct) bits.push('직판 ' + r.direct);
        if (r.agencyPax) bits.push('여행사 ' + r.agencyPax);
        if (r.air) bits.push('항공 ' + r.air);
        return '<b>' + p + '</b>명' + (bits.length > 1 ? ' (' + bits.join(' · ') + ')' : '');
      })());
      dl += row('일정', esc(r.itinerary || '—'));
      dl += row('지역', esc(r.region || '—'));
      dl += row('잔금', won(dueOf(r)) + '원', 'money');
      dl += row('랜드', esc(r.land || '—'));
      dl += row('여행사', esc(r.agency || '—'));
      dl += row('예약일', r.reserved_at ? fmtLongDate(r.reserved_at) : '—');
      if (r.customer && r.customer !== r.leader) dl += row('예약자', esc(r.customer));
      if (r.memo) dl += row('메모', esc(r.memo), 'wide');

      html += '<article class="caltm" data-st="' + esc(r.status) + '">' +
        '<div class="caltm__head">' +
          '<div class="caltm__who"><strong>' + esc(whoText(r)) + '</strong>' +
          '<span class="caltm__st" data-st="' + esc(r.status) + '">' + esc(r.status) + '</span></div>' +
          '<span class="caltm__dday">' + ddayBadge(r) + '</span>' +
        '</div>' +
        '<dl class="caltm__dl">' + dl + '</dl>' +
        '<div class="caltm__foot"><span class="caltm__meta">표에서 바로 고치기</span>' +
          '<button class="xbtn" type="button" data-goto="' + esc(r.id) + '">표에서 보기</button></div>' +
      '</article>';
    });
    $('#calModalBody').innerHTML = html;
    $('#calModal').hidden = false;
  }

  function showRowInSheet(id) {
    closeCalModal();
    state.status = 'all';
    if (state.q) { state.q = ''; const si = $('#searchInput'); if (si) si.value = ''; }
    setAdminView('sheet');
    render();
    let tr = $('#rows tr[data-id="' + id + '"]');
    if (!tr) {
      /* 월별 탭에 가려졌으면 전체 달로 되돌려 다시 찾는다 */
      state.month = 'all';
      render();
      tr = $('#rows tr[data-id="' + id + '"]');
    }
    if (!tr) { toast('표에서 행을 찾지 못했습니다', true); return; }
    tr.scrollIntoView({ block: 'center' });
    tr.classList.add('is-flash');
    setTimeout(function () { tr.classList.remove('is-flash'); }, 1800);
    focusCell(tr, 'leader');
  }

  function bindCalendar() {
    const bSheet = $('#viewSheet'), bCal = $('#viewCal');
    if (bSheet) bSheet.addEventListener('click', function () { setAdminView('sheet'); render(); });
    if (bCal) bCal.addEventListener('click', function () { setAdminView('cal'); });

    const prev = $('#calPrev'), next = $('#calNext'), todayBtn = $('#calToday');
    if (prev) prev.addEventListener('click', function () { calShift(-1); });
    if (next) next.addEventListener('click', function () { calShift(1); });
    if (todayBtn) todayBtn.addEventListener('click', calGoToday);

    const grid = $('#calGrid');
    if (grid) {
      grid.addEventListener('click', function (e) {
        const hit = e.target.closest('[data-date]');
        if (!hit) return;
        openCalDay(hit.getAttribute('data-date'));
      });
      grid.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const cell = e.target.closest('.calcell[data-date]');
        if (!cell) return;
        e.preventDefault();
        openCalDay(cell.getAttribute('data-date'));
      });
    }

    const modal = $('#calModal');
    if (modal) {
      modal.addEventListener('click', function (e) {
        if (e.target.closest('[data-cal-close]')) { closeCalModal(); return; }
        const go = e.target.closest('[data-goto]');
        if (go) { showRowInSheet(go.getAttribute('data-goto')); }
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeCalModal();
    });
  }

  /* =============================================================
     상담 일지 (세 번째 탭) — public.consultations
     -------------------------------------------------------------
     ▶ 셀 클릭 → 바로 입력 → Enter/Tab/포커스 아웃 시 자동 저장
     ▶ Ctrl+V 로 엑셀 여러 칸·여러 줄 붙여넣기 (엑셀 시리얼 날짜 40399 → 2010-08-09)
     ▶ 행 메뉴 → 예약 표로 넘기기 · 행 삭제
     ▶ 표가 DB에 없으면(consultations.sql 미적용) 안내만 띄우고 나머지 탭은 그대로
     ============================================================= */
  const C_STATUSES = ['진행중', '완료', '보류(X)'];
  const C_COLS = ['status', 'inquired_at', 'name', 'contact', 'region', 'content', 'depart_date', 'memo', 'pax'];
  const C_MISSING = '상담 일지 표(public.consultations)가 DB에 아직 없습니다. supabase/consultations.sql 을 Supabase SQL Editor에서 한 번 실행해 주세요.';

  /* 엑셀 시리얼 날짜 40399 → 2010-08-09 (엑셀 기준일 1899-12-30) */
  function parseExcelSerial(raw) {
    const s = String(raw == null ? '' : raw).replace(/^'/, '').trim();
    if (!/^\d{5}(\.\d+)?$/.test(s)) return undefined;
    const n = Math.floor(Number(s));
    const dt = new Date(Date.UTC(1899, 11, 30) + n * 86400000);
    const y = dt.getUTCFullYear();
    if (!(y >= 1900 && y <= 2100)) return undefined;
    return y + '-' + pad(dt.getUTCMonth() + 1) + '-' + pad(dt.getUTCDate());
  }
  /* 날짜 해석 — 엑셀 시리얼 · 261225 · 2026-12-25 · 26.12.25 · 12/25 모두 */
  function parseDateFlexible(raw) {
    const serial = parseExcelSerial(raw);
    if (serial) return serial;
    return parseDateInput(raw);
  }

  /* 손으로 적은 상태 → 정해진 세 값 (못 알아보면 null) */
  function cNormStatus(v) {
    const t = String(v == null ? '' : v).trim();
    if (!t) return '진행중';
    if (C_STATUSES.indexOf(t) >= 0) return t;
    if (/보류|^x$|^X$/.test(t)) return '보류(X)';
    if (/완/.test(t)) return '완료';
    if (/진행|상담|^중$/.test(t)) return '진행중';
    return null;
  }

  function cStatusCls(st) {
    if (st === '완료') return 'c-row--done';
    if (st === '보류(X)') return 'c-row--hold';
    return 'c-row--open';
  }

  function normalizeConsult(r) {
    return {
      id: r.id,
      status: C_STATUSES.indexOf(r.status) >= 0 ? r.status : '진행중',
      inquired_at: r.inquired_at || null,
      name: r.name || '',
      contact: r.contact || '',
      region: r.region || '',
      content: r.content || '',
      depart_date: r.depart_date || null,
      memo: r.memo || '',
      pax: r.pax == null ? null : Number(r.pax),
      booking_id: r.booking_id || null,
      created_at: r.created_at || ''
    };
  }

  /* 최신순 — 엑셀 맨 아래(가장 나중에 적은 상담)가 1페이지 맨 위.
     등록 순서(created_at)를 1순위로 본다. 문의날짜는 적혀 있는 건이 적어서
     (6천 건 중 6백여 건) 그것만으로 정렬하면 최신순이 깨진다. */
  function sortConsult() {
    state.crows.sort(function (a, b) {
      const ac = String(a.created_at || ''), bc = String(b.created_at || '');
      if (ac !== bc) return ac < bc ? 1 : -1;
      const ad = a.inquired_at || '', bd = b.inquired_at || '';
      if (ad !== bd) return ad < bd ? 1 : -1;
      return 0;
    });
  }

  function cFind(id) {
    for (let i = 0; i < state.crows.length; i++) if (state.crows[i].id === id) return state.crows[i];
    return null;
  }

  /* 검색 — 이름·연락처·지역·내용·메모를 한 번에 훑고,
     숫자만 친 검색어(01063310830 · 63310830 · 0830)는 하이픈을 빼고 연락처·이름과 비교한다. */
  function cHay(r) {
    if (r._v !== state.cHayVer) {
      r._hay = [r.name, r.contact, r.region, r.content, r.memo, r.status].join(' ').toLowerCase();
      r._num = digits(r.contact) + ' ' + digits(r.name);
      r._v = state.cHayVer;
    }
    return r._hay;
  }
  function cSearchHit(r) {
    const q = state.cq.trim().toLowerCase();
    if (!q) return true;
    if (cHay(r).indexOf(q) >= 0) return true;
    const qd = q.replace(/[^0-9]/g, '');
    if (qd.length >= 3) return r._num.indexOf(qd) >= 0;
    return false;
  }
  function cFiltered() {
    return state.crows.filter(function (r) {
      if (state.cstat !== 'all' && r.status !== state.cstat) return false;
      return cSearchHit(r);
    });
  }

  async function loadConsultations() {
    const tbody = $('#cRows');
    if (tbody) tbody.innerHTML = '<tr><td colspan="11" style="text-align:center;color:#6f7a74;padding:34px">상담 일지를 불러오는 중…</td></tr>';
    /* Supabase(PostgREST)는 한 번에 1,000건까지만 준다 → 1,000건씩 나누어 모두 받는다.
       6천 건이면 7번 요청(약 1MB)이고, 받은 뒤 검색·페이지 이동은 메모리에서 한다. */
    const CHUNK = 1000;
    let all = [], from = 0, guard = 0, res;
    try {
      while (guard < 60) {
        guard += 1;
        res = await state.sb.from('consultations').select('*')
          .order('created_at', { ascending: false }).order('id', { ascending: true })
          .range(from, from + CHUNK - 1);
        if (res.error) break;
        const part = res.data || [];
        all = all.concat(part);
        if (part.length < CHUNK) break;
        from += CHUNK;
      }
    } catch (e) { res = { error: e }; }
    if (res && res.error) {
      state.cLoaded = false;
      state.cError = String((res.error && res.error.message) || res.error || '');
      renderConsultError();
      return;
    }
    state.cLoaded = true;
    state.cError = '';
    state.crows = all.map(normalizeConsult);
    state.cpage = 1;
    sortConsult();
    renderConsult();
    markSaved();
  }

  function renderConsultError() {
    const msg = state.cError || '';
    const missing = !msg || /does not exist|42P01|Could not find the table|schema cache|relation/i.test(msg);
    const text = missing ? C_MISSING : ('상담 일지를 불러오지 못했습니다 · ' + esc(msg));
    const tbody = $('#cRows');
    if (tbody) {
    tbody.innerHTML = '<tr><td colspan="11">' +
      '<div class="xempty"><h3>상담 일지를 열 수 없습니다</h3><p>' + text + '</p></div></td></tr>';
    }
    const tf = $('#cFoot'); if (tf) tf.innerHTML = '';
    const stat = $('#cStat');
    if (stat) stat.innerHTML = '<span class="xcstat__warn">상담 일지 표를 사용할 수 없습니다</span><span class="xcstat__spacer"></span><span>표 보기·달력 보기는 그대로 사용할 수 있습니다</span>';
    renderConsultTabs(0);
  }

  /* 상담 일지 한 페이지에 보이는 건수 */
  const C_PAGE = 100;

  function cPageCount(total) { return Math.max(1, Math.ceil(total / C_PAGE)); }

  function renderConsult() {
    if (state.cError) { renderConsultError(); return; }
    renderConsultTabs();
    const rows = cFiltered();
    const tbody = $('#cRows');
    if (!tbody) return;
    const pages = cPageCount(rows.length);
    if (state.cpage > pages) state.cpage = pages;
    if (state.cpage < 1) state.cpage = 1;
    const start = (state.cpage - 1) * C_PAGE;
    const view = rows.slice(start, start + C_PAGE);
    if (!rows.length) {
      const hasAny = state.crows.length > 0;
      tbody.innerHTML = '<tr><td colspan="11" style="text-align:center;padding:30px;color:#6f7a74">' +
        (hasAny ? '조건에 맞는 상담이 없습니다. 필터나 검색어를 바꿔 보세요.' : '아직 상담 기록이 없습니다. <b>+ 상담 추가</b>로 첫 상담을 적어 보세요.') +
        '</td></tr>';
      renderConsultFoot([], 0, 0);
      renderConsultStat([], 0, 0);
      renderConsultPager(0);
      return;
    }
    let html = '', n = start;
    view.forEach(function (r) { n += 1; html += cRowHtml(r, n); });
    tbody.innerHTML = html;
    cAutoSizeAll();
    renderConsultFoot(view, rows.length, start);
    renderConsultStat(view, rows.length, start);
    renderConsultPager(rows.length);
  }

  /* 페이지 이동 버튼 — « 처음 · ‹ 이전 · 번호 · 다음 › · 끝 » */
  function renderConsultPager(total) {
    const el = $('#cPager');
    if (!el) return;
    if (!total) { el.hidden = true; el.innerHTML = ''; return; }
    const pages = cPageCount(total);
    const p = state.cpage;
    const mk = function (to, label, o) {
      o = o || {};
      return '<button class="cpager__btn' + (o.on ? ' is-on' : '') + '" type="button" data-cpage="' + to + '"' +
        (o.dis ? ' disabled' : '') + (o.title ? ' title="' + esc(o.title) + '"' : '') + '>' + label + '</button>';
    };
    let nums = '';
    const win = 2;
    let lo = Math.max(1, p - win), hi = Math.min(pages, p + win);
    if (lo > 1) {
      nums += mk(1, '1', { on: p === 1 });
      if (lo > 2) nums += '<span class="cpager__gap">…</span>';
    }
    for (let i = lo; i <= hi; i += 1) nums += mk(i, String(i), { on: i === p });
    if (hi < pages) {
      if (hi < pages - 1) nums += '<span class="cpager__gap">…</span>';
      nums += mk(pages, String(pages), { on: p === pages });
    }
    el.hidden = false;
    el.innerHTML =
      '<span class="cpager__info">전체 <b>' + total.toLocaleString('ko-KR') + '</b>건 · <b>' + p + '</b> / ' + pages + ' 페이지</span>' +
      '<span class="cpager__spacer"></span>' +
      mk(1, '« 처음', { dis: p <= 1, title: '첫 페이지' }) +
      mk(p - 1, '‹ 이전', { dis: p <= 1, title: '이전 페이지' }) +
      '<span class="cpager__nums">' + nums + '</span>' +
      mk(p + 1, '다음 ›', { dis: p >= pages, title: '다음 페이지' }) +
      mk(pages, '끝 »', { dis: p >= pages, title: '마지막 페이지' }) +
      '<span class="cpager__jump">페이지 <input id="cPageJump" type="text" inputmode="numeric" maxlength="4" aria-label="페이지 번호" value=""> 이동</span>';
  }

  function cGoPage(p) {
    const pages = cPageCount(cFiltered().length);
    const n = Math.min(pages, Math.max(1, Number(p) || 1));
    if (n === state.cpage) return;
    state.cpage = n;
    renderConsult();
    const sc = $('#consultScroll');
    if (sc) sc.scrollTop = 0;
  }

  function cInput(col, value, opts) {
    const o = opts || {};
    return '<td class="' + (o.td || '') + '" data-ci="' + o.ci + '">' +
      '<input class="cellin" data-c="' + col + '" type="text" autocomplete="off" spellcheck="false"' +
      (o.inputmode ? ' inputmode="' + o.inputmode + '"' : '') +
      (o.maxlength ? ' maxlength="' + o.maxlength + '"' : '') +
      ' value="' + esc(value) + '" aria-label="' + esc(o.label || col) + '"' +
      (o.title ? ' title="' + esc(o.title) + '"' : '') + '>' +
      '</td>';
  }

  function cRowHtml(r, n) {
    const st = r.status;
    return '<tr class="' + cStatusCls(st) + (r.booking_id ? ' c-row--linked' : '') + '" data-cid="' + esc(r.id) + '" data-st="' + esc(st) + '">' +
      '<th class="xgutter"><span class="rownum">' + n + '</span></th>' +
      '<td class="cstatus" data-ci="0"><input class="cellin csel" data-c="status" data-st="' + esc(st) + '" type="text" autocomplete="off" spellcheck="false" value="' + esc(st) + '" aria-label="상태"></td>' +
      cInput('inquired_at', fmtCellDate(r.inquired_at), { ci: 1, td: 'xdate', inputmode: 'numeric', maxlength: 10, label: '문의날짜', title: fmtLongDate(r.inquired_at) }) +
      cInput('name', r.name, { ci: 2, td: 'cname', maxlength: 60, label: '이름' }) +
      cInput('contact', r.contact, { ci: 3, maxlength: 60, label: '연락처' }) +
      cInput('region', r.region, { ci: 4, td: 'xregion', maxlength: 120, label: '나라/지역' }) +
      '<td class="cctext" data-ci="5"><textarea class="cellin" data-c="content" rows="1" spellcheck="false" aria-label="내용">' + esc(r.content) + '</textarea></td>' +
      cInput('depart_date', fmtCellDate(r.depart_date), { ci: 6, td: 'xdate', inputmode: 'numeric', maxlength: 10, label: '희망출발일', title: fmtLongDate(r.depart_date) }) +
      cInput('memo', r.memo, { ci: 7, maxlength: 500, label: '메모·체류기간' }) +
      cInput('pax', r.pax ? String(r.pax) : '', { ci: 8, td: 'xnum ctr', inputmode: 'numeric', maxlength: 3, label: '인원' }) +
      '<td class="xact"><button class="xact__btn" type="button" tabindex="-1" data-cmenu="' + esc(r.id) + '" aria-label="상담 행 메뉴">⋯</button></td>' +
      '</tr>';
  }

  function renderConsultTabs(total) {
    const box = $('#cTabs');
    if (!box) return;
    const list = state.crows;
    const n = total == null ? list.length : total;
    const tabs = [{ key: 'all', label: '전체', n: n }].concat(C_STATUSES.map(function (s) {
      return { key: s, label: s, n: list.filter(function (r) { return r.status === s; }).length };
    }));
    let html = '';
    tabs.forEach(function (t) {
      html += '<button class="xtab' + (state.cstat === t.key ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' +
        (state.cstat === t.key) + '" data-ctab="' + esc(t.key) + '">' + esc(t.label) + ' <b>' + t.n + '</b></button>';
    });
    box.innerHTML = html;
  }

  function renderConsultFoot(rows, total, start) {
    const tf = $('#cFoot');
    if (!tf) return;
    if (!rows || !rows.length) { tf.innerHTML = ''; return; }
    let pax = 0;
    rows.forEach(function (r) { pax += Number(r.pax) || 0; });
    const label = total > rows.length
      ? '이 페이지 ' + rows.length + '건 · 전체 ' + total.toLocaleString('ko-KR') + '건'
      : rows.length + '건';
    tf.innerHTML = '<tr class="xfoot">' +
      '<th class="xgutter" title="지금 표시된 상담 건수">합계</th>' +
      '<td class="xfoot__rows" colspan="8">' + label + '</td>' +
      '<td class="xnum" style="text-align:right">' + pax + '</td>' +
      '<td class="xact"></td></tr>';
  }

  function renderConsultStat(rows, total, start) {
    const el = $('#cStat');
    if (!el) return;
    const all = state.crows;
    const act = all.filter(function (r) { return r.status === '진행중'; }).length;
    const done = all.filter(function (r) { return r.status === '완료'; }).length;
    const hold = all.filter(function (r) { return r.status === '보류(X)'; }).length;
    const linked = all.filter(function (r) { return !!r.booking_id; }).length;
    let pax = 0; (rows || []).forEach(function (r) { pax += Number(r.pax) || 0; });
    el.innerHTML = '상담 <b>' + all.length.toLocaleString('ko-KR') + '</b>건 · 진행중 <b>' + act + '</b> · 완료 <b>' + done + '</b> · 보류 <b>' + hold + '</b>' +
      (linked ? ' · 예약 전환 <b>' + linked + '</b>' : '') +
      '<span class="xcstat__spacer"></span>' +
      '이 페이지 <b>' + (rows || []).length + '</b>건 · 인원 <b>' + pax + '</b>명' +
      '<span class="xcstat__spacer"></span>' +
      '<span class="xcstat__hint"><kbd>Tab</kbd> 옆 칸 · <kbd>Enter</kbd> 아래 칸 · <kbd>Shift</kbd>+<kbd>Enter</kbd> 내용 줄바꿈 · <kbd>Esc</kbd> 입력 취소</span>';
  }

  /* 내용 칸 높이를 글자 수에 맞춘다 */
  function cAutoSize(ta) {
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = Math.min(190, Math.max(32, ta.scrollHeight)) + 'px';
  }
  function cAutoSizeAll() {
    $$('#cRows td.cctext textarea').forEach(cAutoSize);
  }

  /* ---------------- 상담 셀 저장 ---------------- */
  const cQueues = new Map();
  function cQueuePatch(id, patch) {
    const item = cQueues.get(id) || { data: {}, busy: false };
    Object.assign(item.data, patch);
    cQueues.set(id, item);
    if (!item.busy) cRunQueue(id);
  }
  async function cRunQueue(id) {
    const item = cQueues.get(id);
    if (!item || item.busy) return;
    item.busy = true;
    markSaving();
    while (Object.keys(item.data).length) {
      const data = item.data;
      item.data = {};
      let res = await state.sb.from('consultations').update(data).eq('id', id);
      if (res.error && /JWT|token|401/i.test(String(res.error.message || '') + ' ' + String(res.error.code || ''))) {
        try { await state.sb.auth.refreshSession(); } catch (e) {}
        res = await state.sb.from('consultations').update(data).eq('id', id);
      }
      if (res.error) {
        toast('상담을 저장하지 못했습니다: ' + res.error.message, true);
        markError();
        Object.assign(item.data, data, item.data);
        break;
      }
      renderConsultTabs();
    }
    item.busy = false;
    if (!Object.keys(item.data).length) markSaved();
  }

  function cFieldValue(row, col) {
    if (col === 'inquired_at' || col === 'depart_date') return row[col] || '';
    if (col === 'pax') return row.pax ? String(row.pax) : '';
    return row[col] == null ? '' : String(row[col]);
  }

  function cCommit(el) {
    const td = el.closest('td');
    const tr = el.closest('tr');
    if (!td || !tr || !tr.dataset.cid) return;
    const row = cFind(tr.dataset.cid);
    if (!row) return;
    const col = el.dataset.c;
    const prev = el.dataset.prev != null ? el.dataset.prev : cFieldValue(row, col);
    const patch = {};
    let next = '';

    if (col === 'inquired_at' || col === 'depart_date') {
      const iso = parseDateFlexible(el.value);
      if (iso === undefined) {
        toast('날짜를 알아보지 못했습니다 · 예) 261208 / 2026-12-08 / 40399', true);
        el.value = fmtCellDate(row[col]);
        return;
      }
      next = iso || '';
      el.value = fmtCellDate(iso);
      if (next !== prev) { patch[col] = iso || null; row[col] = iso || null; }
    } else if (col === 'pax') {
      const d = digits(el.value);
      let v = d ? Number(d) : null;
      if (v != null && v > 500) { v = 500; toast('인원은 500명까지 넣을 수 있습니다', true); }
      next = v == null ? '' : String(v);
      el.value = next;
      if (next !== prev) { patch.pax = v; row.pax = v; }
    } else if (col === 'status') {
      const v = cNormStatus(el.value);
      if (!v) {
        toast('상태는 진행중 · 완료 · 보류(X) 중에서 골라 주세요', true);
        el.value = row.status;
        return;
      }
      next = v;
      el.value = v;
      if (next !== prev) { patch.status = v; row.status = v; }
      el.dataset.st = v;
      tr.setAttribute('data-st', v);
      tr.className = cStatusCls(v) + (row.booking_id ? ' c-row--linked' : '');
    } else {
      const v = String(el.value || '').trim();
      next = v;
      if (col === 'content') {
        el.value = v;
        if (next !== prev) { patch.content = v; row.content = v; }
        cAutoSize(el);
      } else {
        el.value = v;
        if (next !== prev) { patch[col] = v; row[col] = v; }
      }
    }
    el.dataset.prev = next;

    if (!Object.keys(patch).length) return;
    state.cHayVer += 1;
    cQueuePatch(row.id, patch);
    if (col === 'status' && state.cstat !== 'all' && state.cstat !== row.status) renderConsult();
  }

  /* ---------------- 상담 셀 이동 ---------------- */
  function cTrs() { return $$('#cRows tr[data-cid]'); }
  function cFocus(tr, col, atEnd) {
    if (!tr) return;
    const el = tr.querySelector('[data-c="' + col + '"]');
    if (!el) return;
    el.focus();
    if (el.tagName === 'TEXTAREA') { const l = el.value.length; try { el.setSelectionRange(l, l); } catch (e) {} }
    else if (atEnd) { const l = el.value.length; try { el.setSelectionRange(l, l); } catch (e) {} }
    else { try { el.select(); } catch (e) {} }
  }
  function cMove(el, dir) {
    const tr = el.closest('tr');
    const col = el.dataset.c;
    const list = cTrs();
    const i = list.indexOf(tr);
    const next = list[i + dir];
    if (!next) return false;
    cFocus(next, col);
    return true;
  }
  function cNextCell(el) {
    const td = el.closest('td');
    const tr = el.closest('tr');
    if (!td || !tr) return;
    let d = td.nextElementSibling;
    while (d) {
      const f = d.querySelector ? d.querySelector('.cellin') : null;
      if (f) { f.focus(); try { f.select(); } catch (e) {} return; }
      d = d.nextElementSibling;
    }
    const list = cTrs();
    const i = list.indexOf(tr);
    if (i >= 0 && list[i + 1]) cFocus(list[i + 1], 'status');
  }

  /* ←→ 로 옮겨갈 옆 칸의 입력칸(내용 textarea 포함) */
  function cNeighbor(el, dir) {
    const td = el.closest('td');
    if (!td) return null;
    let d = dir < 0 ? td.previousElementSibling : td.nextElementSibling;
    while (d) {
      const f = d.querySelector ? d.querySelector('.cellin') : null;
      if (f) return f;
      d = dir < 0 ? d.previousElementSibling : d.nextElementSibling;
    }
    return null;
  }

  /* ---------------- 상담 추가·삭제·예약 전환 ---------------- */
  async function addConsult() {
    if (state.cAdding) return;
    state.cAdding = true;
    const btn = $('#cNewBtn');
    busy(btn, true, '추가 중…');
    try {
      const res = await state.sb.from('consultations').insert({
        status: '진행중', inquired_at: todayKST()
      }).select().single();
      if (res.error) {
        const missing = /does not exist|42P01|Could not find the table|schema cache/i.test(String(res.error.message || ''));
        toast(missing ? C_MISSING : ('상담을 추가하지 못했습니다: ' + res.error.message), true);
        return;
      }
      const row = normalizeConsult(res.data);
      state.crows.push(row);
      state.cHayVer += 1;
      state.cstat = 'all';
      state.cpage = 1;
      if (state.cq) {
        state.cq = '';
        const qi = $('#cSearchInput');
        if (qi) qi.value = '';
      }
      sortConsult();
      renderConsult();
      const tr = $('#cRows tr[data-cid="' + row.id + '"]');
      if (tr) { tr.scrollIntoView({ block: 'nearest' }); cFocus(tr, 'name'); }
      markSaved();
      toast('상담을 추가했습니다 · 이름부터 적어 주세요');
    } finally {
      state.cAdding = false;
      busy(btn, false);
    }
  }

  async function deleteConsult(row) {
    const label = (row.name || '이름 없음') + (row.inquired_at ? ' · ' + fmtLongDate(row.inquired_at) : '');
    if (!window.confirm('이 상담 행을 삭제할까요?\n\n' + label + '\n\n삭제하면 되돌릴 수 없습니다.')) return;
    const res = await state.sb.from('consultations').delete().eq('id', row.id);
    if (res.error) { toast('삭제하지 못했습니다: ' + res.error.message, true); return; }
    state.crows = state.crows.filter(function (r) { return r.id !== row.id; });
    state.cHayVer += 1;
    renderConsult();
    toast('상담 행을 삭제했습니다');
  }

  async function consultToBooking(row) {
    const label = (row.name || '이름 없음') + (row.depart_date ? ' · 희망출발 ' + fmtLongDate(row.depart_date) : '');
    const ask = row.booking_id
      ? '이미 예약 표로 넘긴 상담입니다.\n\n' + label + '\n\n한 번 더 예약 행을 만들까요?'
      : '이 상담을 예약 표에 새 행으로 넘길까요?\n\n' + label + '\n\n예약일은 ' + (row.inquired_at ? fmtLongDate(row.inquired_at) : '오늘') + ', 상태는 상담·가예약으로 들어갑니다.';
    if (!window.confirm(ask)) return;
    const memoParts = [];
    if (row.content) memoParts.push(row.content);
    if (row.memo) memoParts.push(row.memo);
    const memo = ('[상담] ' + memoParts.join('\n')).slice(0, 4000);
    const payload = {
      customer_name: row.name || '미입력',
      leader_name: row.name || '',
      status: '상담·가예약',
      reserved_at: row.inquired_at || todayKST(),
      depart_date: row.depart_date || null,
      region: row.region || '',
      pax: row.pax && row.pax > 0 ? row.pax : null,
      memo: memo
    };
    const res = await state.sb.from('bookings').insert(payload).select().single();
    if (res.error) { toast('예약으로 넘기지 못했습니다: ' + res.error.message, true); return; }
    const up = await state.sb.from('consultations').update({ booking_id: res.data.id }).eq('id', row.id);
    row.booking_id = res.data.id;
    if (up.error) toast('예약 행은 만들었지만 상담에 연결하지 못했습니다: ' + up.error.message, true);
    renderConsult();
    await loadBookings();
    toast('예약 표에 새 행으로 넘겼습니다 · 표 보기에서 출발일·요금을 채워 주세요');
  }

  /* ---------------- 상담 행 메뉴 ---------------- */
  function closeCMenu() {
    const m = $('#cMenu');
    if (!m) return;
    m.hidden = true;
    m.innerHTML = '';
    state.cMenuId = null;
  }
  function openCMenu(id, anchor) {
    const row = cFind(id);
    if (!row) return;
    state.cMenuId = id;
    const m = $('#cMenu');
    let html = '<div class="xmenu__title">상태 바꾸기</div>';
    C_STATUSES.forEach(function (s) {
      html += '<button type="button" data-cset="' + esc(s) + '" class="' + (row.status === s ? 'is-on' : '') + '">' + esc(s) + '</button>';
    });
    html += '<div class="xmenu__sep"></div><button type="button" data-ctobooking="1">↪ 예약 표로 넘기기</button>';
    html += '<div class="xmenu__sep"></div><button type="button" class="is-danger" data-cdel="1">이 행 삭제</button>';
    m.innerHTML = html;
    m.hidden = false;
    const r = anchor.getBoundingClientRect();
    const w = m.offsetWidth, h = m.offsetHeight;
    let left = Math.min(r.right - w, window.innerWidth - w - 8);
    if (left < 8) left = 8;
    let top = r.bottom + 4;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 4);
    m.style.left = left + 'px';
    m.style.top = top + 'px';
  }

  /* ---------------- 상담 붙여넣기 (Ctrl+V) ---------------- */
  function cPasteValue(col, raw) {
    const text = String(raw == null ? '' : raw).trim();
    if (col === 'inquired_at' || col === 'depart_date') {
      const iso = parseDateFlexible(text);
      if (iso === undefined) return null;
      const p = {}; p[col] = iso || null; return p;
    }
    if (col === 'pax') {
      const d = digits(text);
      const v = d ? Math.min(500, Number(d)) : null;
      return { pax: v };
    }
    if (col === 'status') {
      if (/보류|X$/i.test(text)) return { status: '보류(X)' };
      if (/완료|^완$|done/i.test(text)) return { status: '완료' };
      if (/진행|상담|^중$/.test(text)) return { status: '진행중' };
      return null;
    }
    const p = {}; p[col] = text; return p;
  }

  async function cPasteBlock(el, text) {
    const tr0 = el.closest('tr');
    const td0 = el.closest('td');
    const list = cTrs();
    const startRow = list.indexOf(tr0);
    let startCol = td0 && td0.dataset.ci != null ? Number(td0.dataset.ci) : -1;
    if (startRow < 0 || startCol < 0) return;

    const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    if (!lines.length) return;
    const matrix = lines.map(function (l) { return l.split('\t'); });

    const stats = { cells: 0, rows: 0, bad: 0 };
    function build(cells, into) {
      cells.forEach(function (raw, ci) {
        const idx = startCol + ci;
        if (idx >= C_COLS.length) return;
        const val = String(raw == null ? '' : raw).trim();
        if (!val) return;
        const p = cPasteValue(C_COLS[idx], val);
        if (!p) { stats.bad += 1; return; }
        Object.assign(into, p);
        stats.cells += 1;
      });
    }

    const targets = list.slice(startRow).map(function (tr) { return cFind(tr.dataset.cid); }).filter(Boolean);
    markSaving();
    let failed = 0;

    const exist = Math.min(matrix.length, targets.length);
    for (let i = 0; i < exist; i++) {
      const row = targets[i];
      const patch = {};
      build(matrix[i], patch);
      if (!Object.keys(patch).length) continue;
      const res = await state.sb.from('consultations').update(patch).eq('id', row.id);
      if (res.error) { failed += 1; continue; }
      applyConsultPatch(row, patch);
      stats.rows += 1;
    }

    const rest = matrix.slice(exist);
    if (rest.length) {
      const payloads = rest.map(function (cells) {
        const p = { status: '진행중', inquired_at: todayKST() };
        build(cells, p);
        return p;
      });
      const res = await state.sb.from('consultations').insert(payloads).select();
      if (res.error) {
        failed += payloads.length;
        toast('붙여넣은 줄을 저장하지 못했습니다: ' + res.error.message, true);
      } else {
        (res.data || []).forEach(function (r) { state.crows.push(normalizeConsult(r)); });
        stats.rows += (res.data || []).length;
      }
    }

    sortConsult();
    renderConsult();

    if (stats.rows) {
      markSaved();
      let msg = stats.rows + '줄 · ' + stats.cells + '칸을 붙여넣었습니다';
      if (stats.bad) msg += ' · 형식을 알아보지 못한 ' + stats.bad + '칸은 그대로 둠';
      toast(msg, false);
    } else if (!failed) {
      markSaved();
      toast('붙여넣을 값이 없습니다', true);
    }
    if (failed) { markError(); toast(failed + '줄은 저장하지 못했습니다', true); }
  }

  function applyConsultPatch(row, patch) {
    Object.keys(patch).forEach(function (k) {
      if (k in row) row[k] = patch[k];
    });
    state.cHayVer += 1;
  }

  function bindConsult() {
    const tbody = $('#cRows');
    if (!tbody) return;

    tbody.addEventListener('focusin', function (e) {
      const el = e.target;
      if (!el.classList || !el.classList.contains('cellin')) return;
      const tr0 = el.closest('tr');
      const row0 = tr0 && tr0.dataset.cid ? cFind(tr0.dataset.cid) : null;
      el.dataset.prev = row0 ? cFieldValue(row0, el.dataset.c) : el.value;
      if (el.tagName !== 'TEXTAREA') { try { el.select(); } catch (err) {} }
    });

    tbody.addEventListener('input', function (e) {
      const el = e.target;
      if (!el.classList || !el.classList.contains('cellin')) return;
      const col = el.dataset.c;
      if (col === 'pax') {
        const d = digits(el.value);
        if (el.value !== d) el.value = d;
      }
      if (el.tagName === 'TEXTAREA') cAutoSize(el);
    });

    tbody.addEventListener('focusout', function (e) {
      const el = e.target;
      if (!el.classList || !el.classList.contains('cellin')) return;
      cCommit(el);
    });

    tbody.addEventListener('paste', function (e) {
      const el = e.target;
      /* 입력칸·상태 드롭다운 어느 쪽에 붙여도 표의 그 칸부터 채운다 */
      if (!el.classList || !el.classList.contains('cellin')) return;
      const cb = e.clipboardData || window.clipboardData;
      const text = cb ? cb.getData('text/plain') : '';
      if (!text) return;
      const probe = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
      if (probe.indexOf('\t') < 0 && probe.indexOf('\n') < 0) return;
      e.preventDefault();
      cPasteBlock(el, text);
    });

    tbody.addEventListener('keydown', function (e) {
      const el = e.target;
      if (!el.classList || !el.classList.contains('cellin')) return;
      const key = e.key;
      const isArea = el.tagName === 'TEXTAREA';

      if (key === 'Enter') {
        if (isArea && e.shiftKey) { cAutoSize(el); return; }   /* Shift+Enter = 내용 줄바꿈 */
        e.preventDefault();
        cCommit(el);
        cMove(el, e.shiftKey ? -1 : 1);
        return;
      }
      if (key === 'Tab') {
        e.preventDefault();
        cCommit(el);
        if (e.shiftKey) cMove(el, -1); else cNextCell(el);
        return;
      }
      if (key === 'Escape') {
        e.preventDefault();
        const tr = el.closest('tr');
        const row = tr && tr.dataset.cid ? cFind(tr.dataset.cid) : null;
        if (row) {
          const col = el.dataset.c;
          if (col === 'inquired_at' || col === 'depart_date') el.value = fmtCellDate(row[col]);
          else if (col === 'pax') el.value = row.pax ? String(row.pax) : '';
          else el.value = row[col] == null ? '' : String(row[col]);
          el.dataset.prev = cFieldValue(row, col);
          if (isArea) cAutoSize(el);
        }
        el.blur();
        return;
      }
      if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
        const goH = function (el2, dir2) {
          const n = cNeighbor(el2, dir2);
          if (!n) return false;
          n.focus();
          try {
            if (dir2 < 0) { const l = n.value.length; n.setSelectionRange(l, l); }
            else n.setSelectionRange(0, 0);
          } catch (err) {}
          return true;
        };
        if (arrowKeys(el, e, cMove, goH)) return;
      }
    });

    tbody.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-cmenu]');
      if (!btn) return;
      e.stopPropagation();
      openCMenu(btn.getAttribute('data-cmenu'), btn);
    });


    const tabs = $('#cTabs');
    if (tabs) {
      tabs.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-ctab]');
        if (!btn) return;
        state.cstat = btn.getAttribute('data-ctab');
        state.cpage = 1;
        renderConsult();
      });
    }

    const pager = $('#cPager');
    if (pager) {
      pager.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-cpage]');
        if (!btn || btn.disabled) return;
        cGoPage(Number(btn.getAttribute('data-cpage')));
      });
      pager.addEventListener('keydown', function (e) {
        if (!e.target || e.target.id !== 'cPageJump') return;
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const v = digits(e.target.value);
        if (v) { cGoPage(Number(v)); return; }
        e.target.value = '';
      });
    }

    const q = $('#cSearchInput');
    if (q) {
      let timer = null;
      q.addEventListener('input', function () {
        const v = q.value;
        clearTimeout(timer);
        timer = setTimeout(function () { state.cq = v; state.cpage = 1; renderConsult(); }, 120);
      });
      q.addEventListener('search', function () { state.cq = q.value; state.cpage = 1; renderConsult(); });
    }

    const addBtn = $('#cNewBtn');
    if (addBtn) addBtn.addEventListener('click', addConsult);

    const menu = $('#cMenu');
    if (menu) {
      menu.addEventListener('click', function (e) {
        const setBtn = e.target.closest('[data-cset]');
        if (setBtn) {
          const row = cFind(state.cMenuId);
          const st = setBtn.getAttribute('data-cset');
          closeCMenu();
          if (!row) return;
          row.status = st;
          cQueuePatch(row.id, { status: st });
          renderConsult();
          return;
        }
        const toBooking = e.target.closest('[data-ctobooking]');
        if (toBooking) {
          const row = cFind(state.cMenuId);
          closeCMenu();
          if (row) consultToBooking(row);
          return;
        }
        const del = e.target.closest('[data-cdel]');
        if (del) {
          const row = cFind(state.cMenuId);
          closeCMenu();
          if (row) deleteConsult(row);
        }
      });
    }

    document.addEventListener('click', function (e) {
      if (!e.target.closest('#cMenu') && !e.target.closest('[data-cmenu]')) closeCMenu();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeCMenu();
    });
    const scroll = $('#consultScroll');
    if (scroll) scroll.addEventListener('scroll', closeCMenu);
    window.addEventListener('resize', closeCMenu);

    const vBtn = $('#viewConsult');
    if (vBtn) vBtn.addEventListener('click', function () { setAdminView('consult'); });
  }

  function ddayBadge(row) {
    const d = ddayOf(row);
    if (d === null) return '<span class="dday dday--none">미정</span>';
    if (d < 0) return '<span class="dday dday--done">+' + Math.abs(d) + '</span>';
    if (d === 0) return '<span class="dday dday--soon">0</span>';
    const cls = d <= 7 ? 'dday--soon' : (d <= 15 ? 'dday--near' : 'dday--far');
    return '<span class="dday ' + cls + '">-' + d + '</span>';
  }

  function ddayText(row) {
    const d = ddayOf(row);
    if (d === null) return '미정';
    if (d < 0) return '+' + Math.abs(d);
    return String(d === 0 ? 0 : -d);
  }

  const COL_META = {
    dday: { letter: 'A' },
    reserved_at: { letter: 'B' },
    depart_date: { letter: 'C' },
    agency: { letter: 'D' },
    leader: { letter: 'E' },
    direct: { letter: 'F' },
    agency_pax: { letter: 'G' },
    air: { letter: 'H' },
    itinerary: { letter: 'I' },
    region: { letter: 'J' },
    land: { letter: 'K' },
    price: { letter: 'L' },
    total_amount: { letter: 'M' },
    extra: { letter: 'N' },
    deposit: { letter: 'O' },
    due_amount: { letter: 'P' },
    profit_direct: { letter: 'Q' },
    profit_agency: { letter: 'R' },
    profit_air: { letter: 'S' },
    profit_total: { letter: 'T' },
    memo: { letter: 'U' }
  };

  /* 시트 열 ↔ Supabase 컬럼 */
  const DB_COL = {
    reserved_at: 'reserved_at',
    depart_date: 'depart_date',
    agency: 'agency',
    leader: 'leader_name',
    pax: 'pax',
    itinerary: 'itinerary',
    region: 'region',
    land: 'land_company',
    price: 'price_per_person',
    extra: 'extra_cost',
    deposit: 'deposit_amount',
    memo: 'memo'
  };

  function inputCell(col, value, opts) {
    const o = opts || {};
    return '<td class="' + (o.td || '') + '">' +
      '<input class="cellin" data-col="' + col + '" type="text" autocomplete="off" spellcheck="false"' +
      (o.inputmode ? ' inputmode="' + o.inputmode + '"' : '') +
      (o.maxlength ? ' maxlength="' + o.maxlength + '"' : '') +
      ' value="' + esc(value) + '"' +
      (o.title ? ' title="' + esc(o.title) + '"' : '') +
      ' aria-label="' + esc(o.label || col) + '">' +
      '</td>';
  }

  function renderSheet(rows) {
    const tbody = $('#rows');
    if (!rows.length) {
      const hasAny = state.rows.length > 0;
      tbody.innerHTML = '<tr><td colspan="22" style="text-align:center;padding:34px;color:#6f7a74">' +
        (hasAny ? '조건에 맞는 예약이 없습니다. 필터나 검색어를 바꿔 보세요.' : '아직 등록된 예약이 없습니다. <b>+ 행 추가</b>로 첫 예약을 넣어 보세요.') +
        '</td></tr>';
      return;
    }

    const dated = rows.filter(function (r) { return !!r.depart_date; });
    const undated = rows.filter(function (r) { return !r.depart_date; });
    let n = 0;
    let html = '';

    /* ---------- 월 경계 표시 ----------
       달이 바뀌는 자리에 빈 줄(여백 행) 1칸을 넣고, 그 줄의 윗선을 굵게
       그어 앞 달의 마지막 예약 행 아래가 또렷하게 끝나게 한다.
       아래에 아무 줄도 이어지지 않는 마지막 달은 그 달 마지막 행 자체에
       굵은 선을 둔다(개별 월 탭도 같은 모양).
       빈 줄에는 data-id 를 주지 않아 건수·tfoot 합계·키보드 이동·Ctrl+V
       붙여넣기·행 메뉴 어디에도 잡히지 않는다. */
    const lastDatedId = dated.length ? dated[dated.length - 1].id : null;
    const tailId = (lastDatedId && !undated.length) ? lastDatedId : null;

    function monthGapHtml(dark) {
      return '<tr class="xmonthgap' + (dark ? ' xmonthgap--dark' : '') + '" aria-hidden="true"><th class="xgutter"></th><td colspan="22"></td></tr>';
    }

    function rowHtml(r) {
      n += 1;
      const total = totalOf(r);
      const due = dueOf(r);
      const tone = rowTone(r.depart_date, r.status);
      const blankCalc = (r.price <= 0 && !r.extra && !r.deposit);
      return '<tr' + (r.id === tailId ? ' class="xmonth-end"' : '') +
        ' data-id="' + esc(r.id) + '" data-st="' + esc(r.status) + '"' +
        (tone ? ' data-tone="' + tone + '"' : '') + '>'+
        '<th class="xgutter"><span class="rownum">' + n + '</span></th>' +
        '<td class="xdday" data-calc="dday">' + ddayBadge(r) + '</td>' +
        inputCell('reserved_at', fmtCellDate(r.reserved_at), { td: 'xdate', inputmode: 'numeric', maxlength: 10, label: '예약일', title: fmtLongDate(r.reserved_at) }) +
        inputCell('depart_date', fmtCellDate(r.depart_date), { td: 'xdate', inputmode: 'numeric', maxlength: 10, label: '출발일', title: fmtLongDate(r.depart_date) }) +
        inputCell('agency', r.agency, { maxlength: 60, label: '여행사' }) +
        inputCell('leader', r.leader, { td: 'xleader', maxlength: 60, label: '대표자' }) +
        inputCell('direct', r.direct ? String(r.direct) : '', { td: 'xpax xpax--direct', inputmode: 'numeric', maxlength: 3, label: '직판 인원' }) +
        inputCell('agency_pax', r.agencyPax ? String(r.agencyPax) : '', { td: 'xpax xpax--agency', inputmode: 'numeric', maxlength: 3, label: '여행사 인원' }) +
        inputCell('air', r.air ? String(r.air) : '', { td: 'xpax xpax--air', inputmode: 'numeric', maxlength: 3, label: '항공 인원' }) +
        inputCell('itinerary', r.itinerary, { maxlength: 40, label: '박수' }) +
        inputCell('region', r.region, { td: 'xregion', maxlength: 40, label: '지역' }) +
        inputCell('land', r.land, { maxlength: 60, label: '랜드' }) +
        inputCell('price', r.price ? won(r.price) : '', { td: 'xnum xc-money', inputmode: 'numeric', maxlength: 12, label: '1인 여행요금' }) +
        '<td class="xcalc xc-money" data-calc="total">' + (blankCalc ? '' : '<strong>' + won(total) + '</strong>') + '</td>' +
        inputCell('extra', r.extra ? won(r.extra) : '', { td: 'xnum xc-money', inputmode: 'numeric', maxlength: 12, label: '추가비용' }) +
        inputCell('deposit', r.deposit ? won(r.deposit) : '', { td: 'xnum xc-money', inputmode: 'numeric', maxlength: 12, label: '예약금' }) +
        '<td class="xcalc xc-money" data-calc="due">' + (blankCalc ? '' : '<strong>' + won(due) + '</strong>') + '</td>' +
        inputCell('profit_direct', r.pDirect ? won(r.pDirect) : '', { td: 'xnum xprofit xprofit--direct', inputmode: 'numeric', maxlength: 12, label: '직판수익' }) +
        inputCell('profit_agency', r.pAgency ? won(r.pAgency) : '', { td: 'xnum xprofit xprofit--agency', inputmode: 'numeric', maxlength: 12, label: '여행사수익' }) +
        inputCell('profit_air', r.pAir ? won(r.pAir) : '', { td: 'xnum xprofit xprofit--air', inputmode: 'numeric', maxlength: 12, label: '항공수익' }) +
        '<td class="xprofit xprofit--total xc-money" data-calc="profit">' + (r.pDirect || r.pAgency || r.pAir ? '<strong>' + won(profitTotal(r)) + '</strong>' : '') + '</td>' +
        inputCell('memo', r.memo, { td: 'xmemo', maxlength: 2000, label: '메모', title: r.memo }) +
        '<td class="xact"><button class="xact__btn" type="button" tabindex="-1" data-menu="' + esc(r.id) + '" aria-label="행 메뉴">⋯</button></td>' +
        '</tr>';
    }

    function toneIsDark(tone) { return tone === 'past' || tone === 'cancel'; }

    dated.forEach(function (r, i) {
      if (i > 0 && monthKeyOf(r) !== monthKeyOf(dated[i - 1])) {
        const p = dated[i - 1];
        html += monthGapHtml(toneIsDark(rowTone(p.depart_date, p.status)));
      }
      html += rowHtml(r);
    });
    /* 마지막 달과 출발일 미정 사이에도 빈 줄 1칸 */
    if (undated.length && dated.length) {
      const p = dated[dated.length - 1];
      html += monthGapHtml(toneIsDark(rowTone(p.depart_date, p.status)));
    }
    if (undated.length) {
      if (dated.length) html += '<tr class="xsplit"><td colspan="22">출발일 미정 · ' + undated.length + '건</td></tr>';
      undated.forEach(function (r) { html += rowHtml(r); });
    }
    if (state.status === 'all' && !state.q.trim()) {
      html += '<tr class="xblank" data-add="1"><td></td><td colspan="21">+ 새 예약 — 이 줄을 누르면 한 줄이 추가됩니다</td></tr>';
    }
    tbody.innerHTML = html;
  }

  /* ---------------- 하단 합계 행 (tfoot) ----------------
     화면에 그려진 값(입력칸·자동 계산칸)을 그대로 읽어 지금 보이는 행의
     합계를 각 열 바로 아래에 맞춘다. 셀을 고치는 중(input)에도 글자를 칠 때마다
     다시 계산되므로 월별 탭·상태 탭·검색을 바꾸면 그 기준으로 바로 바뀐다. */
  function renderFoot() {
    const tf = $('#gridFoot');
    if (!tf) return;
    const trs = $$('#rows tr[data-id]');
    if (!trs.length) { tf.innerHTML = ''; return; }

    let dPax = 0, aPax = 0, vPax = 0, extra = 0, deposit = 0, total = 0, due = 0;
    let pD = 0, pA = 0, pV = 0, pT = 0;
    trs.forEach(function (tr) {
      const inp = function (col) {
        const el = tr.querySelector('input[data-col="' + col + '"]');
        return el ? num(el.value) : 0;
      };
      const calc = function (kind) {
        const td = tr.querySelector('td[data-calc="' + kind + '"]');
        return td ? num(td.textContent) : 0;
      };
      dPax += inp('direct');
      aPax += inp('agency_pax');
      vPax += inp('air');
      extra += inp('extra');
      deposit += inp('deposit');
      total += calc('total');
      due += calc('due');
      pD += inp('profit_direct');
      pA += inp('profit_agency');
      pV += inp('profit_air');
      pT += calc('profit');
    });

    /* 바로 위 마지막 예약 행에 월 경계 굵은 선이 있으면 합계 행의 윗선을 얇게 */
    const endMark = trs[trs.length - 1].classList.contains('xmonth-end');

    tf.innerHTML =
      '<tr class="xfoot' + (endMark ? ' xfoot--monthend' : '') + '">' +
        '<th class="xgutter" title="지금 표시된 ' + trs.length + '건의 합계">합계</th>' +
        '<td class="xfoot__blank"></td>' +
        '<td class="xfoot__blank"></td>' +
        '<td class="xfoot__blank"></td>' +
        '<td class="xfoot__blank"></td>' +
        '<td class="xfoot__rows">' + trs.length + '건</td>' +
        '<td class="xpax xpax--direct">' + dPax + '</td>' +
        '<td class="xpax xpax--agency">' + aPax + '</td>' +
        '<td class="xpax xpax--air">' + vPax + '</td>' +
        '<td class="xfoot__blank"></td>' +
        '<td class="xfoot__blank"></td>' +
        '<td class="xfoot__blank"></td>' +
        '<td class="xnum xc-money"></td>' +
        '<td class="xcalc xc-money">' + won(total) + '</td>' +
        '<td class="xnum xc-money">' + won(extra) + '</td>' +
        '<td class="xnum xc-money">' + won(deposit) + '</td>' +
        '<td class="xcalc xc-money">' + won(due) + '</td>' +
        '<td class="xnum xprofit xprofit--direct">' + won(pD) + '</td>' +
        '<td class="xnum xprofit xprofit--agency">' + won(pA) + '</td>' +
        '<td class="xnum xprofit xprofit--air">' + won(pV) + '</td>' +
        '<td class="xprofit xprofit--total xc-money"><strong>' + won(pT) + '</strong></td>' +
        '<td class="xmemo"></td>' +
        '<td class="xact"></td>' +
        '</tr>';
  }

  /* ---------------- 셀 계산 ---------------- */
  function readVal(tr, col) {
    const el = tr.querySelector('input[data-col="' + col + '"]');
    return el ? el.value : '';
  }

  function recalcRow(tr) {
    const price = num(digits(readVal(tr, 'price')));
    const pax = digits(readVal(tr, 'direct')) ? Number(digits(readVal(tr, 'direct'))) : 0;
    const paxA = digits(readVal(tr, 'agency_pax')) ? Number(digits(readVal(tr, 'agency_pax'))) : 0;
    const paxV = digits(readVal(tr, 'air')) ? Number(digits(readVal(tr, 'air'))) : 0;
    const paxSum = pax + paxA + paxV;
    const extra = num(digits(readVal(tr, 'extra')));
    const dep = num(digits(readVal(tr, 'deposit')));
    const total = price > 0 ? price * (paxSum > 0 ? paxSum : 1) : 0;
    const due = Math.max(0, total + extra - dep);
    const blank = (price <= 0 && extra <= 0 && dep <= 0);

    const tdTotal = tr.querySelector('[data-calc="total"]');
    const tdDue = tr.querySelector('[data-calc="due"]');
    if (tdTotal) tdTotal.innerHTML = blank ? '' : '<strong>' + won(total) + '</strong>';
    if (tdDue) tdDue.innerHTML = blank ? '' : '<strong>' + won(due) + '</strong>';

    /* 총수익 = 직판수익 + 여행사수익 + 항공수익 (자동 계산) */
    const pSum = num(digits(readVal(tr, 'profit_direct'))) + num(digits(readVal(tr, 'profit_agency'))) +
      num(digits(readVal(tr, 'profit_air')));
    const tdProfit = tr.querySelector('[data-calc="profit"]');
    if (tdProfit) tdProfit.innerHTML = pSum ? '<strong>' + won(pSum) + '</strong>' : '';

    const depart = tr.querySelector('input[data-col="depart_date"]');
    const iso = depart ? parseDateInput(depart.value) : null;
    const ddCell = tr.querySelector('[data-calc="dday"]');
    if (ddCell) ddCell.innerHTML = ddayBadge({ depart_date: iso && iso !== undefined ? iso : null });
    // 출발일을 고치면 행 채우기 색도 바로 따라간다 (취소 행은 상태 우선)
    const tone = rowTone(iso && iso !== undefined ? iso : null, tr.getAttribute('data-st') || '');
    if (tone) tr.setAttribute('data-tone', tone);
    else tr.removeAttribute('data-tone');
    renderFoot();   /* 하단 합계 행도 지금 값으로 바로 */
    return { total: total, due: due, paxSum: paxSum };
  }

  /* ---------------- 저장 큐 ---------------- */
  const queues = new Map();

  function markSaving() {
    const el = $('#saveState');
    if (!el) return;
    el.className = 'xsave is-saving';
    $('#saveStateText').textContent = '저장 중…';
  }
  function markSaved() {
    const el = $('#saveState');
    if (!el) return;
    el.className = 'xsave';
    $('#saveStateText').textContent = '저장됨 · ' + nowHM();
  }
  function markError() {
    const el = $('#saveState');
    if (!el) return;
    el.className = 'xsave is-error';
    $('#saveStateText').textContent = '저장 실패';
  }

  function refreshTotals() {
    renderTabs();
    renderMonthTabs();
    const base = monthRows();
    const rows = base.filter(function (r) { return matchesTab(r, state.status); });
    renderSummary(rows);
    renderFoot();
    renderStatusbar(rows);
    if (state.view === 'cal') renderCalendar();
  }

  function queuePatch(id, patch) {
    const item = queues.get(id) || { data: {}, busy: false };
    Object.assign(item.data, patch);
    queues.set(id, item);
    if (!item.busy) runQueue(id);
  }

  async function runQueue(id) {
    const item = queues.get(id);
    if (!item || item.busy) return;
    item.busy = true;
    markSaving();
    while (Object.keys(item.data).length) {
      const data = item.data;
      item.data = {};
      let res = await state.sb.from('bookings').update(data).eq('id', id);
      if (res.error && /JWT|token|401/i.test(String(res.error.message || '') + ' ' + String(res.error.code || ''))) {
        try { await state.sb.auth.refreshSession(); } catch (e) {}
        res = await state.sb.from('bookings').update(data).eq('id', id);
      }
      if (res.error) {
        toast('저장하지 못했습니다: ' + res.error.message, true);
        markError();
        Object.assign(item.data, data, item.data);
        break;
      }
      refreshTotals();
    }
    item.busy = false;
    if (!Object.keys(item.data).length) markSaved();
  }

  /* ---------------- 셀 커밋 ---------------- */
  function findRow(id) {
    for (let i = 0; i < state.rows.length; i++) if (state.rows[i].id === id) return state.rows[i];
    return null;
  }

  function fieldValue(row, col) {
    if (col === 'pax') return row.pax == null ? '' : String(row.pax);
    if (col === 'direct') return row.direct ? String(row.direct) : '';
    if (col === 'agency_pax') return row.agencyPax ? String(row.agencyPax) : '';
    if (col === 'air') return row.air ? String(row.air) : '';
    if (col === 'profit_direct') return row.pDirect ? String(row.pDirect) : '';
    if (col === 'profit_agency') return row.pAgency ? String(row.pAgency) : '';
    if (col === 'profit_air') return row.pAir ? String(row.pAir) : '';
    if (col === 'price' || col === 'extra' || col === 'deposit') return String(row[col] || 0);
    if (col === 'leader') return row.leader || '';
    return row[col] == null ? '' : String(row[col]);
  }

  function commitCell(input) {
    const td = input.closest('td');
    const tr = input.closest('tr');
    if (!td || !tr || !tr.dataset.id) return;
    const row = findRow(tr.dataset.id);
    if (!row) return;
    const col = input.dataset.col;
    const raw = input.value;
    const prev = input.dataset.prev != null ? input.dataset.prev : fieldValue(row, col);
    const patch = {};
    let next = '';

    if (col === 'reserved_at' || col === 'depart_date') {
      const iso = parseDateInput(raw);
      if (iso === undefined) {
        toast('날짜를 알아보지 못했습니다 · 예) 261225 / 2026-12-25', true);
        input.value = fmtCellDate(row[col]);
        recalcRow(tr);
        return;
      }
      next = iso || '';
      row[col] = iso;
      input.value = fmtCellDate(iso);
      if (next !== prev) patch[DB_COL[col]] = iso;
    } else if (col === 'pax') {
      const d = digits(raw);
      let v = d ? Number(d) : null;
      if (v && v > 200) { toast('인원은 200명까지 넣을 수 있습니다', true); v = 200; }
      next = v == null ? '' : String(v);
      row.pax = v;
      input.value = next;
      if (next !== prev) patch.pax = v;
    } else if (col === 'direct' || col === 'agency_pax' || col === 'air') {
      let v = toInt(raw, 200);
      if (v < 0) v = 0;
      next = v ? String(v) : '';
      if (col === 'direct') row.direct = v;
      else if (col === 'agency_pax') row.agencyPax = v;
      else row.air = v;
      input.value = next;
      if (next !== prev) {
        Object.assign(patch, extraPatch(row));
        row.pax = sumPax(row) || null;
        patch.pax = row.pax;
      }
    } else if (col === 'profit_direct' || col === 'profit_agency' || col === 'profit_air') {
      const v = num(digits(raw));
      next = v ? String(v) : '';
      if (col === 'profit_direct') row.pDirect = v;
      else if (col === 'profit_agency') row.pAgency = v;
      else row.pAir = v;
      input.value = v ? won(v) : '';
      if (next !== prev) Object.assign(patch, extraPatch(row));
    } else if (col === 'price' || col === 'extra' || col === 'deposit') {
      const v = num(digits(raw));
      next = String(v);
      row[col] = v;
      input.value = v ? won(v) : '';
      if (next !== prev) patch[DB_COL[col]] = v;
    } else {
      const v = String(raw || '').trim();
      next = v;
      if (col === 'leader') {
        row.leader = v;
        input.value = v;
        if (next !== prev) { patch.leader_name = v; patch.customer_name = v || '미입력'; }
      } else {
        row[col] = v;
        input.value = v;
        if (next !== prev) patch[DB_COL[col] || col] = v;
      }
    }

    input.dataset.prev = next;
    const calc = recalcRow(tr);

    if (col === 'price' || col === 'direct' || col === 'agency_pax' || col === 'air' || col === 'extra' || col === 'deposit') {
      row.legacyTotal = calc.total;
      if (Object.keys(patch).length) patch.total_amount = calc.total;
    }

    if (col === 'depart_date' && Object.keys(patch).length) state.dirtySort = true;

    // 바뀐 게 없으면 저장하지 않음
    if (!Object.keys(patch).length) return;
    queuePatch(row.id, patch);
  }

  /* ---------------- 셀 이동 ---------------- */
  function visibleTrs() {
    return $$('#rows tr[data-id]');
  }

  function focusCell(tr, col, atEnd) {
    if (!tr) return;
    const el = tr.querySelector('input[data-col="' + col + '"]');
    if (!el) return;
    el.focus();
    if (atEnd) {
      const len = el.value.length;
      try { el.setSelectionRange(len, len); } catch (e) {}
    } else {
      try { el.select(); } catch (e) {}
    }
  }

  /* 좌우 이동 — 요약 보기에서 숨긴 금액 열은 건너뛴다 */
  function neighborInput(input, dir) {
    const td = input.closest('td');
    if (!td) return null;
    let el = dir < 0 ? td.previousElementSibling : td.nextElementSibling;
    while (el) {
      const hidden = state.dense && el.classList && el.classList.contains('xc-money');
      if (!hidden) {
        const inp = el.querySelector ? el.querySelector('input.cellin') : null;
        if (inp) return inp;
      }
      el = dir < 0 ? el.previousElementSibling : el.nextElementSibling;
    }
    return null;
  }

  function moveVertical(input, dir) {
    const tr = input.closest('tr');
    const col = input.dataset.col;
    const list = visibleTrs();
    const i = list.indexOf(tr);
    if (i < 0) return false;
    const next = list[i + dir];
    if (!next) return false;
    focusCell(next, col);
    return true;
  }

  /* ---------------- 행 추가·삭제·상태 ---------------- */
  function resortNow() {
    state.dirtySort = false;
    sortRows();
    render();
  }

  async function addRow() {
    if (state.adding) return;
    state.adding = true;
    const btn = $('#newBtn');
    busy(btn, true, '추가 중…');
    try {
      const res = await state.sb.from('bookings').insert({
        customer_name: '미입력',
        status: '상담·가예약',
        reserved_at: todayKST()
      }).select().single();
      if (res.error) { toast('행을 추가하지 못했습니다: ' + res.error.message, true); return; }
      const row = normalizeRow(res.data);
      state.rows.push(row);
      sortRows();
      render();
      const tr = $('#rows tr[data-id="' + row.id + '"]');
      if (tr) {
        tr.scrollIntoView({ block: 'nearest' });
        focusCell(tr, 'leader');
      }
      markSaved();
    } finally {
      state.adding = false;
      busy(btn, false);
    }
  }

  async function deleteRow(row) {
    const label = (row.leader || '대표자 없음') + (row.depart_date ? ' · ' + fmtLongDate(row.depart_date) : '');
    if (!window.confirm('이 예약 행을 삭제할까요?\n\n' + label + '\n\n삭제하면 되돌릴 수 없습니다.')) return;
    const res = await state.sb.from('bookings').delete().eq('id', row.id);
    if (res.error) { toast('삭제하지 못했습니다: ' + res.error.message, true); return; }
    state.rows = state.rows.filter(function (r) { return r.id !== row.id; });
    render();
    toast('행을 삭제했습니다');
  }

  async function setStatus(row, status) {
    const res = await state.sb.from('bookings').update({ status: status }).eq('id', row.id);
    if (res.error) { toast('상태를 바꾸지 못했습니다: ' + res.error.message, true); return; }
    row.status = status;
    render();
    toast('상태를 "' + status + '"(으)로 바꿨습니다');
  }

  /* ---------------- 행 메뉴 ---------------- */
  function closeMenu() {
    const m = $('#rowMenu');
    m.hidden = true;
    m.innerHTML = '';
    state.menuId = null;
  }

  function openMenu(rowId, anchor) {
    const row = findRow(rowId);
    if (!row) return;
    state.menuId = rowId;
    const m = $('#rowMenu');
    let html = '<div class="xmenu__title">상태 바꾸기</div>';
    STATUSES.forEach(function (s) {
      html += '<button type="button" data-set-status="' + esc(s) + '" class="' + (row.status === s ? 'is-on' : '') + '"><span class="xmenu__dot" data-st="' + esc(s) + '"></span>' + esc(s) + '</button>';
    });
    html += '<div class="xmenu__sep"></div><button type="button" data-settle="1">💰 정산서 작성</button>';
    html += '<div class="xmenu__sep"></div><button type="button" class="is-danger" data-del="1">이 행 삭제</button>';
    m.innerHTML = html;
    m.hidden = false;

    const r = anchor.getBoundingClientRect();
    const w = m.offsetWidth, h = m.offsetHeight;
    let left = Math.min(r.right - w, window.innerWidth - w - 8);
    if (left < 8) left = 8;
    let top = r.bottom + 4;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 4);
    m.style.left = left + 'px';
    m.style.top = top + 'px';
  }

  /* ---------------- CSV ---------------- */
  function csvCell(v) {
    const s = String(v == null ? '' : v);
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function downloadCsv() {
    const rows = visibleRows();
    if (!rows.length) { toast('내려받을 예약이 없습니다', true); return; }
    const head = ['DDAY', '예약일', '출발일', '여행사', '대표자', '직판', '여행사', '항공', '박수', '지역', '랜드',
      '1인 여행요금', '전체 여행요금', '추가비용', '예약금', '잔금',
      '직판수익', '여행사수익', '항공수익', '총수익', '메모', '상태'];
    const lines = [head.map(csvCell).join(',')];
    let total = 0, due = 0, pax = 0, dSum = 0, aSum = 0, vSum = 0, pd = 0, pa = 0, pv = 0;
    rows.forEach(function (r) {
      total += totalOf(r); due += dueOf(r); pax += paxTotal(r);
      dSum += (Number(r.direct) || 0); aSum += (Number(r.agencyPax) || 0); vSum += (Number(r.air) || 0);
      pd += (Number(r.pDirect) || 0); pa += (Number(r.pAgency) || 0); pv += (Number(r.pAir) || 0);
      lines.push([
        ddayText(r), r.reserved_at || '', r.depart_date || '', r.agency, r.leader,
        r.direct || '', r.agencyPax || '', r.air || '', r.itinerary, r.region, r.land,
        r.price || 0, totalOf(r), extraOf(r), r.deposit || 0, dueOf(r),
        r.pDirect || '', r.pAgency || '', r.pAir || '', profitTotal(r) || '',
        r.memo, r.status
      ].map(csvCell).join(','));
    });
    lines.push('');
    lines.push(['합계', rows.length + '건', '', '', '', dSum, aSum, vSum, '', '', '', '', total, '', '', due,
      pd, pa, pv, pd + pa + pv, '', ''].map(csvCell).join(','));

    const csv = '\ufeff' + lines.join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const d = new Date();
    const name = '준투어_예약관리_' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '.csv';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast(rows.length + '건을 CSV로 저장했습니다');
  }

  /* ---------------- 수식 입력줄 ---------------- */
  function setFormula(ref, val) {
    const r = $('#cellRef'), v = $('#cellVal');
    if (r) r.textContent = ref;
    if (v) v.textContent = val;
  }

  function refOf(input) {
    const tr = input.closest('tr');
    const td = input.closest('td');
    if (!tr || !td) return '';
    const list = visibleTrs();
    const rowIdx = list.indexOf(tr);
    let colIdx = -1, i = 0;
    const cells = tr.children;
    for (i = 0; i < cells.length; i++) { if (cells[i] === td) { colIdx = i - 1; break; } }
    if (colIdx < 0) return '';
    const letter = String.fromCharCode(65 + colIdx);
    return letter + (rowIdx + 3);
  }

  function showFormulaFor(input) {
    const ref = refOf(input);
    const col = input.dataset.col;
    const v = input.value.trim();
    setFormula(ref, v || '(빈 셀)');
  }

  /* =============================================================
     엑셀 · 구글시트 붙여넣기 (Ctrl+V)
     -------------------------------------------------------------
     엑셀 15열 순서 그대로 매핑한다. 자동 계산 열(전체 여행요금·잔금·DDAY)은
     null 로 두어 값을 덮어쓰지 않고, 열 위치만 유지한다.
     ============================================================= */
  const PASTE_COLS = [
    null,            /* A DDAY — 자동 계산 */
    'reserved_at', 'depart_date', 'agency', 'leader',
    'direct', 'agency_pax', 'air', 'itinerary', 'region', 'land',
    'price', null, 'extra', 'deposit', null,
    'profit_direct', 'profit_agency', 'profit_air', null, 'memo'
  ];   /* T 총수익은 자동 계산 — 붙여넣기에서 건너뛴다 */

  function dataColIndex(td) {
    const tr = td && td.parentElement;
    if (!tr) return -1;
    return Array.prototype.indexOf.call(tr.children, td) - 1;
  }

  /* 붙여넣은 한 칸 → DB 컬럼 기준 patch (못 알아보면 null) */
  function pasteValue(col, raw) {
    const text = String(raw == null ? '' : raw).trim();
    if (col === 'reserved_at' || col === 'depart_date') {
      const iso = parseDateInput(text);
      if (iso === undefined) return null;
      const p = {}; p[col] = iso; return p;
    }
    if (col === 'pax') {
      const d = digits(text);
      let v = d ? Number(d) : null;
      if (v && v > 200) v = 200;
      if (v !== null && !(v >= 1)) v = null;
      return { pax: v };
    }
    if (col === 'price' || col === 'extra' || col === 'deposit') {
      const p = {}; p[DB_COL[col]] = num(digits(text)); return p;
    }
    if (col === 'direct' || col === 'agency_pax' || col === 'air') {
      const p = {}; p[col] = toInt(text, 200); return p;
    }
    if (col === 'profit_direct' || col === 'profit_agency' || col === 'profit_air') {
      const p = {}; p[col] = num(digits(text)); return p;
    }
    if (col === 'leader') {
      return { leader_name: text, customer_name: text || '미입력' };
    }
    if (col === 'land') return { land_company: text };
    const p = {}; p[DB_COL[col] || col] = text; return p;
  }

  /* DB patch 를 화면 행 객체에 반영 */
  function applyPatchToRow(row, patch) {
    Object.keys(patch).forEach(function (k) {
      const v = patch[k];
      if (k === 'leader_name') row.leader = v;
      else if (k === 'customer_name') row.customer = v;
      else if (k === 'price_per_person') row.price = Number(v) || 0;
      else if (k === 'extra_cost') row.extra = Number(v) || 0;
      else if (k === 'deposit_amount') row.deposit = Number(v) || 0;
      else if (k === 'land_company') row.land = v;
      else if (k === 'total_amount') row.legacyTotal = Number(v) || 0;
      else if (k === 'depositor') row.depositor = v;
      else if (k === 'direct_pax') row.direct = Number(v) || 0;
      else if (k === 'agency_pax') row.agencyPax = Number(v) || 0;
      else if (k === 'air_pax') row.air = Number(v) || 0;
      else if (k === 'profit_direct') row.pDirect = Number(v) || 0;
      else if (k === 'profit_agency') row.pAgency = Number(v) || 0;
      else if (k === 'profit_air') row.pAir = Number(v) || 0;
      else if (k === 'profit') {
        const al = allocateProfit(row.direct, row.agencyPax, row.air, Number(v) || 0);
        row.pDirect = al.direct; row.pAgency = al.agency; row.pAir = al.air;
      }
      else if (k in row) row[k] = v;
    });
  }

  async function pasteBlock(input, text) {
    const tr0 = input.closest('tr');
    const trs = visibleTrs();
    const startRow = trs.indexOf(tr0);
    if (startRow < 0) return;
    const startCol = (function () {
      let c = dataColIndex(input.closest('td'));
      /* A열(DDAY)은 자동 계산 — 맨 앞에서 붙여넣으면 예약일(B)부터 채운다 */
      if (c === 0) c = 1;
      return c;
    })();
    if (startCol < 0 || startCol >= PASTE_COLS.length) return;

    const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
    if (!lines.length) return;
    const matrix = lines.map(function (l) { return l.split('\t'); });

    const stats = { cells: 0, rows: 0, skipped: 0, bad: 0 };
    function buildPatch(cellsArr, into) {
      cellsArr.forEach(function (raw, ci) {
        const idx = startCol + ci;
        if (idx >= PASTE_COLS.length) { stats.skipped += 1; return; }
        const col = PASTE_COLS[idx];
        if (!col) { stats.skipped += 1; return; }
        const val = String(raw == null ? '' : raw).trim();
        if (!val) return;
        const p = pasteValue(col, val);
        if (!p) { stats.bad += 1; return; }
        Object.assign(into, p);
        stats.cells += 1;
      });
    }

    const targets = trs.slice(startRow).map(function (tr) {
      return tr.dataset.id ? findRow(tr.dataset.id) : null;
    }).filter(Boolean);

    markSaving();
    let failed = 0;

    // 1) 보고 있는 행부터 아래로 채우기
    const existingLines = Math.min(matrix.length, targets.length);
    for (let i = 0; i < existingLines; i++) {
      const row = targets[i];
      const patch = {};
      buildPatch(matrix[i], patch);
      if (!Object.keys(patch).length) continue;

      /* 직판·여행사·항공·수익 3열은 화면 컬럼 → 저장 형식으로 바꾸고 인원 합계를 다시 잡는다 */
      const hasP = ('direct' in patch) || ('agency_pax' in patch) || ('air' in patch) ||
        ('profit_direct' in patch) || ('profit_agency' in patch) || ('profit_air' in patch);
      if (hasP) {
        const merged = {
          direct: ('direct' in patch) ? patch.direct : row.direct,
          agencyPax: ('agency_pax' in patch) ? patch.agency_pax : row.agencyPax,
          air: ('air' in patch) ? patch.air : row.air,
          pDirect: ('profit_direct' in patch) ? patch.profit_direct : row.pDirect,
          pAgency: ('profit_agency' in patch) ? patch.profit_agency : row.pAgency,
          pAir: ('profit_air' in patch) ? patch.profit_air : row.pAir,
          nativeExtra: row.nativeExtra,
          splitNative: row.splitNative
        };
        delete patch.direct; delete patch.agency_pax; delete patch.air;
        delete patch.profit_direct; delete patch.profit_agency; delete patch.profit_air;
        Object.assign(patch, extraPatch(merged));
        patch.pax = sumPax(merged) || null;
      }

      const pax = ('pax' in patch) ? patch.pax : row.pax;
      const price = ('price_per_person' in patch) ? patch.price_per_person : row.price;
      if ('pax' in patch || 'price_per_person' in patch) {
        patch.total_amount = price > 0 ? price * (pax > 0 ? pax : 1) : 0;
      }

      const res = await state.sb.from('bookings').update(patch).eq('id', row.id);
      if (res.error) { failed += 1; continue; }
      applyPatchToRow(row, patch);
      stats.rows += 1;
    }

    // 2) 줄이 더 많으면 새 행을 추가해 이어서 채우기
    const extraLines = matrix.slice(existingLines);
    if (extraLines.length) {
      const payloads = extraLines.map(function (cellsArr) {
        const payload = { customer_name: '미입력', status: '상담·가예약', reserved_at: todayKST() };
        buildPatch(cellsArr, payload);
        const hasP = ('direct' in payload) || ('agency_pax' in payload) || ('air' in payload) ||
          ('profit_direct' in payload) || ('profit_agency' in payload) || ('profit_air' in payload);
        if (hasP) {
          const merged = {
            direct: payload.direct || 0, agencyPax: payload.agency_pax || 0,
            air: payload.air || 0,
            pDirect: payload.profit_direct || 0,
            pAgency: payload.profit_agency || 0,
            pAir: payload.profit_air || 0,
            nativeExtra: false, splitNative: false
          };
          delete payload.direct; delete payload.agency_pax; delete payload.air;
          delete payload.profit_direct; delete payload.profit_agency; delete payload.profit_air;
          Object.assign(payload, extraPatch(merged));
          payload.pax = sumPax(merged) || null;
        }
        const price = Number(payload.price_per_person || 0);
        const pax = payload.pax == null ? null : Number(payload.pax);
        payload.total_amount = price > 0 ? price * (pax > 0 ? pax : 1) : 0;
        return payload;
      });
      const res = await state.sb.from('bookings').insert(payloads).select();
      if (res.error) {
        failed += payloads.length;
        toast('새 행을 추가하지 못했습니다: ' + res.error.message, true);
      } else {
        (res.data || []).forEach(function (r) { state.rows.push(normalizeRow(r)); });
        stats.rows += (res.data || []).length;
      }
    }

    sortRows();
    render();

    if (stats.rows) {
      const first = targets[0];
      if (first) {
        const tr = $('#rows tr[data-id="' + first.id + '"]');
        if (tr) {
          const cells = tr.children;
          const td = cells[startCol + 1];
          const target = td && td.querySelector('input.cellin');
          if (target) { target.focus(); try { target.setSelectionRange(target.value.length, target.value.length); } catch (err) {} }
        }
      }
      markSaved();
      let msg = stats.rows + '줄 · ' + stats.cells + '칸을 붙여넣었습니다';
      if (stats.skipped) msg += ' (자동 계산 ' + stats.skipped + '칸은 건너뜀)';
      if (stats.bad) msg += ' · 형식을 알아보지 못한 ' + stats.bad + '칸은 비워 둠';
      toast(msg, false);
    } else if (!failed) {
      markSaved();
      toast('붙여넣을 값이 없습니다', true);
    }
    if (failed) { markError(); toast(failed + '줄은 저장하지 못했습니다', true); }
  }

  /* ---------------- 이벤트 ---------------- */
  function bindAuth() {
    $('#loginForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      authMsg('');
      const btn = $('#loginBtn');
      busy(btn, true, '로그인 중…');
      const res = await state.sb.auth.signInWithPassword({
        email: $('#loginEmail').value.trim(),
        password: $('#loginPw').value
      });
      busy(btn, false);
      if (res.error) { authMsg(authErrorText(res.error)); return; }
      $('#loginPw').value = '';
      await handleSession(res.data.session);
    });

    $('#signupForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      authMsg('');
      const email = $('#signupEmail').value.trim();
      const pw = $('#signupPw').value;
      if (pw !== $('#signupPw2').value) { authMsg('비밀번호 확인이 서로 다릅니다.'); return; }
      if (pw.length < 8) { authMsg('비밀번호는 8자 이상으로 정해 주세요.'); return; }
      const btn = $('#signupBtn');
      busy(btn, true, '만드는 중…');
      const res = await state.sb.auth.signUp({ email: email, password: pw });
      busy(btn, false);
      if (res.error) { authMsg(authErrorText(res.error)); return; }
      if (res.data.session) { await handleSession(res.data.session); return; }
      authMsg('가입이 접수되었습니다. 메일 확인 후 로그인해 주세요.', true);
      setAuthMode('login');
    });

    $('#recoverForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      authMsg('');
      const btn = $('#recoverBtn');
      busy(btn, true, '보내는 중…');
      const res = await state.sb.auth.resetPasswordForEmail($('#recoverEmail').value.trim(), {
        redirectTo: location.origin + location.pathname
      });
      busy(btn, false);
      if (res.error) { authMsg(authErrorText(res.error)); return; }
      authMsg('재설정 메일을 보냈습니다. 메일함(스팸함 포함)을 확인해 주세요.', true);
    });

    $('#resetForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      const msg = $('#resetMsg');
      const pw = $('#resetPw').value;
      if (pw !== $('#resetPw2').value) { msg.hidden = false; msg.className = 'gate__msg'; msg.textContent = '비밀번호 확인이 서로 다릅니다.'; return; }
      if (pw.length < 8) { msg.hidden = false; msg.className = 'gate__msg'; msg.textContent = '비밀번호는 8자 이상으로 정해 주세요.'; return; }
      const btn = $('#resetBtn');
      busy(btn, true, '저장 중…');
      const res = await state.sb.auth.updateUser({ password: pw });
      busy(btn, false);
      if (res.error) { msg.hidden = false; msg.className = 'gate__msg'; msg.textContent = authErrorText(res.error); return; }
      msg.hidden = false; msg.className = 'gate__msg gate__msg--ok'; msg.textContent = '비밀번호를 바꿨습니다.';
      $('#resetPw').value = ''; $('#resetPw2').value = '';
      try { history.replaceState(null, '', location.pathname); } catch (err) {}
      const sess = await state.sb.auth.getSession();
      setTimeout(function () { handleSession(sess.data.session); }, 700);
    });

    $('#switchBtn').addEventListener('click', function () {
      setAuthMode(state.authMode === 'signup' ? 'login' : 'signup');
    });
    $('#recoverBtnLink').addEventListener('click', function () { setAuthMode('recover'); });
    $('#logoutBtn').addEventListener('click', signOut);
    $('#deniedLogout').addEventListener('click', signOut);
  }

  /* =============================================================
     방향키로 엑셀처럼 칸 이동 (예약 표 · 상담 일지 공통 규칙)
     -------------------------------------------------------------
     ↑/↓  input  : 위·아래 행의 같은 열로 이동
          textarea: 커서가 첫 줄(↑)·마지막 줄(↓)에 있을 때만 이동
          select  : 값이 바뀌지 않고 위·아래 행으로 이동
     ←/→  값이 비어 있거나, 전체 선택이거나, 커서가 맨 앞(←)·맨 끝(→)일 때
          옆 열의 편집 가능한 칸으로 이동. 글자 중간을 고칠 때는 커서만 움직인다.
     ============================================================= */
  function caretAtEdge(el, dir) {
    const len = (el.value || '').length;
    let s = 0, e2 = len;
    try { s = el.selectionStart; e2 = el.selectionEnd; } catch (err) { return true; }
    if (s == null || e2 == null) return true;            /* selection 미지원 */
    if (s === 0 && e2 === len) return true;              /* 전체 선택 → 바로 이동 */
    return dir < 0 ? (s === 0 && e2 === 0) : (s === len && e2 === len);
  }

  function textareaAtEdge(el, side) {
    const v = el.value || '';
    let s = 0, e2 = v.length;
    try { s = el.selectionStart; e2 = el.selectionEnd; } catch (err) { return true; }
    if (s == null || e2 == null) return true;
    if (s === 0 && e2 === v.length) return true;         /* 전체 선택 */
    if (side === 'start') return s === 0 || v.lastIndexOf('\n', s - 1) === -1;
    return e2 === v.length || v.indexOf('\n', e2) === -1;
  }

  /* 키를 처리했으면 true. goV(el, dir)·goH(el, dir) 는 그 표의 이동 함수. */
  function arrowKeys(el, e, goV, goH) {
    const key = e.key;
    const vertical = key === 'ArrowUp' || key === 'ArrowDown';
    if (!vertical && key !== 'ArrowLeft' && key !== 'ArrowRight') return false;
    if (e.altKey || e.ctrlKey || e.metaKey) return false;   /* Alt+↓ 등 조합 키는 브라우저 기본 동작(목록 열기·단어 이동) */
    const dir = (key === 'ArrowUp' || key === 'ArrowLeft') ? -1 : 1;
    const tag = el.tagName;
    if (tag === 'SELECT') {
      e.preventDefault();
      (vertical ? goV : goH)(el, dir);
      return true;
    }
    if (tag === 'TEXTAREA') {
      if (vertical) {
        if (!textareaAtEdge(el, key === 'ArrowUp' ? 'start' : 'end')) return false;
      } else if (!caretAtEdge(el, dir)) return false;
      e.preventDefault();
      (vertical ? goV : goH)(el, dir);
      return true;
    }
    if (vertical) {                                     /* input */
      e.preventDefault();
      goV(el, dir);
      return true;
    }
    if (!caretAtEdge(el, dir)) return false;
    e.preventDefault();
    goH(el, dir);
    return true;
  }

  function bindSheet() {
    const tbody = $('#rows');

    tbody.addEventListener('focusin', function (e) {
      const input = e.target;
      if (!input.classList || !input.classList.contains('cellin')) return;
      const tr0 = input.closest('tr');
      const row0 = tr0 && tr0.dataset.id ? findRow(tr0.dataset.id) : null;
      input.dataset.prev = row0 ? fieldValue(row0, input.dataset.col) : input.value;
      try { input.select(); } catch (err) {}
      showFormulaFor(input);
    });

    tbody.addEventListener('input', function (e) {
      const input = e.target;
      if (!input.classList || !input.classList.contains('cellin')) return;
      const col = input.dataset.col;
      if (col === 'price' || col === 'extra' || col === 'deposit' || col === 'pax' || col === 'direct' || col === 'agency_pax' || col === 'air' || col === 'profit_direct' || col === 'profit_agency' || col === 'profit_air') {
        const d = digits(input.value);
        if (input.value !== d) input.value = d;
      }
      const tr = input.closest('tr');
      if (col === 'price' || col === 'direct' || col === 'agency_pax' || col === 'air' || col === 'extra' || col === 'deposit' || col === 'depart_date' || col === 'profit_direct' || col === 'profit_agency' || col === 'profit_air') recalcRow(tr);
      showFormulaFor(input);
    });

    tbody.addEventListener('paste', function (e) {
      const input = e.target;
      if (!input.classList || !input.classList.contains('cellin')) return;
      const cb = e.clipboardData || window.clipboardData;
      const text = cb ? cb.getData('text/plain') : '';
      if (!text) return;
      // 한 칸짜리 값은 기본 붙여넣기(날짜·숫자 정규화는 포커스 아웃 때 처리)
      const probe = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
      if (probe.indexOf('\t') < 0 && probe.indexOf('\n') < 0) return;
      e.preventDefault();
      pasteBlock(input, text);
    });

    tbody.addEventListener('focusout', function (e) {
      const input = e.target;
      if (!input.classList || !input.classList.contains('cellin')) return;
      commitCell(input);
      if (state.dirtySort) {
        const to = e.relatedTarget;
        if (!to || !(to.closest && to.closest('#rows'))) resortNow();
      }
    });

    tbody.addEventListener('keydown', function (e) {
      const input = e.target;
      if (!input.classList || !input.classList.contains('cellin')) return;
      const key = e.key;

      if (key === 'Enter') {
        e.preventDefault();
        commitCell(input);
        const tr = input.closest('tr');
        const col = input.dataset.col;
        if (e.shiftKey) {
          const list = visibleTrs();
          const i = list.indexOf(tr);
          if (i > 0) focusCell(list[i - 1], col);
        } else {
          moveVertical(input, 1);
        }
        return;
      }

      if (key === 'Escape') {
        e.preventDefault();
        const tr = input.closest('tr');
        const row = tr && tr.dataset.id ? findRow(tr.dataset.id) : null;
        const col = input.dataset.col;
        if (row) {
          if (col === 'reserved_at' || col === 'depart_date') input.value = fmtCellDate(row[col]);
          else if (col === 'direct') input.value = row.direct ? String(row.direct) : '';
          else if (col === 'agency_pax') input.value = row.agencyPax ? String(row.agencyPax) : '';
          else if (col === 'air') input.value = row.air ? String(row.air) : '';
          else if (col === 'profit_direct') input.value = row.pDirect ? won(row.pDirect) : '';
          else if (col === 'profit_agency') input.value = row.pAgency ? won(row.pAgency) : '';
          else if (col === 'profit_air') input.value = row.pAir ? won(row.pAir) : '';
          else if (col === 'pax') input.value = row.pax ? String(row.pax) : '';
          else if (col === 'price' || col === 'extra' || col === 'deposit') input.value = row[col] ? won(row[col]) : '';
          else input.value = row[col] || '';
          recalcRow(tr);
        }
        input.blur();
        return;
      }

      /* 방향키 — 엑셀처럼 칸 이동 (↑↓ 행, ←→ 열) */
      if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
        const goH = function (el, dir) {
          const n = neighborInput(el, dir);
          if (!n) return false;
          n.focus();
          try {
            if (dir < 0) { const l = n.value.length; n.setSelectionRange(l, l); }
            else n.setSelectionRange(0, 0);
          } catch (err) {}
          return true;
        };
        if (arrowKeys(input, e, moveVertical, goH)) return;
      }
    });

    // 계산 셀·DDAY 클릭 → 수식 보기
    tbody.addEventListener('click', function (e) {
      const menuBtn = e.target.closest('[data-menu]');
      if (menuBtn) {
        e.stopPropagation();
        openMenu(menuBtn.getAttribute('data-menu'), menuBtn);
        return;
      }
      const blank = e.target.closest('tr[data-add]');
      if (blank) { addRow(); return; }

      const calcTd = e.target.closest('td[data-calc]');
      if (calcTd) {
        const tr = calcTd.closest('tr');
        const list = visibleTrs();
        const rowIdx = list.indexOf(tr);
        const cells = tr.children;
        let colIdx = 0;
        for (let i = 0; i < cells.length; i++) { if (cells[i] === calcTd) { colIdx = i - 1; break; } }
        const letter = String.fromCharCode(65 + colIdx);
        const ref = letter + (rowIdx + 3);
        const kind = calcTd.getAttribute('data-calc');
        const f = 'F' + (rowIdx + 3), g = 'G' + (rowIdx + 3), h = 'H' + (rowIdx + 3),
          l = 'L' + (rowIdx + 3), m = 'M' + (rowIdx + 3), n = 'N' + (rowIdx + 3), o = 'O' + (rowIdx + 3), c = 'C' + (rowIdx + 3);
        if (kind === 'total') setFormula(ref, '= ' + l + ' × (' + f + ' + ' + g + ' + ' + h + ')   (1인 여행요금 × [직판 + 여행사 + 항공])');
        else if (kind === 'due') setFormula(ref, '= ' + m + ' + ' + n + ' − ' + o + '   (전체 + 추가비용 − 예약금)');
        else if (kind === 'profit') setFormula(ref, '= Q' + (rowIdx + 3) + ' + R' + (rowIdx + 3) + ' + S' + (rowIdx + 3) + '   (직판수익 + 여행사수익 + 항공수익)');
        else if (kind === 'dday') setFormula(ref, '= ' + c + ' − 오늘   (출발일까지 남은 날 · 지난 날은 +, 오늘은 0)');
      }
    });

    // 탭
    $('#statusTabs').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-tab]');
      if (!btn) return;
      state.status = btn.getAttribute('data-tab');
      render();
    });

    // 월별 탭
    const monthBox = $('#monthTabs');
    if (monthBox) {
      monthBox.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-month]');
        if (!btn) return;
        state.month = btn.getAttribute('data-month');
        /* 달력 보기에서 출발월을 누르면 달력도 그 달로 옮긴다 ('전체'는 이번 달/가장 가까운 예약 달) */
        if (state.view === 'cal') {
          if (/^\d{4}-\d{2}$/.test(state.month)) calMoveTo(state.month);
          else if (state.month === 'all') calMoveTo(calDefaultKey());
        }
        render();
      });
    }

    // 보기 범위 — 전체 보기 / 요약 보기
    const mAll = $('#modeAll'), mSum = $('#modeSum');
    if (mAll) mAll.addEventListener('click', function () { setDense(false); });
    if (mSum) mSum.addEventListener('click', function () { setDense(true); });

    // 검색
    let qTimer = null;
    $('#searchInput').addEventListener('input', function (e) {
      const v = e.target.value;
      clearTimeout(qTimer);
      qTimer = setTimeout(function () { state.q = v; render(); }, 160);
    });

    $('#newBtn').addEventListener('click', addRow);
    $('#csvBtn').addEventListener('click', downloadCsv);

    // 행 메뉴 동작
    $('#rowMenu').addEventListener('click', function (e) {
      const stBtn = e.target.closest('[data-set-status]');
      if (stBtn) {
        const row = findRow(state.menuId);
        closeMenu();
        if (row) setStatus(row, stBtn.getAttribute('data-set-status'));
        return;
      }
      const settleBtn = e.target.closest('[data-settle]');
      if (settleBtn) {
        const row = findRow(state.menuId);
        closeMenu();
        if (row) location.href = 'settlement.html?booking=' + encodeURIComponent(row.id);
        return;
      }
      const del = e.target.closest('[data-del]');
      if (del) {
        const row = findRow(state.menuId);
        closeMenu();
        if (row) deleteRow(row);
      }
    });

    document.addEventListener('click', function (e) {
      if (!e.target.closest('#rowMenu') && !e.target.closest('[data-menu]')) closeMenu();
      if (state.dirtySort && !e.target.closest('#rows')) resortNow();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeMenu();
    });
    $('#sheetScroll').addEventListener('scroll', closeMenu);
    window.addEventListener('resize', function () { closeMenu(); fitDenseWidth(); });
  }

  /* ---------------- 시작 ---------------- */
  async function boot() {
    if (!window.supabase || !window.supabase.createClient) {
      authMsg('데이터 연결 모듈을 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 새로고침해 주세요.');
      return;
    }
    state.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    /* 방문자 통계 카드(js/visits-stats.js)가 같은 로그인 세션을 쓰도록 공유 */
    try { window.jtSb = state.sb; } catch (e) {}
    bindAuth();
    bindSheet();
    bindCalendar();
    bindConsult();

    try { state.dense = localStorage.getItem(DENSE_KEY) === 'sum'; } catch (e) { state.dense = false; }
    measureCols();
    setDense(state.dense, true);

    state.sb.auth.onAuthStateChange(function (event, session) {
      if (event === 'PASSWORD_RECOVERY') { setView('reset'); return; }
      if (event === 'SIGNED_OUT') handleSession(null);
    });

    const hash = location.hash || '';
    if (/type=recovery/.test(hash)) { setView('reset'); return; }

    const res = await state.sb.auth.getSession();
    if (res && res.data && res.data.session) {
      await handleSession(res.data.session);
    } else {
      setAuthMode('login');
      setView('login');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
