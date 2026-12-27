/* =============================================================
   준투어 — 현지송금 내역 (remit.html) 독립 페이지
   -------------------------------------------------------------
   ▶ 데이터 : Supabase (joontour-board · public.remittances · remittance_deductions · remittance_settings)
   ▶ 권한  : site_admins 에 등록된 관리자 이메일만 읽기/쓰기 (RLS)
   ▶ 탭 3종 : 다이너스티 · 방콕 · 후아힌 타나랏 (표는 같고 데이터만 탭별로 나뉜다)
   ▶ 표 12칸 : 출발일 · 여행사 · 대표자 · 인원 · 박수 · 단가 · 입금가 · 추가싱글룸 · 맛사지 · 도착일석식 · 합계 · 비고
   ▶ 자동 계산 : 입금가 = 인원 × 박수 × 단가 · 합계 = 입금가 + 추가싱글룸 + 맛사지 + 도착일석식
              · 단가에 '+'로 날짜별 단가를 이어 적으면(예: 110000+120000+130000)
                입금가 = 인원 × 합산단가 (박수를 중복으로 곱하지 않는다)
   ▶ 하단 정산 : 합계 총액 · 공제 항목(자유 입력 · + 공제 추가 · 삭제) · 송금비용 = 합계 총액 - 공제 합계
   ▶ 셀 클릭 → 바로 입력 → Enter/Tab/포커스 아웃 시 자동 저장
   ▶ Ctrl+V 로 엑셀 여러 칸·여러 줄 붙여넣기 (자동 계산 열 입금가·합계는 건너뛴다)
   ▶ 📥 엑셀 저장 → 지금 탭의 현지송금 내역 전체를 UTF-8 BOM CSV 로 내려받기
   -------------------------------------------------------------
   상담관리(consult.html)·메모장(memo.html)과 같은 엑셀형 UI 를 쓴다.
   ============================================================= */
(function () {
  'use strict';

  const SUPABASE_URL = 'https://lexomgfpawzxqoqbzrfp.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxleG9tZ2ZwYXd6eHFvcWJ6cmZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMzk0NzYsImV4cCI6MjExMTcxNTQ3Nn0.bL-TJprbdzyIMvLMdZytcjaNebX-q2AG_EHWj4T-m6c';

  const $ = function (s) { return document.querySelector(s); };
  const $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  const R_TABS = [
    { key: 'dynasty', label: '다이너스티' },
    { key: 'bangkok', label: '방콕' },
    { key: 'huahin', label: '후아힌 타나랏' }
  ];
  const R_RATE_FIELDS = ['single_note', 'massage_note', 'dinner_note'];
  const R_RATE_DEFAULT = {
    single_note: '추가싱글룸 2만원',
    massage_note: '맛사지 350바트 / 15,000원',
    dinner_note: '도착일석식 12,000원'
  };
  /* 표의 12칸 — null 은 자동 계산 열(입금가·합계)이라 붙여넣기에서 건너뛴다 */
  const R_PASTE_COLS = [
    'depart_date', 'agency', 'leader', 'pax', 'nights', 'unit_price',
    null, 'extra_single', 'massage', 'dinner', null, 'note'
  ];
  const R_INT_COLS = { pax: 1, nights: 1 };
  const R_MONEY_COLS = { unit_price: 1, extra_single: 1, massage: 1, dinner: 1 };
  const R_EXPR_KEY = 'joontour_remit_unit_expr_v1';
  const R_MISSING = '현지송금 표(public.remittances)가 DB에 아직 없습니다. supabase/remittances.sql 을 Supabase SQL Editor에서 한 번 실행해 주세요.';

  const state = {
    sb: null,
    user: null,
    isAdmin: false,
    hasExprCol: false, /* public.remittances 에 unit_price_expr 컬럼이 있는지 */
    authMode: 'login',
    tab: 'dynasty',
    rows: [],
    deds: [],
    settings: {},
    loaded: false,
    error: '',
    adding: false,
    dedAdding: false,
    menuId: null,
    dirtySort: false,
    sel: new Set(),   /* 체크한 행 id — 비어 있으면 전체를 대상으로 본다 */
    dsel: new Set()   /* 체크한 공제 항목 id */
  };

  /* ---------------- 공통 유틸 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function digits(v) { return String(v == null ? '' : v).replace(/[^0-9]/g, ''); }
  function num(v) { const n = Number(String(v == null ? '' : v).replace(/[^0-9.-]/g, '')); return isFinite(n) ? n : 0; }
  function won(v) { return num(v).toLocaleString('ko-KR'); }
  function intOf(v) { const d = digits(v); return d ? Math.min(999, Number(d)) : 0; }

  function todayKST() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }
  function nowHM() {
    const d = new Date();
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  /* 날짜 입력 해석: 261205 / 2026-12-05 / 26-12-05 / 26.12.05 / 12/05 / 12월 5일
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

  /* 엑셀 시리얼 날짜 46356 → 2026-12-05 (엑셀 기준일 1899-12-30) */
  function parseExcelSerial(raw) {
    const s = String(raw == null ? '' : raw).replace(/^'/, '').trim();
    if (!/^\d{5}(\.\d+)?$/.test(s)) return undefined;
    const n = Math.floor(Number(s));
    const dt = new Date(Date.UTC(1899, 11, 30) + n * 86400000);
    const y = dt.getUTCFullYear();
    if (!(y >= 1900 && y <= 2100)) return undefined;
    return y + '-' + pad(dt.getUTCMonth() + 1) + '-' + pad(dt.getUTCDate());
  }
  function parseDateFlexible(raw) {
    const serial = parseExcelSerial(raw);
    if (serial) return serial;
    return parseDateInput(raw);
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
        : '현지송금 내역은 관리자 계정으로만 열립니다.';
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
  async function handleSession(session) {
    if (session && session.user) {
      await enterApp(session.user);
    } else {
      state.user = null;
      state.isAdmin = false;
      setAuthMode('login');
      setView('login');
    }
  }

  async function signOut() {
    try { await state.sb.auth.signOut(); } catch (e) {}
    state.rows = [];
    state.deds = [];
    state.settings = {};
    state.loaded = false;
    state.error = '';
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

  /* =============================================================
     현지송금 — public.remittances · remittance_deductions · remittance_settings
     ============================================================= */
  function normalizeRow(r) {
    return {
      id: r.id,
      tab: r.tab || 'dynasty',
      depart_date: r.depart_date || null,
      agency: r.agency || '',
      leader: r.leader || '',
      pax: r.pax == null ? null : Number(r.pax),
      nights: r.nights == null ? null : Number(r.nights),
      unit_price: Number(r.unit_price || 0),
      unit_price_expr: (typeof r.unit_price_expr === 'string' && r.unit_price_expr.trim()) ? r.unit_price_expr.trim() : null,
      extra_single: Number(r.extra_single || 0),
      massage: Number(r.massage || 0),
      dinner: Number(r.dinner || 0),
      note: r.note || '',
      created_at: r.created_at || ''
    };
  }
  function normalizeDed(d) {
    return {
      id: d.id,
      tab: d.tab || 'dynasty',
      label: d.label || '',
      amount: Number(d.amount || 0),
      sort_order: Number(d.sort_order || 0),
      created_at: d.created_at || ''
    };
  }

  /* ---------------- 단가 식(+ 합산) ----------------
     단가 칸에 110000+120000+130000 처럼 '+'를 넣으면 날짜별 단가를 합산해
     입금가 = 인원 × 합산단가 로 계산한다(박수를 중복으로 곱하지 않는다).
     '+'가 없으면 지금까지처럼 단일 단가: 입금가 = 인원 × 박수 × 단가. */
  function parseUnitExpr(raw) {
    const s = String(raw == null ? '' : raw);
    if (s.indexOf('+') < 0) {
      return { expr: '', parts: [], sum: num(digits(s)), isMulti: false };
    }
    const parts = s.split('+')
      .map(function (x) { return digits(x); })
      .filter(function (d) { return d !== ''; })
      .map(function (d) { return Number(d); });
    const sum = parts.reduce(function (a, b) { return a + b; }, 0);
    const expr = parts.join('+');
    return { expr: expr, parts: parts, sum: sum, isMulti: parts.length >= 2 };
  }

  /* 행에 저장된 단가 정보 — 다일(+)이면 expr 합산, 아니면 단일 단가 */
  function rowUnitInfo(r) {
    if (!r) return { isMulti: false, sum: 0, parts: [], expr: '' };
    const ex = typeof r.unit_price_expr === 'string' ? r.unit_price_expr : '';
    if (ex) {
      const p = parseUnitExpr(ex);
      if (p.isMulti) return { isMulti: true, sum: p.sum, parts: p.parts, expr: p.expr };
    }
    return { isMulti: false, sum: Number(r.unit_price) || 0, parts: [], expr: '' };
  }
  function unitExprTitle(parts) {
    return parts.map(function (v) { return won(v); }).join(' + ') + ' (' + parts.length + '일 합산)';
  }

  function travelOf(r) {
    const info = rowUnitInfo(r);
    const pax = Number(r.pax) || 0;
    if (info.isMulti) return pax * info.sum;
    return pax * (Number(r.nights) || 0) * (Number(r.unit_price) || 0);
  }
  function totalOf(r) {
    return travelOf(r) + (Number(r.extra_single) || 0) + (Number(r.massage) || 0) + (Number(r.dinner) || 0);
  }
  function travelShow(r) {
    const info = rowUnitInfo(r);
    if (info.isMulti) return (Number(r.pax) > 0 && info.sum > 0) ? won(travelOf(r)) : '';
    return (r.pax > 0 && r.nights > 0 && r.unit_price > 0) ? won(travelOf(r)) : '';
  }

  /* 단가 식 로컬 백업(localStorage) — unit_price_expr 컬럼이 아직 없을 때 사용 */
  let exprLocal = {};
  function exprLocalLoad() {
    try {
      const raw = localStorage.getItem(R_EXPR_KEY);
      const o = raw ? JSON.parse(raw) : {};
      return (o && typeof o === 'object') ? o : {};
    } catch (e) { return {}; }
  }
  function exprLocalSave() {
    try { localStorage.setItem(R_EXPR_KEY, JSON.stringify(exprLocal)); } catch (e) {}
  }
  function setLocalExpr(id, expr) {
    if (!id) return;
    const ex = String(expr || '').trim();
    if (ex) exprLocal[id] = ex; else delete exprLocal[id];
    exprLocalSave();
  }
  function totalShow(r) { const t = totalOf(r); return t ? won(t) : ''; }

  /* 출발일 빠른 순, 날짜가 빈 줄은 맨 아래. 같은 날짜면 먼저 적은 줄이 위. 탭끼리는 섞지 않는다. */
  function sortRows() {
    state.rows.sort(function (a, b) {
      if (a.tab !== b.tab) return a.tab < b.tab ? -1 : 1;
      const ad = a.depart_date || '', bd = b.depart_date || '';
      if (ad !== bd) {
        if (!ad) return 1;
        if (!bd) return -1;
        return ad < bd ? -1 : 1;
      }
      const ac = String(a.created_at || ''), bc = String(b.created_at || '');
      if (ac !== bc) return ac < bc ? -1 : 1;
      return 0;
    });
  }

  function tabRows() { return state.rows.filter(function (r) { return r.tab === state.tab; }); }
  function tabDeds() {
    return state.deds.filter(function (d) { return d.tab === state.tab; }).sort(function (a, b) {
      if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
      const ac = String(a.created_at || ''), bc = String(b.created_at || '');
      if (ac !== bc) return ac < bc ? -1 : 1;
      return 0;
    });
  }
  function rFind(id) {
    for (let i = 0; i < state.rows.length; i++) if (state.rows[i].id === id) return state.rows[i];
    return null;
  }
  function dFind(id) {
    for (let i = 0; i < state.deds.length; i++) if (state.deds[i].id === id) return state.deds[i];
    return null;
  }
  function settingsFor(tab) {
    if (!state.settings[tab]) {
      state.settings[tab] = {
        single_note: R_RATE_DEFAULT.single_note,
        massage_note: R_RATE_DEFAULT.massage_note,
        dinner_note: R_RATE_DEFAULT.dinner_note
      };
    }
    return state.settings[tab];
  }

  async function loadAll() {
    const tbody = $('#rRows');
    if (tbody) tbody.innerHTML = '<tr><td colspan="14" style="text-align:center;color:#6f7a74;padding:34px">현지송금 내역을 불러오는 중…</td></tr>';
    let rr = null, rd = null, rs = null;
    try {
      const out = await Promise.all([
        state.sb.from('remittances').select('*')
          .order('depart_date', { ascending: true, nullsFirst: false })
          .order('created_at', { ascending: true }),
        state.sb.from('remittance_deductions').select('*')
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true }),
        state.sb.from('remittance_settings').select('*')
      ]);
      rr = out[0]; rd = out[1]; rs = out[2];
    } catch (e) { rr = { error: e }; }

    if (rr && rr.error) {
      state.loaded = false;
      state.error = String((rr.error && rr.error.message) || rr.error || '');
      renderError();
      return;
    }
    state.loaded = true;
    state.error = '';
    const rawRows = rr.data || [];
    /* unit_price_expr 컬럼 유무 — 행이 있으면 반환된 키로, 없으면 가벼운 select 로 확인 */
    if (rawRows.length) {
      state.hasExprCol = rawRows.some(function (x) { return Object.prototype.hasOwnProperty.call(x, 'unit_price_expr'); });
    } else {
      state.hasExprCol = false;
      try {
        const probe = await state.sb.from('remittances').select('unit_price_expr').limit(1);
        if (probe && !probe.error) state.hasExprCol = true;
      } catch (e) { /* 컬럼 없음으로 간주 */ }
    }
    state.rows = rawRows.map(normalizeRow);
    /* 다일(+) 단가 식 복원 — 컬럼이 있으면 DB 값, 없으면 로컬 백업.
       컬럼을 나중에 만들어도 로컬 백업의 식(합계가 unit_price 와 같을 때)을 DB로 옮긴다. */
    exprLocal = exprLocalLoad();
    const migrateExpr = [];
    state.rows.forEach(function (row) {
      const dbExpr = row.unit_price_expr || '';
      const localExpr = (typeof exprLocal[row.id] === 'string') ? exprLocal[row.id] : '';
      const lp = parseUnitExpr(localExpr);
      let chosen = '';
      if (state.hasExprCol) {
        const dp = parseUnitExpr(dbExpr);
        if (dp.isMulti) chosen = dp.expr;
        else if (lp.isMulti && lp.sum === Number(row.unit_price || 0)) {
          chosen = lp.expr;
          migrateExpr.push({ id: row.id, expr: chosen });
        }
      } else if (lp.isMulti && lp.sum === Number(row.unit_price || 0)) {
        chosen = lp.expr;
      }
      row.unit_price_expr = chosen || null;
      if (chosen) exprLocal[row.id] = chosen; else delete exprLocal[row.id];
    });
    exprLocalSave();
    if (migrateExpr.length) {
      (async function () {
        for (let i = 0; i < migrateExpr.length; i++) {
          try { await state.sb.from('remittances').update({ unit_price_expr: migrateExpr[i].expr }).eq('id', migrateExpr[i].id); } catch (e) {}
        }
      })();
    }
    state.deds = (rd && !rd.error) ? (rd.data || []).map(normalizeDed) : [];
    state.sel.clear();
    state.dsel.clear();

    state.settings = {};
    R_TABS.forEach(function (t) { settingsFor(t.key); });
    if (rs && !rs.error) {
      (rs.data || []).forEach(function (s) {
        if (!s || !s.tab) return;
        const cur = settingsFor(s.tab);
        R_RATE_FIELDS.forEach(function (f) { if (typeof s[f] === 'string') cur[f] = s[f]; });
      });
    }
    sortRows();
    renderAll();
    markSaved();
  }

  function renderError() {
    const msg = state.error || '';
    const missing = !msg || /does not exist|42P01|Could not find the table|schema cache|relation/i.test(msg);
    const text = missing ? R_MISSING : ('현지송금 내역을 불러오지 못했습니다 · ' + esc(msg));
    const tbody = $('#rRows');
    if (tbody) {
      tbody.innerHTML = '<tr><td colspan="14">' +
        '<div class="xempty"><h3>현지송금 내역을 열 수 없습니다</h3><p>' + text + '</p></div></td></tr>';
    }
    const tf = $('#rFoot'); if (tf) tf.innerHTML = '';
    const stat = $('#rStat');
    if (stat) stat.innerHTML = '<span class="xcstat__warn">현지송금 표를 사용할 수 없습니다</span><span class="xcstat__spacer"></span><span>다른 관리자 페이지는 그대로 사용할 수 있습니다</span>';
  }

  function renderTabs() {
    const el = $('#rTabs');
    if (!el) return;
    el.innerHTML = R_TABS.map(function (t) {
      const n = state.rows.filter(function (r) { return r.tab === t.key; }).length;
      const on = state.tab === t.key;
      return '<button class="xtab' + (on ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" data-tab="' + t.key + '">' + esc(t.label) + ' <b>' + n + '</b></button>';
    }).join('');
  }

  function renderRates() {
    const s = settingsFor(state.tab);
    $$('#rRates input[data-rate]').forEach(function (inp) {
      const f = inp.dataset.rate;
      inp.value = s[f] == null ? '' : String(s[f]);
      inp.dataset.prev = inp.value;
    });
  }

  function renderAll() {
    renderTabs();
    renderRows();
    renderFoot();
    renderRates();
  }

  function renderRows() {
    if (state.error) { renderError(); return; }
    const rows = tabRows();
    const tbody = $('#rRows');
    if (!tbody) return;
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="14" style="text-align:center;padding:30px;color:#6f7a74">' +
        '아직 이 탭의 현지송금 내역이 없습니다. <b>+ 행 추가</b>나 엑셀 붙여넣기(Ctrl+V)로 첫 줄을 적어 보세요.' +
        '</td></tr>';
      return;
    }
    /* 삭제·탭 전환으로 사라진 id 는 선택에서 빼 둔다 */
    const live = {};
    rows.forEach(function (r) { live[r.id] = 1; });
    Array.from(state.sel).forEach(function (id) { if (!live[id]) state.sel.delete(id); });
    let html = '', n = 0;
    rows.forEach(function (r) { n += 1; html += rRowHtml(r, n); });
    tbody.innerHTML = html;
    rAutoSizeAll();
  }

  function rInput(col, value, o) {
    const opt = o || {};
    return '<td class="' + (opt.td || '') + '">' +
      '<input class="cellin' + (opt.cls ? ' ' + opt.cls : '') + '" data-c="' + col + '" type="text" autocomplete="off" spellcheck="false"' +
      (opt.inputmode ? ' inputmode="' + opt.inputmode + '"' : '') +
      (opt.maxlength ? ' maxlength="' + opt.maxlength + '"' : '') +
      (opt.expr ? ' data-expr="' + esc(opt.expr) + '"' : '') +
      ' value="' + esc(value) + '" aria-label="' + esc(opt.label || col) + '"' +
      (opt.placeholder ? ' placeholder="' + esc(opt.placeholder) + '"' : '') +
      (opt.title ? ' title="' + esc(opt.title) + '"' : '') +
      '>' +
      '</td>';
  }

  /* 단가 칸에 보여 줄 값 — 다일(+)이면 합산 금액을 보여 주고 식은 data-expr 에 둔다 */
  function rUnitCell(r) {
    const info = rowUnitInfo(r);
    if (info.isMulti) {
      const warn = Number(r.nights) > 0 && info.parts.length !== Number(r.nights);
      const title = warn
        ? ('단가 ' + info.parts.length + '개 ≠ 박수 ' + Number(r.nights))
        : unitExprTitle(info.parts);
      return rInput('unit_price', info.sum ? won(info.sum) : '', {
        td: 'xnum' + (warn ? ' rexpr-warn' : ''), inputmode: 'text', maxlength: 120,
        label: '단가', title: title, expr: info.expr
      });
    }
    return rInput('unit_price', r.unit_price ? won(r.unit_price) : '', {
      td: 'xnum', inputmode: 'text', maxlength: 120, label: '단가'
    });
  }

  function rRowHtml(r, n) {
    const tv = travelShow(r), tt = totalShow(r);
    const on = state.sel.has(r.id);
    return '<tr data-rid="' + esc(r.id) + '"' + (on ? ' class="rsel"' : '') + '>' +
      '<th class="xgutter"><label class="rchk" title="이 행 선택">' +
        '<input type="checkbox" class="rchk__in" data-rchk="' + esc(r.id) + '"' + (on ? ' checked' : '') + ' aria-label="' + n + '번 행 선택">' +
        '<span class="rownum">' + n + '</span></label></th>' +
      rInput('depart_date', fmtCellDate(r.depart_date), { td: 'xdate', inputmode: 'numeric', maxlength: 10, label: '출발일', placeholder: 'YY.MM.DD', title: fmtLongDate(r.depart_date) }) +
      rInput('agency', r.agency, { maxlength: 120, label: '여행사' }) +
      rInput('leader', r.leader, { td: 'xleader', maxlength: 120, label: '대표자' }) +
      rInput('pax', r.pax ? String(r.pax) : '', { td: 'xpax xpax--direct xctr', inputmode: 'numeric', maxlength: 3, label: '인원' }) +
      rInput('nights', r.nights ? String(r.nights) : '', { td: 'xctr', inputmode: 'numeric', maxlength: 3, label: '박수' }) +
      rUnitCell(r) +
      '<td class="xcalc" data-calc="travel">' + (tv ? '<strong>' + tv + '</strong>' : '') + '</td>' +
      rInput('extra_single', r.extra_single ? won(r.extra_single) : '', { td: 'xnum', inputmode: 'numeric', maxlength: 12, label: '추가싱글룸' }) +
      rInput('massage', r.massage ? won(r.massage) : '', { td: 'xnum', inputmode: 'numeric', maxlength: 12, label: '맛사지' }) +
      rInput('dinner', r.dinner ? won(r.dinner) : '', { td: 'xnum', inputmode: 'numeric', maxlength: 12, label: '도착일석식' }) +
      '<td class="xcalc" data-calc="total">' + (tt ? '<strong>' + tt + '</strong>' : '') + '</td>' +
      '<td class="xmemo"><textarea class="cellin" data-c="note" rows="1" maxlength="2000" spellcheck="false" aria-label="비고">' + esc(r.note) + '</textarea></td>' +
      '<td class="xact"><button class="xact__btn" type="button" tabindex="-1" data-rmenu="' + esc(r.id) + '" aria-label="현지송금 행 메뉴">⋯</button></td>' +
      '</tr>';
  }

  /* ---------------- 하단 정산 요약 (tfoot) ---------------- */
  function renderFoot() {
    const tf = $('#rFoot');
    if (!tf) return;
    const deds = tabDeds();
    /* 사라진 공제 id 는 선택에서 뺀다 */
    const liveD = {};
    deds.forEach(function (d) { liveD[d.id] = 1; });
    Array.from(state.dsel).forEach(function (id) { if (!liveD[id]) state.dsel.delete(id); });
    let html = '';
    html += '<tr class="rsum">' +
      '<td colspan="11" class="rsum__label" id="rGrandLabel">합계 총액</td>' +
      '<td class="rsum__val" id="rGrandTotal">0</td>' +
      '<td colspan="2" class="rsum__pad"></td></tr>';
    deds.forEach(function (d) {
      const don = state.dsel.has(d.id);
      html += '<tr class="rded" data-did="' + esc(d.id) + '">' +
        '<td colspan="9" class="rded__pad"><input type="checkbox" class="rchk__in" data-dchk="' + esc(d.id) + '"' + (don ? ' checked' : '') + ' aria-label="공제 항목 선택" title="이 공제 항목 포함"></td>' +
        '<td colspan="2" class="rded__label"><input class="cellin dedin" data-dc="label" type="text" autocomplete="off" spellcheck="false" maxlength="120" value="' + esc(d.label) + '" placeholder="공제 항목 (예: 브로셔제작)" aria-label="공제 항목"></td>' +
        '<td class="rded__amt"><input class="cellin dedin" data-dc="amount" type="text" inputmode="numeric" autocomplete="off" value="' + (d.amount ? won(d.amount) : '') + '" placeholder="0" aria-label="공제 금액"></td>' +
        '<td colspan="2" class="rded__act"><button type="button" class="xact__btn" tabindex="-1" data-ddel="' + esc(d.id) + '" title="이 공제 항목 삭제" aria-label="공제 항목 삭제">✕</button></td></tr>';
    });
    html += '<tr class="radd">' +
      '<td colspan="10" class="radd__pad"></td>' +
      '<td colspan="2" class="radd__cell"><button type="button" class="rdadd__btn" id="rAddDed">＋ 공제 추가</button></td>' +
      '<td colspan="2" class="radd__pad"></td></tr>';
    html += '<tr class="rremit">' +
      '<td colspan="9" class="rremit__pad"></td>' +
      '<td colspan="2" class="rremit__label">송금비용</td>' +
      '<td class="rremit__val" id="rRemitVal">0</td>' +
      '<td colspan="2" class="rremit__pad"></td></tr>';
    tf.innerHTML = html;
    updateSummary();
  }

  /* 체크 규칙
     · 행을 1개라도 체크하면 그 행들만 대상으로 합계 총액을 계산하고,
       공제도 체크된 공제 항목만 차감한다(공제를 안 체크하면 공제 0).
     · 아무것도 체크하지 않았으면 전체 행 + 전체 공제.
     · 행 없이 공제만 체크한 경우에는 전체 행 + 체크된 공제. */
  function pickedRowIds() {
    return $$('#rRows tr[data-rid]').filter(function (tr) { return state.sel.has(tr.dataset.rid); })
      .map(function (tr) { return tr.dataset.rid; });
  }
  function selRowTrs() {
    const trs = $$('#rRows tr[data-rid]');
    const picked = trs.filter(function (tr) { return state.sel.has(tr.dataset.rid); });
    return picked.length ? picked : trs;
  }
  function selDedTrs() {
    const trs = $$('#rFoot tr[data-did]');
    const picked = trs.filter(function (tr) { return state.dsel.has(tr.dataset.did); });
    const anyRowPicked = pickedRowIds().length > 0;
    if (!anyRowPicked && !picked.length) return trs;
    return picked;
  }
  function domGrandTotal() {
    let s = 0;
    selRowTrs().forEach(function (tr) {
      const td = tr.querySelector('td[data-calc="total"]');
      if (td && td.textContent) s += num(td.textContent);
    });
    return s;
  }
  function domDedSum() {
    let s = 0;
    selDedTrs().forEach(function (tr) {
      const el = tr.querySelector('.dedin[data-dc="amount"]');
      if (el) s += num(digits(el.value));
    });
    return s;
  }
  function syncCheckAll() {
    const el = $('#rCheckAll');
    if (!el) return;
    const rows = tabRows();
    const n = rows.filter(function (r) { return state.sel.has(r.id); }).length;
    el.checked = rows.length > 0 && n === rows.length;
    el.indeterminate = n > 0 && n < rows.length;
  }
  function updateSummary() {
    const gt = domGrandTotal();
    const ds = domDedSum();
    const remit = gt - ds;
    const gEl = $('#rGrandTotal'); if (gEl) gEl.textContent = won(gt);
    const rEl = $('#rRemitVal'); if (rEl) rEl.textContent = won(remit);
    const picked = pickedRowIds().length;
    const gLbl = $('#rGrandLabel');
    if (gLbl) gLbl.textContent = picked ? '선택 ' + picked + '건 합계 총액' : '합계 총액';
    syncCheckAll();
    updateStat(gt, ds, remit);
  }
  function updateStat(gt, ds, remit) {
    const el = $('#rStat');
    if (!el) return;
    const n = tabRows().length;
    const picked = pickedRowIds().length;
    el.innerHTML = '현지송금 <b>' + n + '</b>건' +
      (picked ? ' · 선택 <b>' + picked + '</b>건 기준' : '') +
      ' · 합계 총액 <b>' + won(gt) + '</b>' +
      ' · 공제 <b>' + won(ds) + '</b>' +
      ' · 송금비용 <b style="color:#dc2626">' + won(remit) + '</b>' +
      '<span class="xcstat__spacer"></span>' +
      '<span class="xcstat__hint"><kbd>Tab</kbd> 옆 칸 · <kbd>Enter</kbd> 아래 칸 · <kbd>Shift</kbd>·<kbd>Alt</kbd>+<kbd>Enter</kbd> 비고 줄바꿈 · <kbd>Esc</kbd> 입력 취소</span>';
  }

  function rAutoSize(ta) {
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = Math.min(190, Math.max(32, ta.scrollHeight)) + 'px';
  }
  function rAutoSizeAll() {
    $$('#rRows td.xmemo textarea').forEach(rAutoSize);
  }

  /* 단가 칸에서 계산에 쓸 원문 — 다일(+)이면 blur 표시(합산 금액) 대신 data-expr 식을 쓴다 */
  function unitRawOf(tr) {
    const el = tr ? tr.querySelector('.cellin[data-c="unit_price"]') : null;
    if (!el) return '';
    const ex = el.dataset.expr || '';
    if (ex) {
      const ep = parseUnitExpr(ex);
      if (ep.isMulti && el.value === (ep.sum ? won(ep.sum) : '')) return ex;
    }
    return el.value;
  }
  function updateUnitMark(tr, up, nights) {
    const el = tr ? tr.querySelector('.cellin[data-c="unit_price"]') : null;
    if (!el) return;
    const td = el.closest('td');
    const warn = !!(up && up.isMulti && nights > 0 && up.parts.length !== nights);
    if (td) td.classList.toggle('rexpr-warn', warn);
    const title = warn
      ? ('단가 ' + up.parts.length + '개 ≠ 박수 ' + nights)
      : (up && up.isMulti ? unitExprTitle(up.parts) : '');
    el.title = title;
    if (td) td.title = title;
  }

  /* 줄마다 지금 입력칸에 적힌 숫자로 입금가·합계를 다시 계산한다 */
  function recalcRow(tr) {
    if (!tr) return { travel: 0, total: 0 };
    const gv = function (col) {
      const el = tr.querySelector('.cellin[data-c="' + col + '"]');
      return el ? el.value : '';
    };
    const pax = digits(gv('pax')) ? Number(digits(gv('pax'))) : 0;
    const nights = digits(gv('nights')) ? Number(digits(gv('nights'))) : 0;
    const up = parseUnitExpr(unitRawOf(tr));
    const unit = up.sum;
    const ex = num(digits(gv('extra_single')));
    const ma = num(digits(gv('massage')));
    const dn = num(digits(gv('dinner')));
    const travel = up.isMulti ? (pax * unit) : (pax * nights * unit);
    const showTravel = up.isMulti ? (pax > 0 && unit > 0) : (pax > 0 && nights > 0 && unit > 0);
    const total = travel + ex + ma + dn;
    const tdT = tr.querySelector('td[data-calc="travel"]');
    const tdS = tr.querySelector('td[data-calc="total"]');
    if (tdT) tdT.innerHTML = showTravel ? '<strong>' + won(travel) + '</strong>' : '';
    if (tdS) tdS.innerHTML = total ? '<strong>' + won(total) + '</strong>' : '';
    updateUnitMark(tr, up, nights);
    return { travel: travel, total: total };
  }

  /* ---------------- 셀 저장 ---------------- */
  const rQueues = new Map();
  function queuePatch(id, patch) {
    const item = rQueues.get(id) || { data: {}, busy: false };
    Object.assign(item.data, patch);
    rQueues.set(id, item);
    if (!item.busy) runQueue(id);
  }
  async function runQueue(id) {
    const item = rQueues.get(id);
    if (!item || item.busy) return;
    item.busy = true;
    markSaving();
    while (Object.keys(item.data).length) {
      const data = item.data;
      item.data = {};
      let res = await state.sb.from('remittances').update(data).eq('id', id);
      if (res.error && /JWT|token|401/i.test(String(res.error.message || '') + ' ' + String(res.error.code || ''))) {
        try { await state.sb.auth.refreshSession(); } catch (e) {}
        res = await state.sb.from('remittances').update(data).eq('id', id);
      }
      if (res.error) {
        toast('현지송금 내역을 저장하지 못했습니다: ' + res.error.message, true);
        markError();
        Object.assign(item.data, data, item.data);
        break;
      }
    }
    item.busy = false;
    if (!Object.keys(item.data).length) markSaved();
  }

  const dQueues = new Map();
  function queueDedPatch(id, patch) {
    const item = dQueues.get(id) || { data: {}, busy: false };
    Object.assign(item.data, patch);
    dQueues.set(id, item);
    if (!item.busy) runDedQueue(id);
  }
  async function runDedQueue(id) {
    const item = dQueues.get(id);
    if (!item || item.busy) return;
    item.busy = true;
    markSaving();
    while (Object.keys(item.data).length) {
      const data = item.data;
      item.data = {};
      let res = await state.sb.from('remittance_deductions').update(data).eq('id', id);
      if (res.error && /JWT|token|401/i.test(String(res.error.message || '') + ' ' + String(res.error.code || ''))) {
        try { await state.sb.auth.refreshSession(); } catch (e) {}
        res = await state.sb.from('remittance_deductions').update(data).eq('id', id);
      }
      if (res.error) {
        toast('공제 항목을 저장하지 못했습니다: ' + res.error.message, true);
        markError();
        Object.assign(item.data, data, item.data);
        break;
      }
    }
    item.busy = false;
    if (!Object.keys(item.data).length) markSaved();
  }

  function rFieldValue(row, col) {
    if (col === 'depart_date') return row.depart_date || '';
    if (col === 'pax' || col === 'nights') return row[col] == null ? '' : String(row[col]);
    if (col === 'unit_price') return row.unit_price_expr ? row.unit_price_expr : String(row.unit_price || 0);
    if (R_MONEY_COLS[col]) return String(row[col] || 0);
    return row[col] == null ? '' : String(row[col]);
  }

  function rCommit(el) {
    const td = el.closest('td');
    const tr = el.closest('tr');
    if (!td || !tr || !tr.dataset.rid) return;
    const row = rFind(tr.dataset.rid);
    if (!row) return;
    const col = el.dataset.c;
    const prev = el.dataset.prev != null ? el.dataset.prev : rFieldValue(row, col);
    const patch = {};
    let next = '';

    if (col === 'depart_date') {
      const iso = parseDateFlexible(el.value);
      if (iso === undefined) {
        toast('날짜를 알아보지 못했습니다 · 예) 261205 / 2026-12-05 / 12.05', true);
        el.value = fmtCellDate(row.depart_date);
        return;
      }
      const dbv = iso || null;
      next = fmtCellDate(iso);
      el.value = next;
      td.title = fmtLongDate(iso);
      if (dbv !== (row.depart_date || null)) {
        patch.depart_date = dbv; row.depart_date = dbv;
        state.dirtySort = true;
      }
    } else if (R_INT_COLS[col]) {
      const v = intOf(el.value);
      const dbv = v ? v : null;
      next = dbv == null ? '' : String(dbv);
      el.value = next;
      if (dbv !== (row[col] == null ? null : Number(row[col]))) { patch[col] = dbv; row[col] = dbv; }
    } else if (col === 'unit_price') {
      /* unitRawOf — 한 번 저장한 뒤 blur 표시(360,000)를 다시 저장해도 식이 지워지지 않게 */
      const up = parseUnitExpr(unitRawOf(tr));
      const sum = up.sum;
      const expr = up.isMulti ? up.expr : '';
      const prevSum = Number(row.unit_price || 0);
      const prevExpr = row.unit_price_expr || '';
      next = expr || String(sum);
      el.value = sum ? won(sum) : '';
      el.dataset.expr = expr;
      row.unit_price = sum;
      row.unit_price_expr = expr || null;
      if (sum !== prevSum) patch.unit_price = sum;
      if (state.hasExprCol && expr !== prevExpr) patch.unit_price_expr = expr || null;
      if (expr !== (exprLocal[row.id] || '')) setLocalExpr(row.id, expr);
    } else if (R_MONEY_COLS[col]) {
      const v = num(digits(el.value));
      next = String(v);
      el.value = v ? won(v) : '';
      if (v !== Number(row[col] || 0)) { patch[col] = v; row[col] = v; }
    } else {
      const v = String(el.value || '').trim();
      next = v;
      el.value = v;
      if (v !== (row[col] == null ? '' : String(row[col]))) { patch[col] = v; row[col] = v; }
      if (el.tagName === 'TEXTAREA') rAutoSize(el);
    }
    el.dataset.prev = next;

    recalcRow(tr);
    updateSummary();

    if (!Object.keys(patch).length) return;
    queuePatch(row.id, patch);
  }

  function dCommit(el) {
    const tr = el.closest('tr[data-did]');
    if (!tr) return;
    const d = dFind(tr.dataset.did);
    if (!d) return;
    const f = el.dataset.dc;
    const prev = el.dataset.prev != null ? el.dataset.prev : (f === 'amount' ? String(d.amount || 0) : d.label);
    const patch = {};
    let next = '';
    if (f === 'amount') {
      const v = num(digits(el.value));
      next = String(v);
      el.value = v ? won(v) : '';
      if (v !== Number(d.amount || 0)) { patch.amount = v; d.amount = v; }
    } else {
      const v = String(el.value || '').trim();
      next = v;
      el.value = v;
      if (v !== (d.label || '')) { patch.label = v; d.label = v; }
    }
    el.dataset.prev = next;
    updateSummary();
    if (!Object.keys(patch).length) return;
    queueDedPatch(d.id, patch);
  }

  /* ---------------- 셀 이동 ---------------- */
  function rTrs() { return $$('#rRows tr[data-rid]'); }
  function rFocus(tr, col, atEnd) {
    if (!tr) return;
    const el = tr.querySelector('.cellin[data-c="' + col + '"]');
    if (!el) return;
    el.focus();
    if (el.tagName === 'TEXTAREA') { const l = el.value.length; try { el.setSelectionRange(l, l); } catch (e) {} }
    else if (atEnd) { const l = el.value.length; try { el.setSelectionRange(l, l); } catch (e) {} }
    else { try { el.select(); } catch (e) {} }
  }
  function rMove(el, dir) {
    const tr = el.closest('tr');
    const col = el.dataset.c;
    const list = rTrs();
    const i = list.indexOf(tr);
    const next = list[i + dir];
    if (!next) return false;
    rFocus(next, col);
    return true;
  }
  function rNextCell(el) {
    const td = el.closest('td');
    const tr = el.closest('tr');
    if (!td || !tr) return;
    let d = td.nextElementSibling;
    while (d) {
      const f = d.querySelector ? d.querySelector('.cellin') : null;
      if (f) { f.focus(); try { f.select(); } catch (e) {} return; }
      d = d.nextElementSibling;
    }
    const list = rTrs();
    const i = list.indexOf(tr);
    if (i >= 0 && list[i + 1]) rFocus(list[i + 1], 'depart_date');
  }
  function rNeighbor(el, dir) {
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

  /* 방향키 — 상담관리·메모장 표와 같은 규칙 */
  function caretAtEdge(el, dir) {
    const len = (el.value || '').length;
    let s = 0, e2 = len;
    try { s = el.selectionStart; e2 = el.selectionEnd; } catch (err) { return true; }
    if (s == null || e2 == null) return true;
    if (s === 0 && e2 === len) return true;
    return dir < 0 ? (s === 0 && e2 === 0) : (s === len && e2 === len);
  }
  function textareaAtEdge(el, side) {
    const v = el.value || '';
    let s = 0, e2 = v.length;
    try { s = el.selectionStart; e2 = el.selectionEnd; } catch (err) { return true; }
    if (s == null || e2 == null) return true;
    if (s === 0 && e2 === v.length) return true;
    if (side === 'start') return s === 0 || v.lastIndexOf('\n', s - 1) === -1;
    return e2 === v.length || v.indexOf('\n', e2) === -1;
  }
  function arrowKeys(el, e, goV, goH) {
    const key = e.key;
    const vertical = key === 'ArrowUp' || key === 'ArrowDown';
    if (!vertical && key !== 'ArrowLeft' && key !== 'ArrowRight') return false;
    if (e.altKey || e.ctrlKey || e.metaKey) return false;
    const dir = (key === 'ArrowUp' || key === 'ArrowLeft') ? -1 : 1;
    const tag = el.tagName;
    if (tag === 'TEXTAREA') {
      if (vertical) {
        if (!textareaAtEdge(el, key === 'ArrowUp' ? 'start' : 'end')) return false;
      } else if (!caretAtEdge(el, dir)) return false;
      e.preventDefault();
      (vertical ? goV : goH)(el, dir);
      return true;
    }
    if (vertical) { e.preventDefault(); goV(el, dir); return true; }
    if (!caretAtEdge(el, dir)) return false;
    e.preventDefault();
    goH(el, dir);
    return true;
  }

  /* ---------------- 행 추가·삭제·재정렬 ---------------- */
  async function addRow() {
    if (state.adding) return;
    state.adding = true;
    const btn = $('#rNewBtn');
    busy(btn, true, '추가 중…');
    try {
      const res = await state.sb.from('remittances').insert({ tab: state.tab }).select().single();
      if (res.error) {
        const missing = /does not exist|42P01|Could not find the table|schema cache/i.test(String(res.error.message || ''));
        toast(missing ? R_MISSING : ('행을 추가하지 못했습니다: ' + res.error.message), true);
        return;
      }
      const row = normalizeRow(res.data);
      state.rows.push(row);
      sortRows();
      renderAll();
      const tr = $('#rRows tr[data-rid="' + row.id + '"]');
      if (tr) { tr.scrollIntoView({ block: 'nearest' }); rFocus(tr, 'depart_date'); }
      markSaved();
      toast('행을 추가했습니다 · 출발일부터 적어 주세요');
    } finally {
      state.adding = false;
      busy(btn, false);
    }
  }

  async function deleteRow(row) {
    const label = [rLabelOf(row)].filter(Boolean).join(' · ') || '내용 없음';
    if (!window.confirm('이 현지송금 행을 삭제할까요?\n\n' + label + '\n\n삭제하면 되돌릴 수 없습니다.')) return;
    const res = await state.sb.from('remittances').delete().eq('id', row.id);
    if (res.error) { toast('삭제하지 못했습니다: ' + res.error.message, true); return; }
    state.rows = state.rows.filter(function (r) { return r.id !== row.id; });
    if (exprLocal[row.id]) setLocalExpr(row.id, '');
    renderAll();
    toast('행을 삭제했습니다');
  }
  function rLabelOf(r) {
    const parts = [];
    if (r.depart_date) parts.push(fmtCellDate(r.depart_date));
    if (r.agency) parts.push(r.agency);
    if (r.leader) parts.push(r.leader);
    return parts.join(' ');
  }

  function resortNow() {
    state.dirtySort = false;
    sortRows();
    renderRows();
    renderFoot();
  }

  /* ---------------- 공제 항목 추가·삭제 ---------------- */
  async function addDed() {
    if (state.dedAdding) return;
    state.dedAdding = true;
    try {
      const list = tabDeds();
      let maxOrder = 0;
      list.forEach(function (d) { if (d.sort_order > maxOrder) maxOrder = d.sort_order; });
      const res = await state.sb.from('remittance_deductions')
        .insert({ tab: state.tab, label: '', amount: 0, sort_order: maxOrder + 1 })
        .select().single();
      if (res.error) { toast('공제 항목을 추가하지 못했습니다: ' + res.error.message, true); return; }
      const d = normalizeDed(res.data);
      state.deds.push(d);
      renderFoot();
      const tr = $('#rFoot tr[data-did="' + d.id + '"]');
      if (tr) {
        const inp = tr.querySelector('.dedin[data-dc="label"]');
        if (inp) inp.focus();
      }
      markSaved();
      toast('공제 항목을 추가했습니다 · 항목명부터 적어 주세요');
    } finally {
      state.dedAdding = false;
    }
  }

  async function deleteDed(d) {
    const label = (d.label || '이름 없는 공제') + (d.amount ? ' · ' + won(d.amount) + '원' : '');
    if (!window.confirm('이 공제 항목을 삭제할까요?\n\n' + label)) return;
    const res = await state.sb.from('remittance_deductions').delete().eq('id', d.id);
    if (res.error) { toast('공제 항목을 삭제하지 못했습니다: ' + res.error.message, true); return; }
    state.deds = state.deds.filter(function (x) { return x.id !== d.id; });
    renderFoot();
    toast('공제 항목을 삭제했습니다');
  }

  /* ---------------- 행 메뉴 ---------------- */
  function closeRMenu() {
    const m = $('#rMenu');
    if (!m) return;
    m.hidden = true;
    m.innerHTML = '';
    state.menuId = null;
  }
  function openRMenu(id, anchor) {
    const row = rFind(id);
    if (!row) return;
    state.menuId = id;
    const m = $('#rMenu');
    const title = rLabelOf(row) || '현지송금 행';
    let html = '<div class="xmenu__title">' + esc(title) + '</div>';
    html += '<button type="button" class="is-danger" data-rdel="1">이 행 삭제</button>';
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

  /* ---------------- 붙여넣기 (Ctrl+V) ----------------
     엑셀 12칸 순서 그대로 매핑한다: 출발일 여행사 대표자 인원 박수 단가
     [입금가] 추가싱글룸 맛사지 도착일석식 [합계] 비고
     대괄호의 자동 계산 열은 null 로 두어 값을 덮어쓰지 않고 건너뛴 뒤 다시 계산한다. */
  function rPasteValue(col, raw) {
    const text = String(raw == null ? '' : raw).trim();
    if (col === 'depart_date') {
      const iso = parseDateFlexible(text);
      if (iso === undefined) return null;
      const p = {}; p.depart_date = iso || null; return p;
    }
    if (R_INT_COLS[col]) {
      const d = digits(text);
      const p = {}; p[col] = d ? Math.min(999, Number(d)) : null; return p;
    }
    if (col === 'unit_price') {
      /* 110,000+120,000 처럼 '+'가 들어 있는 붙여넣기 → 합산 단가 모드 */
      if (text.indexOf('+') >= 0) {
        const up = parseUnitExpr(text);
        return { unit_price: up.sum, unit_price_expr: up.isMulti ? up.expr : null };
      }
      const s0 = text.replace(/[원,₩\s]/g, '');
      return { unit_price: (s0 === '' || s0 === '-' || s0 === '−') ? 0 : num(digits(s0)), unit_price_expr: null };
    }
    if (R_MONEY_COLS[col]) {
      const s = text.replace(/[원,₩\s]/g, '');
      const p = {}; p[col] = (s === '' || s === '-' || s === '−') ? 0 : num(digits(s)); return p;
    }
    const p = {}; p[col] = text; return p;
  }

  async function rPasteBlock(el, text) {
    const tr0 = el.closest('tr');
    const td0 = el.closest('td');
    const list = rTrs();
    const startRow = list.indexOf(tr0);
    if (startRow < 0 || !td0) return;
    let startCol = Array.prototype.indexOf.call(tr0.children, td0) - 1; /* 0 = 거터 */
    if (startCol < 0 || startCol >= R_PASTE_COLS.length) return;

    const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    if (!lines.length) return;
    const matrix = lines.map(function (l) { return l.split('\t'); });

    const stats = { cells: 0, rows: 0, skipped: 0, bad: 0 };
    function build(cells, into) {
      cells.forEach(function (raw, ci) {
        const idx = startCol + ci;
        if (idx >= R_PASTE_COLS.length) { stats.skipped += 1; return; }
        const col = R_PASTE_COLS[idx];
        if (!col) { stats.skipped += 1; return; }
        const val = String(raw == null ? '' : raw).trim();
        if (!val) return;
        const p = rPasteValue(col, val);
        if (!p) { stats.bad += 1; return; }
        Object.assign(into, p);
        stats.cells += 1;
      });
    }

    const targets = list.slice(startRow).map(function (tr) { return rFind(tr.dataset.rid); }).filter(Boolean);
    markSaving();
    let failed = 0;

    const exist = Math.min(matrix.length, targets.length);
    for (let i = 0; i < exist; i++) {
      const row = targets[i];
      const rawPatch = {};
      build(matrix[i], rawPatch);
      if (!Object.keys(rawPatch).length) continue;
      const hasEx = Object.prototype.hasOwnProperty.call(rawPatch, 'unit_price_expr');
      const exVal = hasEx ? (rawPatch.unit_price_expr || null) : null;
      const patch = Object.assign({}, rawPatch);
      if (hasEx && !state.hasExprCol) delete patch.unit_price_expr;
      if (!Object.keys(patch).length) continue;
      const res = await state.sb.from('remittances').update(patch).eq('id', row.id);
      if (res.error) { failed += 1; continue; }
      Object.keys(patch).forEach(function (k) { row[k] = patch[k]; });
      if (hasEx) {
        row.unit_price_expr = exVal;
        setLocalExpr(row.id, exVal || '');
      }
      stats.rows += 1;
    }

    const rest = matrix.slice(exist);
    if (rest.length) {
      const insertExprs = [];
      const payloads = rest.map(function (cells) {
        const rawPatch = { tab: state.tab };
        build(cells, rawPatch);
        const hasEx = Object.prototype.hasOwnProperty.call(rawPatch, 'unit_price_expr');
        const exVal = hasEx ? (rawPatch.unit_price_expr || null) : null;
        const p = Object.assign({}, rawPatch);
        if (hasEx && !state.hasExprCol) delete p.unit_price_expr;
        insertExprs.push(hasEx ? exVal : undefined);
        return p;
      });
      const res = await state.sb.from('remittances').insert(payloads).select();
      if (res.error) {
        failed += payloads.length;
        toast('붙여넣은 줄을 저장하지 못했습니다: ' + res.error.message, true);
      } else {
        (res.data || []).forEach(function (r, idx) {
          const row = normalizeRow(r);
          const ex = insertExprs[idx];
          if (ex !== undefined) {
            row.unit_price_expr = state.hasExprCol ? row.unit_price_expr : (ex || null);
            setLocalExpr(row.id, ex || '');
          }
          state.rows.push(row);
        });
        stats.rows += (res.data || []).length;
      }
    }

    sortRows();
    renderAll();

    if (stats.rows) {
      markSaved();
      let msg = stats.rows + '줄 · ' + stats.cells + '칸을 붙여넣었습니다';
      if (stats.skipped) msg += ' (자동 계산 ' + stats.skipped + '칸은 건너뜀)';
      if (stats.bad) msg += ' · 형식을 알아보지 못한 ' + stats.bad + '칸은 그대로 둠';
      toast(msg, false);
    } else if (!failed) {
      markSaved();
      toast('붙여넣을 값이 없습니다', true);
    }
    if (failed) { markError(); toast(failed + '줄은 저장하지 못했습니다', true); }
  }

  /* ---------------- 기준 단가 배지 저장 ---------------- */
  async function commitRate(inp) {
    const field = inp.dataset.rate;
    if (!field) return;
    const cur = settingsFor(state.tab);
    const val = String(inp.value || '').trim();
    if (val === String(cur[field] == null ? '' : cur[field])) { inp.value = val; return; }
    const prev = cur[field];
    cur[field] = val;
    inp.value = val;
    inp.dataset.prev = val;
    markSaving();
    const payload = { tab: state.tab };
    R_RATE_FIELDS.forEach(function (f) { payload[f] = cur[f] == null ? '' : String(cur[f]); });
    const res = await state.sb.from('remittance_settings').upsert(payload, { onConflict: 'tab' });
    if (res.error) {
      cur[field] = prev;
      inp.value = prev;
      toast('기준 단가를 저장하지 못했습니다: ' + res.error.message, true);
      markError();
      return;
    }
    markSaved();
  }

  /* =============================================================
     📥 엑셀 저장 — 지금 탭의 현지송금 내역 전체를 CSV 로
     -------------------------------------------------------------
     · UTF-8 BOM(\uFEFF) 을 붙여 엑셀에서 한글이 깨지지 않는다.
     · 숫자는 콤마 없이 내보내 엑셀이 숫자로 알아보게 한다.
     · 표 아래에 합계 총액 · 공제 항목 · 송금비용을 그림과 같은 자리에 잇는다.
     ============================================================= */
  function csvCell(v) {
    const s = v == null ? '' : String(v);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function downloadCsv(filename, lines) {
    const text = '\uFEFF' + lines.join('\r\n') + '\r\n';
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      try { document.body.removeChild(a); } catch (e) {}
      URL.revokeObjectURL(url);
    }, 1500);
  }
  function stampToday() { return todayKST().replace(/-/g, ''); }
  function tabLabelOf(key) {
    for (let i = 0; i < R_TABS.length; i++) if (R_TABS[i].key === key) return R_TABS[i].label;
    return key;
  }

  function exportRemit() {
    if (!state.loaded) { toast('현지송금 내역을 아직 불러오지 못했습니다', true); return; }
    const rows = tabRows();
    const deds = tabDeds();
    if (!rows.length && !deds.length) { toast('내려받을 현지송금 내역이 없습니다', true); return; }
    const head = ['출발일', '여행사', '대표자', '인원', '박수', '단가', '입금가', '추가싱글룸', '맛사지', '도착일석식', '합계', '비고'];
    const lines = [head.map(csvCell).join(',')];
    let grand = 0, dedSum = 0;
    rows.forEach(function (r) {
      const travel = travelOf(r), total = totalOf(r);
      const uinfo = rowUnitInfo(r);
      const unitOut = uinfo.isMulti ? uinfo.expr : (r.unit_price || 0);
      grand += total;
      lines.push([
        r.depart_date || '', r.agency, r.leader,
        r.pax || '', r.nights || '',
        unitOut, travel || 0,
        r.extra_single || 0, r.massage || 0, r.dinner || 0,
        total || 0, r.note
      ].map(csvCell).join(','));
    });
    lines.push('');
    lines.push(['', '', '', '', '', '', '', '', '', '합계 총액', grand, ''].map(csvCell).join(','));
    deds.forEach(function (d) {
      dedSum += Number(d.amount || 0);
      lines.push(['', '', '', '', '', '', '', '', '', d.label, Number(d.amount || 0), ''].map(csvCell).join(','));
    });
    lines.push(['', '', '', '', '', '', '', '', '', '송금비용', grand - dedSum, ''].map(csvCell).join(','));

    downloadCsv('준투어_현지송금_' + tabLabelOf(state.tab).replace(/\s+/g, '') + '_' + stampToday() + '.csv', lines);
    toast(rows.length.toLocaleString('ko-KR') + '건을 엑셀(CSV)로 내려받았습니다');
  }

  /* =============================================================
     📋 선택 이미지 복사 / 🖼️ 이미지 저장
     -------------------------------------------------------------
     itinerary.js · invoice.js 와 같은 방식(html2canvas 1.4.1 + ClipboardItem).
     화면과 따로 만든 깨끗한 표(#rCapture)만 찍기 때문에 체크박스·⋯ 메뉴·
     ✕ 삭제·＋ 공제 추가·Shift+Alt+Enter 힌트 같은 조작 요소는 이미지에
     나오지 않는다.
     · 행을 1개라도 체크하면 체크된 행 + 체크된 공제만, 아니면 전체.
     ============================================================= */
  let rImgBusy = false;

  function ensureLib() {
    if (window.html2canvas) return Promise.resolve(window.html2canvas);
    if (ensureLib.p) return ensureLib.p;
    ensureLib.p = new Promise(function (res, rej) {
      const s = document.createElement('script');
      s.src = 'https://unpkg.com/html2canvas@1.4.1/dist/html2canvas.min.js';
      s.onload = function () { window.html2canvas ? res(window.html2canvas) : rej(new Error('lib')); };
      s.onerror = function () { ensureLib.p = null; rej(new Error('lib')); };
      document.head.appendChild(s);
    });
    return ensureLib.p;
  }
  function nextFrame() {
    return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); });
  }

  /* 이미지에 담을 행·공제 — 요약 계산과 같은 선택 규칙 */
  function rImgSelection() {
    const rows = tabRows();
    const deds = tabDeds();
    const pickedRows = rows.filter(function (r) { return state.sel.has(r.id); });
    const pickedDeds = deds.filter(function (d) { return state.dsel.has(d.id); });
    const anySel = pickedRows.length > 0 || pickedDeds.length > 0;
    let outRows, outDeds;
    if (!anySel) { outRows = rows; outDeds = deds; }
    else if (pickedRows.length) { outRows = pickedRows; outDeds = pickedDeds; }
    else { outRows = rows; outDeds = pickedDeds; }
    return { rows: outRows, deds: outDeds, picked: anySel };
  }

  function rImgHtml(sel) {
    const tabName = tabLabelOf(state.tab);
    const totalN = tabRows().length;
    const today = todayKST().replace(/-/g, '.');
    const heads = ['출발일', '여행사', '대표자', '인원', '박수', '단가', '입금가', '추가싱글룸', '맛사지', '도착일석식', '합계', '비고'];
    const widths = [84, 106, 90, 44, 44, 82, 92, 84, 74, 82, 100];
    const cls = ['c', '', '', 'c', 'c', 'r', 'r', 'r', 'r', 'r', 'r', ''];
    let h = '<div class="rimg">';
    h += '<div class="rimg__head"><div class="rimg__title">' + esc(tabName) + ' 현지 송금 내역</div>';
    h += '<div class="rimg__sub">작성일 ' + today + ' · ' + sel.rows.length + '건' +
      (sel.picked && sel.rows.length < totalN ? ' (전체 ' + totalN + '건 중 선택)' : '') + '</div></div>';
    h += '<table class="rimg__tbl"><colgroup>' + widths.map(function (w) { return '<col style="width:' + w + 'px">'; }).join('') + '<col></colgroup>';
    h += '<thead><tr>' + heads.map(function (t, i) { return '<th' + (cls[i] ? ' class="' + cls[i] + '"' : '') + '>' + t + '</th>'; }).join('') + '</tr></thead><tbody>';
    let grand = 0;
    sel.rows.forEach(function (r) {
      const travel = travelOf(r), total = totalOf(r);
      const uinfo = rowUnitInfo(r);
      grand += total;
      h += '<tr>' +
        '<td class="c">' + esc(fmtCellDate(r.depart_date)) + '</td>' +
        '<td>' + esc(r.agency) + '</td>' +
        '<td class="leader">' + esc(r.leader) + '</td>' +
        '<td class="c">' + (r.pax ? r.pax : '') + '</td>' +
        '<td class="c">' + (r.nights ? r.nights : '') + '</td>' +
        '<td class="r">' + (uinfo.sum ? won(uinfo.sum) : '') + '</td>' +
        '<td class="r b">' + (travel ? won(travel) : '') + '</td>' +
        '<td class="r">' + (r.extra_single ? won(r.extra_single) : '') + '</td>' +
        '<td class="r">' + (r.massage ? won(r.massage) : '') + '</td>' +
        '<td class="r">' + (r.dinner ? won(r.dinner) : '') + '</td>' +
        '<td class="r b">' + (total ? won(total) : '') + '</td>' +
        '<td class="note">' + esc(r.note) + '</td></tr>';
    });
    let dedSum = 0;
    sel.deds.forEach(function (d) { dedSum += Number(d.amount || 0); });
    h += '</tbody><tfoot>';
    h += '<tr class="rimg__sum"><td colspan="10" class="r">합계 총액</td><td class="r b">' + won(grand) + '</td><td></td></tr>';
    sel.deds.forEach(function (d) {
      h += '<tr class="rimg__ded"><td colspan="10" class="r"><span class="rimg__tag">공제</span> ' + esc(d.label || '공제 항목') + '</td>' +
        '<td class="r">' + won(d.amount || 0) + '</td><td></td></tr>';
    });
    h += '<tr class="rimg__remit"><td colspan="10" class="r">송금비용</td><td class="r">' + won(grand - dedSum) + '</td><td></td></tr>';
    h += '</tfoot></table></div>';
    return h;
  }

  function rImgName() {
    const sel = rImgSelection();
    const n = sel.rows.length;
    const total = tabRows().length;
    return '준투어_현지송금_' + tabLabelOf(state.tab).replace(/\s+/g, '') + '_' + stampToday() +
      (n !== total ? '_' + n + '건' : '') + '.png';
  }

  function rDownloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      try { document.body.removeChild(a); } catch (e) {}
      URL.revokeObjectURL(url);
    }, 1500);
  }

  function rMakeCanvas() {
    return ensureLib().then(function () {
      const sel = rImgSelection();
      if (!sel.rows.length) { const e = new Error('empty'); e.empty = true; throw e; }
      const host = $('#rCapture');
      host.innerHTML = rImgHtml(sel);
      const fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready.catch(function () { }) : Promise.resolve();
      return Promise.all([fontsReady, nextFrame()]).then(function () {
        const el = host.firstElementChild;
        return window.html2canvas(el, {
          scale: 2,
          backgroundColor: '#ffffff',
          useCORS: true,
          logging: false,
          width: el.offsetWidth,
          height: el.offsetHeight,
          windowWidth: Math.max(document.documentElement.clientWidth, 1400)
        });
      }).then(function (canvas) { host.innerHTML = ''; return canvas; }, function (err) { host.innerHTML = ''; throw err; });
    });
  }

  function rSavePng() {
    const name = rImgName();
    return rMakeCanvas().then(function (canvas) {
      return new Promise(function (res, rej) {
        canvas.toBlob(function (blob) {
          if (!blob) return rej(new Error('blob'));
          rDownloadBlob(blob, name);
          res();
        }, 'image/png');
      });
    }).then(function () {
      toast('현지송금 내역을 PNG 이미지로 저장했습니다');
    });
  }

  function rCopyImage() {
    const name = rImgName();
    return rMakeCanvas().then(function (canvas) {
      return new Promise(function (res, rej) {
        canvas.toBlob(function (blob) {
          if (!blob) return rej(new Error('blob'));
          if (!navigator.clipboard || !window.ClipboardItem) {
            rDownloadBlob(blob, name);
            return res('fallback');
          }
          let item = null;
          try { item = new ClipboardItem({ 'image/png': blob }); } catch (e) { item = null; }
          if (!item) { rDownloadBlob(blob, name); return res('fallback'); }
          navigator.clipboard.write([item]).then(function () { res('ok'); }, function () {
            rDownloadBlob(blob, name);
            res('fallback');
          });
        }, 'image/png');
      });
    }).then(function (result) {
      if (result === 'ok') {
        toast('선택한 현지송금 내역 이미지가 복사됐습니다. 카카오톡 대화창에서 Ctrl+V 하세요.');
      } else {
        toast('이 브라우저는 이미지 복사를 막습니다. PNG로 내려받았으니 카톡에 사진첨부(또는 끌어다 놓기) 해 주세요.', true);
      }
    });
  }

  function rImgRun(fn) {
    return function () {
      if (rImgBusy) return;
      if (!state.loaded) { toast('현지송금 내역을 아직 불러오지 못했습니다', true); return; }
      if (!rImgSelection().rows.length) { toast('내보낼 현지송금 내역이 없습니다', true); return; }
      rImgBusy = true;
      const btns = ['#rCopyImgBtn', '#rSaveImgBtn', '#rExportBtn'].map(function (s) { return $(s); }).filter(Boolean);
      btns.forEach(function (b) { b.disabled = true; });
      const done = function () { rImgBusy = false; btns.forEach(function (b) { b.disabled = false; }); };
      Promise.resolve().then(fn).then(done, function (err) {
        done();
        if (err && err.message === 'lib') toast('이미지 캡처 도구를 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 다시 눌러 주세요.', true);
        else toast('이미지를 만드는 데 실패했습니다. 잠시 뒤 다시 눌러 주세요.', true);
      });
    };
  }

  /* ---------------- 이벤트 ---------------- */
  function bindRemit() {
    const tbody = $('#rRows');
    if (!tbody) return;

    /* 탭 전환 */
    const tabs = $('#rTabs');
    if (tabs) {
      tabs.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-tab]');
        if (!btn) return;
        const key = btn.getAttribute('data-tab');
        if (!key || key === state.tab) return;
        closeRMenu();
        state.tab = key;
        state.dirtySort = false;
        state.sel.clear();
        state.dsel.clear();
        renderAll();
      });
    }

    /* 체크박스 — 전체 선택/해제 · 행 · 공제 */
    const chkAll = $('#rCheckAll');
    if (chkAll) {
      chkAll.addEventListener('change', function () {
        const rows = tabRows();
        const deds = tabDeds();
        if (chkAll.checked) {
          rows.forEach(function (r) { state.sel.add(r.id); });
          deds.forEach(function (d) { state.dsel.add(d.id); });
        } else {
          state.sel.clear();
          state.dsel.clear();
        }
        renderRows();
        renderFoot();
      });
    }
    tbody.addEventListener('change', function (e) {
      const el = e.target;
      if (!el || !el.dataset || !el.dataset.rchk) return;
      if (el.checked) state.sel.add(el.dataset.rchk); else state.sel.delete(el.dataset.rchk);
      const tr = el.closest('tr');
      if (tr) tr.classList.toggle('rsel', el.checked);
      updateSummary();
    });

    tbody.addEventListener('focusin', function (e) {
      const el = e.target;
      if (!el.classList || !el.classList.contains('cellin')) return;
      const tr0 = el.closest('tr');
      const row0 = tr0 && tr0.dataset.rid ? rFind(tr0.dataset.rid) : null;
      el.dataset.prev = row0 ? rFieldValue(row0, el.dataset.c) : el.value;
      /* 다일(+) 단가 — 입력하는 동안에는 원래 식(110000+120000+130000)을 그대로 보여 준다 */
      if (el.dataset.c === 'unit_price' && row0 && row0.unit_price_expr) {
        el.value = row0.unit_price_expr;
      }
      if (el.tagName !== 'TEXTAREA') { try { el.select(); } catch (err) {} }
    });

    tbody.addEventListener('input', function (e) {
      const el = e.target;
      if (!el.classList || !el.classList.contains('cellin')) return;
      if (el.tagName === 'TEXTAREA') { rAutoSize(el); return; }
      const col = el.dataset.c;
      if (R_INT_COLS[col] || R_MONEY_COLS[col]) {
        const tr = el.closest('tr');
        recalcRow(tr);
        updateSummary();
      }
    });

    tbody.addEventListener('focusout', function (e) {
      const el = e.target;
      if (!el.classList || !el.classList.contains('cellin')) return;
      rCommit(el);
      if (state.dirtySort) {
        const to = e.relatedTarget;
        if (!to || !(to.closest && to.closest('#rRows'))) resortNow();
      }
    });

    tbody.addEventListener('paste', function (e) {
      const el = e.target;
      if (!el.classList || !el.classList.contains('cellin')) return;
      const cb = e.clipboardData || window.clipboardData;
      const text = cb ? cb.getData('text/plain') : '';
      if (!text) return;
      const probe = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
      if (probe.indexOf('\t') < 0 && probe.indexOf('\n') < 0) return;
      /* 비고(여러 줄 칸)에 탭 없이 여러 줄을 붙이면 칸 안 줄바꿈으로 둔다 */
      if (el.tagName === 'TEXTAREA' && probe.indexOf('\t') < 0) return;
      e.preventDefault();
      rPasteBlock(el, text);
    });

    tbody.addEventListener('keydown', function (e) {
      const el = e.target;
      if (!el.classList || !el.classList.contains('cellin')) return;
      const key = e.key;
      const isArea = el.tagName === 'TEXTAREA';

      if (key === 'Enter') {
        /* 비고 칸(textarea): Shift+Enter(브라우저 기본) · Alt+Enter(직접 넣기) 둘 다 셀 안 줄바꿈 */
        if (isArea && (e.shiftKey || e.altKey)) {
          if (e.altKey) {
            e.preventDefault();
            const s0 = el.selectionStart, s1 = el.selectionEnd;
            if (typeof s0 === 'number' && typeof s1 === 'number') {
              el.value = el.value.slice(0, s0) + '\n' + el.value.slice(s1);
              try { el.setSelectionRange(s0 + 1, s0 + 1); } catch (err) {}
            } else { el.value += '\n'; }
          }
          rAutoSize(el);
          return;
        }
        e.preventDefault();
        rCommit(el);
        rMove(el, e.shiftKey ? -1 : 1);
        return;
      }
      if (key === 'Tab') {
        e.preventDefault();
        rCommit(el);
        if (e.shiftKey) rMove(el, -1); else rNextCell(el);
        return;
      }
      if (key === 'Escape') {
        e.preventDefault();
        const tr = el.closest('tr');
        const row = tr && tr.dataset.rid ? rFind(tr.dataset.rid) : null;
        if (row) {
          const col = el.dataset.c;
          if (col === 'depart_date') el.value = fmtCellDate(row.depart_date);
          else if (col === 'unit_price') el.value = row.unit_price_expr ? row.unit_price_expr : (row.unit_price ? won(row.unit_price) : '');
          else if (R_INT_COLS[col]) el.value = row[col] == null ? '' : String(row[col]);
          else if (R_MONEY_COLS[col]) el.value = row[col] ? won(row[col]) : '';
          else el.value = row[col] == null ? '' : String(row[col]);
          el.dataset.prev = rFieldValue(row, col);
          if (isArea) rAutoSize(el);
          recalcRow(tr);
          updateSummary();
        }
        el.blur();
        return;
      }
      if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
        const goH = function (el2, dir2) {
          const n = rNeighbor(el2, dir2);
          if (!n) return false;
          n.focus();
          try {
            if (dir2 < 0) { const l = n.value.length; n.setSelectionRange(l, l); }
            else n.setSelectionRange(0, 0);
          } catch (err) {}
          return true;
        };
        if (arrowKeys(el, e, rMove, goH)) return;
      }
    });

    tbody.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-rmenu]');
      if (!btn) return;
      e.stopPropagation();
      openRMenu(btn.getAttribute('data-rmenu'), btn);
    });

    /* 하단 공제 항목 — 입력·삭제·추가 */
    const foot = $('#rFoot');
    if (foot) {
      foot.addEventListener('focusin', function (e) {
        const el = e.target;
        if (!el.classList || !el.classList.contains('dedin')) return;
        const tr = el.closest('tr[data-did]');
        const d = tr ? dFind(tr.dataset.did) : null;
        if (d) el.dataset.prev = el.dataset.dc === 'amount' ? String(d.amount || 0) : String(d.label || '');
        if (el.dataset.dc === 'amount') { try { el.select(); } catch (err) {} }
      });
      foot.addEventListener('input', function (e) {
        const el = e.target;
        if (!el.classList || !el.classList.contains('dedin')) return;
        if (el.dataset.dc === 'amount') updateSummary();
      });
      foot.addEventListener('focusout', function (e) {
        const el = e.target;
        if (!el.classList || !el.classList.contains('dedin')) return;
        dCommit(el);
      });
      foot.addEventListener('keydown', function (e) {
        const el = e.target;
        if (!el.classList || !el.classList.contains('dedin')) return;
        if (e.key === 'Enter') { e.preventDefault(); el.blur(); }
        else if (e.key === 'Escape') {
          const tr = el.closest('tr[data-did]');
          const d = tr ? dFind(tr.dataset.did) : null;
          if (d) {
            el.value = el.dataset.dc === 'amount' ? (d.amount ? won(d.amount) : '') : (d.label || '');
            updateSummary();
          }
          el.blur();
        }
      });
      foot.addEventListener('change', function (e) {
        const el = e.target;
        if (!el || !el.dataset || !el.dataset.dchk) return;
        if (el.checked) state.dsel.add(el.dataset.dchk); else state.dsel.delete(el.dataset.dchk);
        updateSummary();
      });
      foot.addEventListener('click', function (e) {
        const del = e.target.closest('[data-ddel]');
        if (del) {
          const d = dFind(del.getAttribute('data-ddel'));
          if (d) deleteDed(d);
          return;
        }
        const add = e.target.closest('#rAddDed');
        if (add) addDed();
      });
    }

    /* 기준 단가 배지 */
    const rates = $('#rRates');
    if (rates) {
      rates.addEventListener('focusin', function (e) {
        const el = e.target;
        if (el && el.dataset && el.dataset.rate) el.dataset.prev = el.value;
      });
      rates.addEventListener('focusout', function (e) {
        const el = e.target;
        if (el && el.dataset && el.dataset.rate) commitRate(el);
      });
      rates.addEventListener('keydown', function (e) {
        const el = e.target;
        if (el && el.dataset && el.dataset.rate && e.key === 'Enter') { e.preventDefault(); el.blur(); }
      });
    }

    const addBtn = $('#rNewBtn');
    if (addBtn) addBtn.addEventListener('click', addRow);

    const expBtn = $('#rExportBtn');
    if (expBtn) expBtn.addEventListener('click', exportRemit);

    const copyImgBtn = $('#rCopyImgBtn');
    if (copyImgBtn) copyImgBtn.addEventListener('click', rImgRun(rCopyImage));
    const saveImgBtn = $('#rSaveImgBtn');
    if (saveImgBtn) saveImgBtn.addEventListener('click', rImgRun(rSavePng));

    const menu = $('#rMenu');
    if (menu) {
      menu.addEventListener('click', function (e) {
        const del = e.target.closest('[data-rdel]');
        if (del) {
          const row = rFind(state.menuId);
          closeRMenu();
          if (row) deleteRow(row);
        }
      });
    }

    document.addEventListener('click', function (e) {
      if (!e.target.closest('#rMenu') && !e.target.closest('[data-rmenu]')) closeRMenu();
      if (state.dirtySort && !e.target.closest('#rRows')) resortNow();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeRMenu();
    });
    const scroll = $('#remitScroll');
    if (scroll) scroll.addEventListener('scroll', closeRMenu);
    window.addEventListener('resize', closeRMenu);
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
    bindRemit();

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
