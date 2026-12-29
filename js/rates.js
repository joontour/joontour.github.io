/* =============================================================
   준투어 — 원가표 (rates.html) 독립 페이지 · 1차 초안 (2026-12-29)
   -------------------------------------------------------------
   ▶ 데이터 : Supabase (joontour-board · public.rates) — 관리자(public.is_admin()) RLS
              표가 아직 없으면 이 브라우저(localStorage)에만 저장하고, JSON 백업/불러오기로 옮긴다.
   ▶ 보안  : 원가 숫자는 이 파일·HTML 어디에도 박지 않는다. 로그인 후 DB 또는 대표님이 불러온 JSON 에서만 화면에 뜬다.
   ▶ 3단 분류 : 나라(태국·일본·중국·말레이시아·기타) → 유형(골프리조트·호텔팩) → 상품명
   ▶ 단가 형태 : 박당(nightly · 1박 원가) / 패키지(package · 2박3일 등 총액)
   ▶ 계산 기준 : 숙박 기준 · 라운드 기준 · 체크인일 기준 · 1인 1일 기준
   ▶ 표 12칸 : 나라 · 유형 · 상품명 · 객실 · 형태 · 시즌/기간 · 원가 · 기준 · 비고 · 상태(확인필요) · 원본/정리본 · 업데이트일
   ▶ 기능 : 나라/유형/⚠️ 확인필요 필터 · 검색 · + 원가 등록/수정/삭제 모달 · 날짜별 원가 계산기
            (체크인~체크아웃 시즌 쪼개기 · 1인/팀 합계 · 목표 마진 판매가 미리보기)
            · CSV(UTF-8 BOM) · JSON 백업/불러오기
   -------------------------------------------------------------
   현지송금(remit.html)·메모장(memo.html)과 같은 엑셀형 UI·로그인 게이트를 쓴다.
   ============================================================= */
(function () {
  'use strict';

  const SUPABASE_URL = 'https://lexomgfpawzxqoqbzrfp.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxleG9tZ2ZwYXd6eHFvcWJ6cmZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMzk0NzYsImV4cCI6MjExMTcxNTQ3Nn0.bL-TJprbdzyIMvLMdZytcjaNebX-q2AG_EHWj4T-m6c';

  const $ = function (s) { return document.querySelector(s); };
  const $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  const TABLE = 'rates';
  const R_COUNTRIES = ['태국', '일본', '중국', '말레이시아', '기타'];
  const R_KINDS = ['골프리조트', '호텔팩'];
  const LS_KEY = 'joontour_rates_v1';
  const F_NOTE = '저장 위치';
  const WRITE_FIELDS = ['country', 'kind', 'product', 'room', 'form', 'season_start', 'season_end',
    'pkg_label', 'pkg_nights', 'price', 'basis', 'note', 'needs_check', 'source_link', 'sort_order'];

  const state = {
    sb: null,
    user: null,
    isAdmin: false,
    authMode: 'login',
    dbMode: false,       /* public.rates 표를 읽고 쓰는 중인지 */
    dbError: '',
    rows: [],
    groups: [],
    loaded: false,
    fc: '전체',           /* 나라 필터 */
    fk: '전체',           /* 유형 필터 */
    needOnly: false,
    q: '',
    calcOpen: false,
    calcKey: '',
    editId: null,
    busySave: false
  };

  /* ---------------- 공통 유틸 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function str(v) { return v == null ? '' : String(v).trim(); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function digits(v) { return String(v == null ? '' : v).replace(/[^0-9]/g, ''); }
  function num(v) { const n = Number(String(v == null ? '' : v).replace(/[^0-9.-]/g, '')); return isFinite(n) ? n : 0; }
  function won(v) { return num(v).toLocaleString('ko-KR'); }

  function todayKST() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }
  function nowHM() {
    const d = new Date();
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function isIsoDate(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); }
  function dateOrNull(v) { const s = str(v).slice(0, 10); return isIsoDate(s) ? s : null; }
  function toUTC(iso) { const p = iso.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function addDays(iso, n) {
    const d = new Date(toUTC(iso) + n * 86400000);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  function diffDays(a, b) { return Math.round((toUTC(b) - toUTC(a)) / 86400000); }
  function dowIdx(iso) { return new Date(toUTC(iso)).getUTCDay(); }
  function dowKor(iso) { return ['일', '월', '화', '수', '목', '금', '토'][dowIdx(iso)]; }
  function fmtDot(iso) { return isIsoDate(iso) ? iso.replace(/-/g, '.') : ''; }
  function fmtShort(iso) { return isIsoDate(iso) ? iso.slice(5, 7).replace(/^0/, '') + '/' + iso.slice(8, 10) : ''; }
  function fmtUpd(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return String(d.getFullYear()).slice(2) + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate());
  }
  function fmtUpdFull(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function newLocalId(sfx) {
    return 'local-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) + (sfx != null ? '-' + sfx : '');
  }

  let toastTimer = null;
  function toast(msg, isError) {
    const el = $('#toast');
    el.textContent = msg;
    el.style.background = isError ? '#7d2f22' : '';
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 3400);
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
        : '원가표는 관리자 계정으로만 열립니다.';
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

  /* ---------------- 로그인 흐름 (기존 관리자 페이지와 동일) ---------------- */
  async function handleSession(session) {
    if (session && session.user) {
      await enterApp(session.user);
    } else {
      state.user = null;
      state.isAdmin = false;
      state.rows = [];
      state.loaded = false;
      setAuthMode('login');
      setView('login');
    }
  }

  async function signOut() {
    try { await state.sb.auth.signOut(); } catch (e) {}
    state.rows = [];
    state.loaded = false;
    state.dbError = '';
    setAuthMode('login');
    setView('login');
  }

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
    await loadAll();
  }

  function markSaving() {
    const el = $('#saveState');
    if (!el) return;
    el.className = 'xsave is-saving';
    $('#saveStateText').textContent = '불러오는 중…';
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

  /* =============================================================
     데이터 — public.rates (없으면 localStorage)
     ============================================================= */
  function normalizeRow(r) {
    return {
      id: r && r.id != null ? String(r.id) : newLocalId(),
      country: str(r && r.country) || '기타',
      kind: str(r && r.kind) || '골프리조트',
      product: str(r && r.product),
      room: str(r && r.room),
      form: (r && r.form === 'package') ? 'package' : 'nightly',
      season_start: dateOrNull(r && r.season_start),
      season_end: dateOrNull(r && r.season_end),
      pkg_label: str(r && r.pkg_label),
      pkg_nights: (r && r.pkg_nights != null && r.pkg_nights !== '') ? Math.max(0, Math.min(60, parseInt(r.pkg_nights, 10) || 0)) : null,
      price: Math.max(0, Math.round(num(r && r.price))),
      basis: str(r && r.basis) || '숙박 기준',
      note: str(r && r.note),
      needs_check: !!(r && (r.needs_check === true || r.needs_check === 'true' || r.needs_check === 1)),
      source_link: str(r && r.source_link),
      sort_order: parseInt((r && r.sort_order), 10) || 0,
      created_at: (r && r.created_at) || '',
      updated_at: (r && r.updated_at) || ''
    };
  }

  function dbPayload(r) {
    const p = {};
    WRITE_FIELDS.forEach(function (k) {
      if (k === 'season_start' || k === 'season_end') p[k] = r[k] || null;
      else if (k === 'pkg_nights') p[k] = (r[k] == null || r[k] === '') ? null : r[k];
      else if (k === 'price') p[k] = Math.max(0, Math.round(num(r[k])));
      else if (k === 'needs_check') p[k] = !!r[k];
      else if (k === 'sort_order') p[k] = parseInt(r[k], 10) || 0;
      else p[k] = r[k] == null ? '' : String(r[k]);
    });
    p.updated_at = new Date().toISOString();
    return p;
  }

  function exportRecord(r) {
    const p = dbPayload(r);
    p.updated_at = r.updated_at || p.updated_at;
    return p;
  }

  function dedupeKey(r) {
    return [r.country, r.kind, r.product, r.room, r.form, r.season_start || '', r.season_end || '',
      r.pkg_label || '', r.pkg_nights == null ? '' : r.pkg_nights, r.price, r.basis].join('|');
  }

  function normalizeImport(v) {
    if (!v || typeof v !== 'object') return null;
    const product = str(v.product);
    const price = Math.max(0, Math.round(num(v.price)));
    if (!product) return null;
    return normalizeRow({
      country: str(v.country) || '기타',
      kind: str(v.kind) || '골프리조트',
      product: product,
      room: v.room,
      form: v.form,
      season_start: v.season_start,
      season_end: v.season_end,
      pkg_label: v.pkg_label,
      pkg_nights: v.pkg_nights,
      price: price,
      basis: v.basis,
      note: v.note,
      needs_check: v.needs_check,
      source_link: v.source_link,
      sort_order: v.sort_order,
      id: undefined,
      created_at: '',
      updated_at: v.updated_at || ''
    });
  }

  function lsLoad() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      const a = raw ? JSON.parse(raw) : [];
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }
  function lsSave() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state.rows)); } catch (e) {}
  }
  function lsClear() {
    try { localStorage.removeItem(LS_KEY); } catch (e) {}
  }

  function rFind(id) {
    for (let i = 0; i < state.rows.length; i++) if (state.rows[i].id === id) return state.rows[i];
    return null;
  }

  async function loadAll() {
    markSaving();
    let dbOk = false, data = null, errText = '';
    try {
      const res = await state.sb.from(TABLE).select('*');
      if (res.error) throw res.error;
      dbOk = true;
      data = res.data || [];
    } catch (e) {
      errText = (e && e.message) ? String(e.message) : String(e);
    }
    state.dbMode = dbOk;
    state.dbError = errText;
    state.rows = dbOk ? data.map(normalizeRow) : lsLoad().map(normalizeRow);
    state.loaded = true;
    markSaved();
    renderAll();
    populateCalc(true);
  }

  /* ---------------- 정렬·묶음 ---------------- */
  function countryIdx(c) { const i = R_COUNTRIES.indexOf(c); return i < 0 ? 99 : i; }
  function kindIdx(k) { const i = R_KINDS.indexOf(k); return i < 0 ? 99 : i; }
  function groupKey(r) { return [r.country, r.kind, r.product, r.room, r.form].join('|'); }

  function sortRows(rows) {
    const firstOf = {};
    rows.forEach(function (r) {
      const k = groupKey(r);
      const s = r.season_start || '9999-12-31';
      if (!firstOf[k] || s < firstOf[k]) firstOf[k] = s;
    });
    return rows.slice().sort(function (a, b) {
      const ca = countryIdx(a.country), cb = countryIdx(b.country);
      if (ca !== cb) return ca - cb;
      const ka = kindIdx(a.kind), kb = kindIdx(b.kind);
      if (ka !== kb) return ka - kb;
      const fa = firstOf[groupKey(a)] || '', fb = firstOf[groupKey(b)] || '';
      if (fa !== fb) return fa < fb ? -1 : 1;
      const pa = a.product.localeCompare(b.product, 'ko');
      if (pa) return pa;
      const ra = a.room.localeCompare(b.room, 'ko');
      if (ra) return ra;
      if (a.season_start !== b.season_start) {
        if (!a.season_start) return 1;
        if (!b.season_start) return -1;
        return a.season_start < b.season_start ? -1 : 1;
      }
      const ta = String(a.created_at || ''), tb = String(b.created_at || '');
      if (ta !== tb) return ta < tb ? -1 : 1;
      return 0;
    });
  }

  function buildGroups() {
    const map = {};
    state.rows.forEach(function (r) {
      const k = groupKey(r);
      if (!map[k]) {
        map[k] = { key: k, country: r.country, kind: r.kind, product: r.product, room: r.room, form: r.form, rows: [] };
      }
      map[k].rows.push(r);
    });
    const list = Object.keys(map).map(function (k) {
      const g = map[k];
      g.rows = sortRows(g.rows);
      return g;
    });
    list.sort(function (a, b) {
      const ca = countryIdx(a.country), cb = countryIdx(b.country);
      if (ca !== cb) return ca - cb;
      const ka = kindIdx(a.kind), kb = kindIdx(b.kind);
      if (ka !== kb) return ka - kb;
      const fa = (a.rows[0] && a.rows[0].season_start) || '9999', fb = (b.rows[0] && b.rows[0].season_start) || '9999';
      if (fa !== fb) return fa < fb ? -1 : 1;
      return a.product.localeCompare(b.product, 'ko');
    });
    state.groups = list;
  }

  /* ---------------- 표시 문구 ---------------- */
  function formLabel(r) { return r.form === 'package' ? '패키지' : '박당'; }

  function seasonText(r) {
    const range = function () {
      if (r.season_start && r.season_end) {
        if (r.season_start.slice(0, 4) === r.season_end.slice(0, 4)) {
          return fmtDot(r.season_start) + ' ~ ' + fmtDot(r.season_end).slice(5);
        }
        return fmtDot(r.season_start) + ' ~ ' + fmtDot(r.season_end);
      }
      if (r.season_start) return fmtDot(r.season_start) + ' ~';
      if (r.season_end) return '~ ' + fmtDot(r.season_end);
      return '상시';
    };
    if (r.form === 'package') {
      const lab = r.pkg_label || (r.pkg_nights ? r.pkg_nights + '박' : '패키지');
      return lab + ' · ' + range();
    }
    return range();
  }

  function hay(r) {
    return [r.country, r.kind, r.product, r.room, formLabel(r), seasonText(r), r.basis, r.note,
      r.needs_check ? '확인 필요 확인필요' : '확인', r.price].join(' ').toLowerCase();
  }

  function visibleRows(opts) {
    const o = opts || {};
    const q = state.q.trim().toLowerCase();
    return sortRows(state.rows.filter(function (r) {
      if (!o.skipCountry && state.fc !== '전체' && r.country !== state.fc) return false;
      if (!o.skipKind && state.fk !== '전체' && r.kind !== state.fk) return false;
      if (!o.skipNeed && state.needOnly && !r.needs_check) return false;
      if (!o.skipQ && q && hay(r).indexOf(q) < 0) return false;
      return true;
    }));
  }

  function safeHref(v) {
    const s = str(v);
    if (/^https?:\/\//i.test(s)) return s;
    return '';
  }

  /* =============================================================
     렌더
     ============================================================= */
  function renderAll() {
    renderBanner();
    renderTabs();
    renderHeadStat();
    renderRows();
    renderStat();
  }

  function renderBanner() {
    const el = $('#rBanner');
    if (!el) return;
    if (!state.dbMode) {
      el.className = 'rnotice';
      el.innerHTML = '<span class="rnotice__ic" aria-hidden="true">ℹ️</span>' +
        '<div class="rnotice__txt"><b>지금은 이 브라우저에만 저장됩니다.</b> 원가표 DB(<code>public.rates</code>)가 아직 없어서 등록·수정한 원가가 이 기기의 저장소(localStorage)에만 남습니다. ' +
        'Supabase SQL Editor에서 <code>supabase_rates.sql</code>을 한 번 실행한 뒤 <b>📂 JSON 불러오기</b>로 시드/백업을 넣으면 여러 기기에서 함께 씁니다.</div>';
      el.hidden = false;
      return;
    }
    const local = lsLoad();
    if (local.length) {
      el.className = 'rnotice rnotice--db';
      el.innerHTML = '<span class="rnotice__ic" aria-hidden="true">💾</span>' +
        '<div class="rnotice__txt">이 브라우저에만 저장돼 있던 원가 <b>' + local.length + '건</b>이 있습니다. DB(<code>public.rates</code>)로 옮기면 다른 기기에서도 보입니다.</div>' +
        '<button class="xbtn xbtn--primary" id="rMigrateBtn" type="button">DB로 옮기기</button>';
      el.hidden = false;
      return;
    }
    el.hidden = true;
    el.innerHTML = '';
  }

  function renderHeadStat() {
    const el = $('#rHeadStat');
    if (!el) return;
    const total = state.rows.length;
    const need = state.rows.filter(function (r) { return r.needs_check; }).length;
    const countries = {};
    state.rows.forEach(function (r) { countries[r.country] = 1; });
    el.innerHTML = '<span>전체 <b>' + total + '</b>건</span>' +
      '<span>나라 <b>' + Object.keys(countries).length + '</b>곳</span>' +
      (need ? '<span class="rheadstat--warn">⚠️ 확인 필요 <b>' + need + '</b>건</span>' : '<span>⚠️ 확인 필요 <b>0</b>건</span>');
  }

  function renderTabs() {
    const cWrap = $('#rCountryTabs');
    const kWrap = $('#rKindTabs');
    if (!cWrap || !kWrap) return;

    const countries = R_COUNTRIES.slice();
    state.rows.forEach(function (r) { if (countries.indexOf(r.country) < 0) countries.push(r.country); });
    if (state.fc !== '전체' && countries.indexOf(state.fc) < 0) state.fc = '전체';

    const baseC = visibleRows({ skipCountry: true });
    let h = '<button type="button" role="tab" class="rtab' + (state.fc === '전체' ? ' is-on' : '') + '" data-country="전체" aria-selected="' + (state.fc === '전체') + '">전체<b>' + baseC.length + '</b></button>';
    countries.forEach(function (c) {
      const n = baseC.filter(function (r) { return r.country === c; }).length;
      h += '<button type="button" role="tab" class="rtab' + (state.fc === c ? ' is-on' : '') + '" data-country="' + esc(c) + '" aria-selected="' + (state.fc === c) + '">' + esc(c) + '<b>' + n + '</b></button>';
    });
    cWrap.innerHTML = h;

    const kinds = R_KINDS.slice();
    state.rows.forEach(function (r) { if (kinds.indexOf(r.kind) < 0) kinds.push(r.kind); });
    if (state.fk !== '전체' && kinds.indexOf(state.fk) < 0) state.fk = '전체';
    const baseK = visibleRows({ skipKind: true });
    h = '<button type="button" role="tab" class="rtab' + (state.fk === '전체' ? ' is-on' : '') + '" data-kind="전체" aria-selected="' + (state.fk === '전체') + '">전체<b>' + baseK.length + '</b></button>';
    kinds.forEach(function (k) {
      const n = baseK.filter(function (r) { return r.kind === k; }).length;
      h += '<button type="button" role="tab" class="rtab' + (state.fk === k ? ' is-on' : '') + '" data-kind="' + esc(k) + '" aria-selected="' + (state.fk === k) + '">' + esc(k) + '<b>' + n + '</b></button>';
    });
    kWrap.innerHTML = h;

    const needBase = visibleRows({ skipNeed: true }).filter(function (r) { return r.needs_check; }).length;
    const nb = $('#rNeedBtn');
    if (nb) {
      nb.classList.toggle('is-on', state.needOnly);
      nb.setAttribute('aria-pressed', state.needOnly ? 'true' : 'false');
      nb.textContent = '⚠️ 확인 필요만' + (needBase ? ' (' + needBase + ')' : '');
    }
  }

  function renderRows() {
    const tb = $('#rRows');
    if (!tb) return;
    const rows = visibleRows();
    const total = state.rows.length;

    if (!total) {
      tb.innerHTML = '<tr><td colspan="14" class="rempty">' +
        '<b>아직 등록된 원가가 없습니다</b>' +
        '로그인한 관리자만 보는 원가표입니다. <b style="display:inline">+ 원가 등록</b>으로 한 줄씩 넣거나,<br>' +
        '<b style="display:inline">📂 JSON 불러오기</b>로 정리해 둔 시드(seed_rates.json) · 백업 파일을 그대로 넣어 보세요.' +
        '<div><button type="button" class="xbtn xbtn--primary" data-empty-act="new">+ 원가 등록</button>' +
        '<button type="button" class="xbtn" data-empty-act="import">📂 JSON 불러오기</button></div>' +
        '</td></tr>';
      return;
    }
    if (!rows.length) {
      tb.innerHTML = '<tr><td colspan="14" class="rempty"><b>조건에 맞는 원가가 없습니다</b>나라·유형·검색어를 바꾸거나 ⚠️ 확인 필요만 보기를 꺼 보세요.</td></tr>';
      return;
    }

    let h = '';
    rows.forEach(function (r, i) {
      const need = r.needs_check;
      const kindCls = r.kind === '호텔팩' ? 'rpill--hotel' : 'rpill--resort';
      const formCls = r.form === 'package' ? 'rpill--package' : 'rpill--nightly';
      const href = safeHref(r.source_link);
      const linkHtml = r.source_link
        ? (href ? '<a class="rlink" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">↗ 보기</a>' : '<span class="rdate" title="' + esc(r.source_link) + '">' + esc(r.source_link.slice(0, 14)) + '</span>')
        : '<span class="rmuted">—</span>';
      h += '<tr class="rrow' + (need ? ' rrow--warn' : '') + '" data-id="' + esc(r.id) + '">' +
        '<th class="xgutter">' + (i + 1) + '</th>' +
        '<td>' + esc(r.country) + '</td>' +
        '<td><span class="rpill ' + kindCls + '">' + esc(r.kind) + '</span></td>' +
        '<td><span class="rprod" title="' + esc(r.product) + '">' + esc(r.product) + '</span></td>' +
        '<td title="' + esc(r.room) + '">' + (r.room ? esc(r.room) : '<span class="rmuted">—</span>') + '</td>' +
        '<td class="ctr"><span class="rpill ' + formCls + '">' + formLabel(r) + '</span></td>' +
        '<td class="rwrap"><div class="rdate">' +
          (r.form === 'package' ? '<b>' + esc(r.pkg_label || (r.pkg_nights ? r.pkg_nights + '박' : '패키지')) + '</b>' +
            '<small>' + esc(seasonText(r).split(' · ').slice(1).join(' · ') || '상시') + '</small>'
            : '<span>' + esc(seasonText(r)) + '</span>') +
        '</div></td>' +
        '<td class="xnum"><span class="rprice">' + won(r.price) + '원<small>' + (r.form === 'package' ? '/패키지' : '/박') + '</small></span></td>' +
        '<td title="' + esc(r.basis) + '">' + esc(r.basis) + '</td>' +
        '<td class="rwrap"><div class="rnote__txt" title="' + esc(r.note) + '">' + (r.note ? esc(r.note) : '<span class="rmuted">—</span>') + '</div></td>' +
        '<td class="ctr">' + (need ? '<span class="rpill rpill--need">⚠️ 확인 필요</span>' : '<span class="rpill rpill--ok">확인</span>') + '</td>' +
        '<td>' + linkHtml + '</td>' +
        '<td><span class="rdate">' + (fmtUpd(r.updated_at) || '<span class="rmuted">—</span>') + '</span></td>' +
        '<td class="xact"><button type="button" class="redit" data-edit="' + esc(r.id) + '" title="이 원가 수정">수정</button></td>' +
        '</tr>';
    });
    tb.innerHTML = h;

    const cnt = $('#rCount');
    if (cnt) cnt.innerHTML = '표시 <b>' + rows.length + '</b> / 전체 <b>' + total + '</b>건';
  }

  function renderStat() {
    const el = $('#rStat');
    if (!el) return;
    const vis = visibleRows().length;
    const need = state.rows.filter(function (r) { return r.needs_check; }).length;
    el.innerHTML = '<span>표시 <b>' + vis + '</b>건 · 전체 <b>' + state.rows.length + '</b>건</span>' +
      '<span>⚠️ 확인 필요 <b>' + need + '</b>건</span>' +
      '<span>' + F_NOTE + ' <b>' + (state.dbMode ? 'DB (public.rates)' : '이 브라우저 (localStorage)') + '</b></span>' +
      '<span class="xcstat__spacer"></span>' +
      '<span class="xcstat__hint">행을 누르면 수정 · 시즌 경계는 🧮 날짜별 원가 계산기</span>';
  }

  /* =============================================================
     원가 등록 / 수정 / 삭제 모달
     ============================================================= */
  function setFormType(form) {
    const isPkg = form === 'package';
    $('#fForm').value = isPkg ? 'package' : 'nightly';
    $$('#fFormSeg [data-form]').forEach(function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-form') === $('#fForm').value);
    });
    $$('.rf--pkg').forEach(function (el) { el.hidden = !isPkg; });
    $('#fPriceLbl').textContent = isPkg ? '패키지 총액 (원) *' : '1박 원가 (원) *';
    $('#fPrice').placeholder = isPkg ? '패키지 총액 (숫자만)' : '1박 원가 (숫자만)';
    $('#fFormHint').textContent = isPkg
      ? '패키지(일본·중국 팩) — 2박3일 · 3박4일 총액을 적고, 주말 끼임 · 조조/석석 조건은 비고에 적습니다.'
      : '박당(태국 중심) — 1박 원가를 적고, 시즌 기간을 비우면 상시 적용입니다. 기간이 겹치지 않게 시즌별 행을 나눠 넣으세요.';
  }

  function openModal(id) {
    const r = id ? rFind(id) : null;
    state.editId = r ? r.id : null;
    $('#rowModalTitle').textContent = r ? '원가 수정' : '원가 등록';
    $('#rowModalSub').textContent = r ? (r.country + ' · ' + r.kind + ' · ' + r.product) : '나라 → 유형 → 상품명';

    const defCountry = state.fc !== '전체' ? state.fc : '태국';
    const defKind = state.fk !== '전체' ? state.fk : '골프리조트';
    $('#fCountry').value = r ? r.country : defCountry;
    if ($('#fCountry').value !== (r ? r.country : defCountry)) {
      /* 목록에 없는 나라면 기타로 */
      const opt = Array.prototype.slice.call($('#fCountry').options).some(function (o) { return o.value === r.country; });
      if (r && !opt) {
        const o = document.createElement('option');
        o.value = r.country; o.textContent = r.country;
        $('#fCountry').appendChild(o);
        $('#fCountry').value = r.country;
      } else {
        $('#fCountry').value = '기타';
      }
    }
    $('#fKind').value = r ? r.kind : defKind;
    if ($('#fKind').value !== (r ? r.kind : defKind)) {
      const opt = Array.prototype.slice.call($('#fKind').options).some(function (o) { return o.value === r.kind; });
      if (r && !opt) {
        const o = document.createElement('option');
        o.value = r.kind; o.textContent = r.kind;
        $('#fKind').appendChild(o);
        $('#fKind').value = r.kind;
      } else {
        $('#fKind').value = r ? '골프리조트' : '골프리조트';
      }
    }

    $('#fProduct').value = r ? r.product : '';
    $('#fRoom').value = r ? r.room : '';
    setFormType(r ? r.form : 'nightly');
    $('#fPkgLabel').value = r ? r.pkg_label : '';
    $('#fPkgNights').value = (r && r.pkg_nights != null) ? r.pkg_nights : '';
    $('#fStart').value = r && r.season_start ? r.season_start : '';
    $('#fEnd').value = r && r.season_end ? r.season_end : '';
    $('#fPrice').value = r ? r.price : '';
    $('#fBasis').value = r ? r.basis : '체크인일 기준';
    if ($('#fBasis').value !== (r ? r.basis : '체크인일 기준')) {
      const o = document.createElement('option');
      o.value = r.basis; o.textContent = r.basis;
      $('#fBasis').appendChild(o);
      $('#fBasis').value = r.basis;
    }
    $('#fNote').value = r ? r.note : '';
    $('#fCheck').checked = !!(r && r.needs_check);
    $('#fSource').value = r ? r.source_link : '';
    $('#rowDeleteBtn').hidden = !r;

    $('#rowModal').hidden = false;
    setTimeout(function () { try { $('#fProduct').focus(); } catch (e) {} }, 40);
  }

  function closeModal() {
    $('#rowModal').hidden = true;
    state.editId = null;
    state.busySave = false;
  }

  function readForm() {
    const form = $('#fForm').value === 'package' ? 'package' : 'nightly';
    const priceRaw = digits($('#fPrice').value);
    let pkgNights = null;
    if (form === 'package') {
      const pn = digits($('#fPkgNights').value);
      if (pn !== '') pkgNights = Math.min(60, Number(pn));
      else {
        const m = ($('#fPkgLabel').value || '').match(/(\d+)\s*박/);
        if (m) pkgNights = Number(m[1]);
      }
    }
    return {
      country: $('#fCountry').value || '기타',
      kind: $('#fKind').value || '골프리조트',
      product: str($('#fProduct').value),
      room: str($('#fRoom').value),
      form: form,
      season_start: dateOrNull($('#fStart').value),
      season_end: dateOrNull($('#fEnd').value),
      pkg_label: form === 'package' ? str($('#fPkgLabel').value) : '',
      pkg_nights: pkgNights,
      price: priceRaw === '' ? null : Math.round(Number(priceRaw)),
      basis: $('#fBasis').value || '숙박 기준',
      note: str($('#fNote').value),
      needs_check: !!$('#fCheck').checked,
      source_link: str($('#fSource').value),
      sort_order: 0
    };
  }

  async function saveRow() {
    if (state.busySave) return;
    const p = readForm();
    if (!p.product) { toast('상품명을 입력해 주세요.', true); $('#fProduct').focus(); return; }
    if (p.price == null) { toast('원가를 숫자로 입력해 주세요.', true); $('#fPrice').focus(); return; }
    if (p.season_start && p.season_end && p.season_start > p.season_end) { toast('시즌 시작이 끝 날짜보다 늦습니다.', true); $('#fStart').focus(); return; }

    const wasEdit = !!state.editId;
    const editId = state.editId;
    const btn = $('#rowSaveBtn');
    state.busySave = true;
    busy(btn, true, '저장 중…');
    markSaving();
    try {
      if (state.dbMode) {
        let res;
        if (wasEdit) {
          const cur = rFind(editId);
          if (cur) p.sort_order = cur.sort_order || 0;
          res = await state.sb.from(TABLE).update(dbPayload(p)).eq('id', editId).select().single();
        } else {
          res = await state.sb.from(TABLE).insert(dbPayload(p)).select().single();
        }
        if (res.error) throw res.error;
        const saved = normalizeRow(res.data);
        if (wasEdit) {
          const idx = state.rows.findIndex(function (x) { return x.id === editId; });
          if (idx >= 0) state.rows[idx] = saved; else state.rows.push(saved);
        } else {
          state.rows.push(saved);
        }
      } else {
        const now = new Date().toISOString();
        if (wasEdit) {
          const idx = state.rows.findIndex(function (x) { return x.id === editId; });
          if (idx >= 0) {
            state.rows[idx] = normalizeRow(Object.assign({}, state.rows[idx], p, { id: editId, updated_at: now }));
          }
        } else {
          state.rows.push(normalizeRow(Object.assign({}, p, { id: newLocalId(), created_at: now, updated_at: now })));
        }
        lsSave();
      }
      state.busySave = false;
      busy(btn, false);
      closeModal();
      markSaved();
      renderAll();
      populateCalc(false);
      runCalc();
      toast(wasEdit ? '원가를 수정했습니다.' : '원가를 등록했습니다.');
    } catch (e) {
      state.busySave = false;
      busy(btn, false);
      markError();
      toast('저장하지 못했습니다: ' + ((e && e.message) ? e.message : e), true);
    }
  }

  async function deleteRow() {
    if (!state.editId) return;
    const r = rFind(state.editId);
    if (!r) return;
    const label = '「' + r.product + (r.room ? ' · ' + r.room : '') + '」 ' + seasonText(r) + ' ' + won(r.price) + '원';
    if (!window.confirm(label + ' 원가 행을 삭제할까요?')) return;
    const id = state.editId;
    const btn = $('#rowDeleteBtn');
    busy(btn, true, '삭제 중…');
    markSaving();
    try {
      if (state.dbMode) {
        const res = await state.sb.from(TABLE).delete().eq('id', id);
        if (res.error) throw res.error;
      } else {
        state.rows = state.rows.filter(function (x) { return x.id !== id; });
        lsSave();
      }
      state.rows = state.rows.filter(function (x) { return x.id !== id; });
      busy(btn, false);
      closeModal();
      markSaved();
      renderAll();
      populateCalc(false);
      runCalc();
      toast('원가 행을 삭제했습니다.');
    } catch (e) {
      busy(btn, false);
      markError();
      toast('삭제하지 못했습니다: ' + ((e && e.message) ? e.message : e), true);
    }
  }

  /* =============================================================
     JSON / CSV
     ============================================================= */
  function downloadBlob(name, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
  }

  function csvCell(v) {
    let s = v == null ? '' : String(v);
    if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function exportCsv() {
    const rows = visibleRows();
    if (!rows.length) { toast('내보낼 원가가 없습니다.', true); return; }
    const head = ['나라', '유형', '상품명', '객실', '형태', '시즌/기간', '원가', '기준', '비고', '상태', '원본/정리본 링크', '업데이트일'];
    const lines = [head.map(csvCell).join(',')];
    rows.forEach(function (r) {
      lines.push([
        r.country, r.kind, r.product, r.room, formLabel(r), seasonText(r), r.price, r.basis, r.note,
        r.needs_check ? '확인 필요' : '확인', r.source_link, fmtUpdFull(r.updated_at)
      ].map(csvCell).join(','));
    });
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    downloadBlob('준투어_원가표_' + todayKST().replace(/-/g, '') + '.csv', blob);
    toast('엑셀(CSV)로 ' + rows.length + '건을 내려받았습니다.');
  }

  function exportJson() {
    if (!state.rows.length) { toast('백업할 원가가 없습니다.', true); return; }
    const data = {
      app: 'joontour-rates',
      version: 1,
      exported_at: new Date().toISOString(),
      count: state.rows.length,
      rates: sortRows(state.rows).map(exportRecord)
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    downloadBlob('준투어_원가표_백업_' + todayKST().replace(/-/g, '') + '.json', blob);
    toast('JSON으로 ' + state.rows.length + '건을 백업했습니다.');
  }

  async function importParsed(data) {
    const arr = Array.isArray(data) ? data : (data && Array.isArray(data.rates) ? data.rates : null);
    if (!arr) { toast('JSON 형식이 원가표 백업 파일이 아닙니다.', true); return 0; }
    const incoming = arr.map(normalizeImport).filter(Boolean);
    if (!incoming.length) { toast('불러올 원가 행이 없습니다.', true); return 0; }

    const have = {};
    state.rows.forEach(function (r) { have[dedupeKey(r)] = 1; });
    const fresh = incoming.filter(function (r) { return !have[dedupeKey(r)]; });
    const skipped = incoming.length - fresh.length;
    if (!fresh.length) { toast('이미 들어 있는 원가 ' + incoming.length + '건입니다.'); return 0; }

    if (state.dbMode) {
      markSaving();
      try {
        const res = await state.sb.from(TABLE).insert(fresh.map(dbPayload)).select();
        if (res.error) throw res.error;
        (res.data || []).forEach(function (row) { state.rows.push(normalizeRow(row)); });
      } catch (e) {
        markError();
        toast('불러오지 못했습니다: ' + ((e && e.message) ? e.message : e), true);
        return 0;
      }
    } else {
      const now = new Date().toISOString();
      fresh.forEach(function (r, i) {
        r.id = newLocalId(i);
        r.created_at = now;
        r.updated_at = r.updated_at || now;
        state.rows.push(r);
      });
      lsSave();
    }
    markSaved();
    renderAll();
    populateCalc(false);
    runCalc();
    toast('JSON에서 ' + fresh.length + '건을 불러왔습니다' + (skipped ? ' (이미 있는 ' + skipped + '건 건너뜀)' : ''));
    return fresh.length;
  }

  async function migrateLocalToDb() {
    const local = lsLoad().map(normalizeRow);
    if (!local.length) return;
    const btn = $('#rMigrateBtn');
    busy(btn, true, '옮기는 중…');
    markSaving();
    try {
      const have = {};
      state.rows.forEach(function (r) { have[dedupeKey(r)] = 1; });
      const fresh = local.filter(function (r) { return !have[dedupeKey(r)]; });
      if (fresh.length) {
        const res = await state.sb.from(TABLE).insert(fresh.map(dbPayload)).select();
        if (res.error) throw res.error;
        (res.data || []).forEach(function (row) { state.rows.push(normalizeRow(row)); });
      }
      lsClear();
      markSaved();
      renderAll();
      populateCalc(false);
      runCalc();
      toast(fresh.length ? (fresh.length + '건을 DB로 옮겼습니다.') : '이 브라우저의 원가는 이미 DB에 모두 있어 브라우저 저장본만 정리했습니다.');
    } catch (e) {
      busy(btn, false);
      markError();
      toast('옮기지 못했습니다: ' + ((e && e.message) ? e.message : e), true);
    }
  }

  /* =============================================================
     날짜별 원가 계산기
     ============================================================= */
  function currentGroup() {
    for (let i = 0; i < state.groups.length; i++) if (state.groups[i].key === state.calcKey) return state.groups[i];
    return null;
  }

  function groupLabel(g) {
    return '[' + g.country + '] ' + g.product + (g.room ? ' · ' + g.room : '') + (g.form === 'package' ? ' (패키지)' : ' (박당)');
  }

  function pkgLabelOf(g) {
    if (!g || !g.rows.length) return '';
    const r = g.rows[0];
    const n = pkgNightsOf(r);
    return (r.pkg_label || (n ? n + '박' : '패키지')) + (n ? ' · ' + n + '박' : '');
  }
  function pkgNightsOf(r) {
    if (r.pkg_nights != null && r.pkg_nights > 0) return r.pkg_nights;
    const m = String(r.pkg_label || '').match(/(\d+)\s*박/);
    return m ? Number(m[1]) : 0;
  }

  function populateCalc(initDates) {
    buildGroups();
    const sel = $('#cProduct');
    if (!sel) return;
    const keys = state.groups.map(function (g) { return g.key; });
    if (!state.calcKey || keys.indexOf(state.calcKey) < 0) state.calcKey = keys.length ? keys[0] : '';

    const nightlies = state.groups.filter(function (g) { return g.form !== 'package'; });
    const packages = state.groups.filter(function (g) { return g.form === 'package'; });
    let h = '';
    if (!state.groups.length) h = '<option value="">등록된 원가가 없습니다</option>';
    if (nightlies.length) {
      h += '<optgroup label="박당 · 1박 원가">';
      nightlies.forEach(function (g) { h += '<option value="' + esc(g.key) + '">' + esc(groupLabel(g)) + '</option>'; });
      h += '</optgroup>';
    }
    if (packages.length) {
      h += '<optgroup label="패키지 · 2박3일 등 총액">';
      packages.forEach(function (g) { h += '<option value="' + esc(g.key) + '">' + esc(groupLabel(g)) + '</option>'; });
      h += '</optgroup>';
    }
    sel.innerHTML = h;
    sel.value = state.calcKey;

    if (initDates) {
      if (!$('#cCheckin').value) $('#cCheckin').value = todayKST();
      if (!$('#cCheckout').value) $('#cCheckout').value = addDays($('#cCheckin').value || todayKST(), 3);
    }
    syncCalcForm();
    runCalc();
  }

  function syncCalcForm() {
    const g = currentGroup();
    const isPkg = !!(g && g.form === 'package');
    const co = $('#cCheckout');
    co.disabled = isPkg;
    if (isPkg) co.value = '';
    $('#cNightsHint').textContent = isPkg ? pkgLabelOf(g) : '';
    $('#cMarginLbl').textContent = isPkg ? '목표 마진 (원 / 1인 패키지)' : '목표 마진 (원 / 1인 1박)';
    $('#cCheckinLbl').textContent = isPkg ? '출발일 (체크인)' : '체크인';
  }

  function inRange(d, r) {
    if (r.season_start && d < r.season_start) return false;
    if (r.season_end && d > r.season_end) return false;
    return true;
  }

  function seasonShort(r) {
    return seasonText(r).replace(/^.*? · /, '');
  }

  function calcHint(msg) {
    $('#calcOut').innerHTML = '<div class="rcalc__hint">' + msg + '</div>';
  }

  function runCalc() {
    const out = $('#calcOut');
    if (!out) return;
    if (!state.groups.length) {
      calcHint('등록된 원가가 없어 계산할 상품이 없습니다. <b>+ 원가 등록</b> 또는 <b>📂 JSON 불러오기</b>로 먼저 원가를 넣어 주세요.');
      return;
    }
    const g = currentGroup();
    if (!g) { calcHint('상품을 골라 주세요.'); return; }

    const cin = $('#cCheckin').value || '';
    let pax = parseInt($('#cPax').value, 10);
    if (!(pax >= 1)) pax = 1;
    if (pax > 99) pax = 99;
    let margin = parseInt($('#cMargin').value, 10);
    if (!(margin >= 0)) margin = 0;

    if (g.form === 'package') {
      if (!cin) { calcHint('출발일(체크인)을 골라 주세요.'); return; }
      let row = g.rows.filter(function (r) { return inRange(cin, r); })[0];
      let outOfRange = false;
      if (!row) { row = g.rows[0]; outOfRange = true; }
      const n = pkgNightsOf(row);
      const cout = n ? addDays(cin, n) : cin;
      const need = !!row.needs_check;
      const perCost = row.price;
      const perSale = perCost + margin;
      const marginTotal = margin * pax;
      const teamCost = perCost * pax;
      const teamSale = perSale * pax;
      const pct = teamSale ? (marginTotal / teamSale * 100).toFixed(1) : '0.0';

      let weekend = [];
      for (let i = 0; i < Math.max(n, 1); i++) {
        const d = addDays(cin, i);
        const w = dowIdx(d);
        if (w === 0 || w === 6) weekend.push(fmtShort(d) + '(' + dowKor(d) + ')');
      }

      let cards = '<div class="rcalc__cards">' +
        '<div class="rcalc__card"><span>패키지</span><b id="coNights">' + esc(row.pkg_label || (n ? n + '박' : '패키지')) + '<small>' + fmtShort(cin) + ' 출발</small></b></div>' +
        '<div class="rcalc__card"><span>1인 원가</span><b id="coPerCost">' + won(perCost) + '원</b></div>' +
        '<div class="rcalc__card"><span>팀 원가 (' + pax + '인)</span><b id="coTeamCost">' + won(teamCost) + '원</b></div>' +
        '<div class="rcalc__card rcalc__card--sale"><span>1인 판매가 미리보기</span><b id="coPerSale">' + won(perSale) + '원</b></div>' +
        '<div class="rcalc__card rcalc__card--sale"><span>팀 판매가 (' + pax + '인)</span><b id="coTeamSale">' + won(teamSale) + '원</b></div>' +
        '<div class="rcalc__card rcalc__card--margin"><span>예상 마진 합계</span><b id="coMargin">' + won(marginTotal) + '원<small>' + pct + '%</small></b></div>' +
        '</div>';

      const tb = '<div style="overflow:auto"><table class="rcalc__tb"><thead><tr>' +
        '<th>출발일 ~ 귀국일</th><th>패키지</th><th>시즌 / 적용 기간</th><th class="num">1인 원가</th><th>상태</th><th>기준</th>' +
        '</tr></thead><tbody><tr class="' + (need ? 'rcalc__tr--need' : '') + '">' +
        '<td>' + fmtDot(cin) + ' (' + dowKor(cin) + ') ~ ' + (n ? fmtDot(cout) : '박수 미입력') + '</td>' +
        '<td>' + esc(row.pkg_label || (n ? n + '박' : '패키지')) + '</td>' +
        '<td>' + esc(seasonText(row)) + '</td>' +
        '<td class="num">' + won(perCost) + '원</td>' +
        '<td>' + (need ? '<span class="rpill rpill--need">⚠️ 확인 필요</span>' : '<span class="rpill rpill--ok">적용</span>') + '</td>' +
        '<td>' + esc(row.basis) + '</td>' +
        '</tr></tbody></table></div>';

      let msgs = '';
      if (outOfRange) msgs += '<div class="rcalc__msg rcalc__msg--err"><b>⚠️ 기간 밖</b> — 출발일 ' + fmtDot(cin) + '이(가) 이 패키지의 시즌 기간(' + esc(seasonText(row)) + ') 밖입니다. 시즌/기간을 확인하세요.</div>';
      if (need) msgs += '<div class="rcalc__msg"><b>⚠️ 확인 필요</b> — 이 원가는 「확인 필요」로 표시돼 있습니다. 순입금가/판매가 기준을 먼저 확인하세요.</div>';
      if (weekend.length) msgs += '<div class="rcalc__msg"><b>📅 주말(토·일) 포함</b> — ' + weekend.join(', ') + '. 주말 끼임 요금·조조/석석 조건은 비고를 확인하세요.</div>';
      if (row.note) msgs += '<div class="rcalc__msg rcalc__msg--ok"><b>비고</b> — ' + esc(row.note) + '</div>';
      if (!outOfRange && !need) msgs += '<div class="rcalc__msg rcalc__msg--ok">✓ 패키지 총액 + 목표 마진(' + won(margin) + '원/인) 기준 판매가입니다.</div>';

      out.innerHTML = cards + tb + msgs;
      return;
    }

    /* ---- 박당 : 체크인 ~ 체크아웃 날짜별 시즌 쪼개기 ---- */
    let cout = $('#cCheckout').value || '';
    if (!cin) { calcHint('체크인 날짜를 골라 주세요.'); return; }
    if (!cout) { calcHint('체크아웃 날짜를 골라 주세요.'); return; }
    const nights = diffDays(cin, cout);
    if (!(nights > 0)) { calcHint('체크아웃 날짜가 체크인보다 뒤여야 합니다.'); return; }
    if (nights > 92) { calcHint('한 번에 계산할 수 있는 박수는 92박까지입니다.'); return; }

    let body = '';
    let perCost = 0, counted = 0;
    const missing = [];
    let anyNeed = false;
    for (let i = 0; i < nights; i++) {
      const d = addDays(cin, i);
      const m = g.rows.filter(function (r) { return inRange(d, r); })[0] || null;
      if (m) {
        perCost += m.price; counted += 1;
        if (m.needs_check) anyNeed = true;
      } else {
        missing.push(d);
      }
      body += '<tr class="' + (m ? (m.needs_check ? 'rcalc__tr--need' : '') : 'rcalc__tr--miss') + '">' +
        '<td>' + fmtDot(d) + ' <small>(' + dowKor(d) + ')</small></td>' +
        '<td>' + (m ? esc(seasonText(m)) : '<b>시즌 없음</b>') + '</td>' +
        '<td class="num">' + (m ? won(m.price) + '원' : '—') + '</td>' +
        '<td>' + (m ? (m.needs_check ? '<span class="rpill rpill--need">⚠️ 확인 필요</span>' : '<span class="rpill rpill--ok">적용</span>') : '<span class="rpill rpill--none">원가 없음</span>') + '</td>' +
        '<td>' + (m ? esc(m.basis) : '원가표에 이 날짜 시즌 행을 추가하세요') + '</td>' +
        '</tr>';
    }

    const marginTotal = margin * counted;
    const perSale = perCost + marginTotal;
    const teamCost = perCost * pax;
    const teamSale = perSale * pax;
    const teamMargin = marginTotal * pax;
    const pct = teamSale ? (teamMargin / teamSale * 100).toFixed(1) : '0.0';

    const cards = '<div class="rcalc__cards">' +
      '<div class="rcalc__card"><span>총 박수</span><b id="coNights">' + nights + '박<small>' + fmtShort(cin) + ' ~ ' + fmtShort(cout) + '</small></b></div>' +
      '<div class="rcalc__card"><span>1인 원가' + (counted < nights ? ' (' + counted + '박 기준)' : '') + '</span><b id="coPerCost">' + won(perCost) + '원</b></div>' +
      '<div class="rcalc__card"><span>팀 원가 (' + pax + '인)</span><b id="coTeamCost">' + won(teamCost) + '원</b></div>' +
      '<div class="rcalc__card rcalc__card--sale"><span>1인 판매가 미리보기</span><b id="coPerSale">' + won(perSale) + '원</b></div>' +
      '<div class="rcalc__card rcalc__card--sale"><span>팀 판매가 (' + pax + '인)</span><b id="coTeamSale">' + won(teamSale) + '원</b></div>' +
      '<div class="rcalc__card rcalc__card--margin"><span>예상 마진 합계</span><b id="coMargin">' + won(teamMargin) + '원<small>' + pct + '%</small></b></div>' +
      '</div>';

    const tb = '<div style="overflow:auto"><table class="rcalc__tb"><thead><tr>' +
      '<th>날짜</th><th>적용 시즌 / 기간</th><th class="num">1인 원가</th><th>상태</th><th>기준</th>' +
      '</tr></thead><tbody>' + body + '</tbody></table></div>';

    let msgs = '';
    if (missing.length) {
      msgs += '<div class="rcalc__msg"><b>⚠️ 시즌 외 날짜 ' + missing.length + '박</b> — ' + missing.map(fmtDot).join(', ') +
        '에 적용할 시즌 원가가 없습니다. 원가표에 해당 기간 행을 추가한 뒤 다시 계산하세요. ' +
        '(합계·마진은 원가가 있는 ' + counted + '박에만 반영)</div>';
    }
    if (anyNeed) {
      msgs += '<div class="rcalc__msg"><b>⚠️ 확인 필요</b> — 이 계산에 쓴 원가에 「확인 필요」 표시가 있습니다. 공급사 기준(순입금가/판매가 등)을 먼저 확인하세요.</div>';
    }
    if (!missing.length && !anyNeed) {
      msgs += '<div class="rcalc__msg rcalc__msg--ok">✓ ' + nights + '박 모두 시즌 원가가 적용됐습니다. 판매가 = 원가 + 목표 마진(' + won(margin) + '원 × ' + nights + '박·1인).</div>';
    }
    if (!missing.length && anyNeed) {
      msgs += '<div class="rcalc__msg rcalc__msg--ok">판매가 = 원가 + 목표 마진(' + won(margin) + '원 × ' + nights + '박·1인) 기준입니다.</div>';
    }

    out.innerHTML = cards + tb + msgs;
  }

  /* =============================================================
     이벤트
     ============================================================= */
  function bindUi() {
    /* 필터 탭 */
    $('#rCountryTabs').addEventListener('click', function (e) {
      const b = e.target.closest('[data-country]');
      if (!b) return;
      state.fc = b.getAttribute('data-country');
      renderAll();
    });
    $('#rKindTabs').addEventListener('click', function (e) {
      const b = e.target.closest('[data-kind]');
      if (!b) return;
      state.fk = b.getAttribute('data-kind');
      renderAll();
    });
    $('#rNeedBtn').addEventListener('click', function () {
      state.needOnly = !state.needOnly;
      renderAll();
    });
    $('#rSearchInput').addEventListener('input', function (e) {
      state.q = e.target.value || '';
      renderAll();
    });

    /* 바탕 안내 배너 (DB로 옮기기) */
    $('#rBanner').addEventListener('click', function (e) {
      const m = e.target.closest('#rMigrateBtn');
      if (m) migrateLocalToDb();
    });

    /* 행 클릭 → 수정 모달 / 빈 화면 버튼 */
    $('#rRows').addEventListener('click', function (e) {
      const ed = e.target.closest('[data-edit]');
      if (ed) { e.stopPropagation(); openModal(ed.getAttribute('data-edit')); return; }
      const empty = e.target.closest('[data-empty-act]');
      if (empty) {
        const act = empty.getAttribute('data-empty-act');
        if (act === 'new') openModal(null);
        else if (act === 'import') $('#rJsonFile').click();
        return;
      }
      const tr = e.target.closest('tr.rrow[data-id]');
      if (tr) openModal(tr.getAttribute('data-id'));
    });

    /* 도구 버튼 */
    $('#rNewBtn').addEventListener('click', function () { openModal(null); });
    $('#rCsvBtn').addEventListener('click', exportCsv);
    $('#rJsonOutBtn').addEventListener('click', exportJson);
    $('#rJsonInBtn').addEventListener('click', function () { $('#rJsonFile').click(); });
    $('#rJsonFile').addEventListener('change', function (e) {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = function () {
        let data = null;
        try { data = JSON.parse(String(reader.result || '')); }
        catch (err) { toast('JSON 파일을 읽을 수 없습니다: ' + err.message, true); }
        if (data) importParsed(data);
        $('#rJsonFile').value = '';
      };
      reader.onerror = function () { toast('파일을 읽지 못했습니다.', true); $('#rJsonFile').value = ''; };
      reader.readAsText(f, 'utf-8');
    });

    /* 계산기 열기 / 접기 */
    function setCalcOpen(v) {
      state.calcOpen = !!v;
      $('#calcPanel').hidden = !state.calcOpen;
      const b = $('#rCalcToggle');
      b.setAttribute('aria-expanded', state.calcOpen ? 'true' : 'false');
      b.textContent = state.calcOpen ? '🧮 날짜별 원가 계산기 ▴' : '🧮 날짜별 원가 계산기 ▾';
      if (state.calcOpen) runCalc();
    }
    $('#rCalcToggle').addEventListener('click', function () { setCalcOpen(!state.calcOpen); });
    $('#rCalcClose').addEventListener('click', function () { setCalcOpen(false); });

    $('#cProduct').addEventListener('change', function (e) {
      state.calcKey = e.target.value || '';
      syncCalcForm();
      runCalc();
    });
    $('#cCheckin').addEventListener('change', function (e) {
      const v = e.target.value;
      const g = currentGroup();
      if (g && g.form !== 'package') {
        const co = $('#cCheckout');
        if (v && (!co.value || co.value <= v)) co.value = addDays(v, 3);
      }
      runCalc();
    });
    $('#cCheckout').addEventListener('change', runCalc);
    $('#cPax').addEventListener('input', runCalc);
    $('#cMargin').addEventListener('input', runCalc);

    /* 모달 */
    $('#rowForm').addEventListener('submit', function (e) { e.preventDefault(); saveRow(); });
    $('#rowDeleteBtn').addEventListener('click', deleteRow);
    $('#rowModal').addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) closeModal();
    });
    $('#fFormSeg').addEventListener('click', function (e) {
      const b = e.target.closest('[data-form]');
      if (b) setFormType(b.getAttribute('data-form'));
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('#rowModal').hidden) closeModal();
    });
  }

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

  async function boot() {
    if (!window.supabase || !window.supabase.createClient) {
      authMsg('데이터 연결 모듈을 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 새로고침해 주세요.');
      return;
    }
    state.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    bindAuth();
    bindUi();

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
