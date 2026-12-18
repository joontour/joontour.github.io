/* =============================================================
   준투어 — 상담관리 (consult.html) 독립 페이지
   -------------------------------------------------------------
   ▶ 데이터 : Supabase (joontour-board · public.consultations)
   ▶ 권한  : site_admins 에 등록된 관리자 이메일만 읽기/쓰기 (RLS)
   ▶ 셀 클릭 → 바로 입력 → Enter/Tab/포커스 아웃 시 자동 저장
   ▶ Ctrl+V 로 엑셀 여러 칸·여러 줄 붙여넣기 (엑셀 시리얼 날짜 40399 → 2010-08-09)
   ▶ 행 메뉴 → 예약 표로 넘기기 · 행 삭제
   -------------------------------------------------------------
   원래 admin.html 의 세 번째 탭이던 '상담 일지'를 2026-12-16 에
   독립 페이지로 옮겼다. 로그인·데이터는 admin.html 과 같은
   Supabase 프로젝트를 쓰고, 페이지 이동은 상단 6개 메뉴로 한다.
   ============================================================= */
(function () {
  'use strict';

  const SUPABASE_URL = 'https://lexomgfpawzxqoqbzrfp.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxleG9tZ2ZwYXd6eHFvcWJ6cmZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMzk0NzYsImV4cCI6MjExMTcxNTQ3Nn0.bL-TJprbdzyIMvLMdZytcjaNebX-q2AG_EHWj4T-m6c';

  const $ = function (s) { return document.querySelector(s); };
  const $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  const state = {
    sb: null,
    user: null,
    isAdmin: false,
    authMode: 'login',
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

  /* 한국 전화번호 모양으로 하이픈 넣기 — 숫자만 넣어도 010-1234-5678 · 02-123-4567 ·
     031-123-4567 · 070-1234-5678 · 1588-1234 · +82 10-1234-5678.
     문자·*·# 등 전화번호가 아닌 값은 그대로 둔다(데이터를 바꾸지 않는다). */
  function fmtPhone(raw) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    if (!/^[0-9()\-\s.+]+$/.test(s)) return s;
    let d = digits(s);
    if (!d) return s;
    let intl = false;
    if (/^\+?82/.test(s.replace(/\s+/g, ''))) {
      const rest = d.slice(2);
      if (rest.length >= 8) {
        d = rest.charAt(0) === '0' ? rest : '0' + rest;
        intl = true;
      }
    }
    /* 대표번호 1588-1234 · 1644-1234 */
    if (/^1[5-9]\d{2}/.test(d)) {
      if (d.length <= 4) return d;
      const p4 = d.slice(0, 4), r4 = d.slice(4);
      return r4.length <= 4 ? p4 + '-' + r4 : p4 + '-' + r4.slice(0, 4) + '-' + r4.slice(4);
    }
    /* 휴대전화 010-1234-5678 · 011-123-4567(10자리) */
    if (/^01\d/.test(d)) {
      if (d.length <= 3) return d;
      const p = d.slice(0, 3), r = d.slice(3);
      if (p === '010') {
        if (r.length <= 4) return p + '-' + r;
        return p + '-' + r.slice(0, 4) + '-' + r.slice(4);
      }
      if (d.length <= 6) return p + '-' + r;
      if (d.length <= 10) return p + '-' + r.slice(0, 3) + '-' + r.slice(3);
      return p + '-' + r.slice(0, 4) + '-' + r.slice(4);
    }
    /* 서울 02-123-4567 · 02-1234-5678 */
    if (/^02/.test(d)) {
      if (d.length <= 2) return d;
      const r = d.slice(2);
      if (r.length <= 3) return '02-' + r;
      if (d.length <= 9) return '02-' + r.slice(0, 3) + '-' + r.slice(3);
      return '02-' + r.slice(0, 4) + '-' + r.slice(4, 8) + (r.length > 8 ? '-' + r.slice(8) : '');
    }
    /* 인터넷전화 0505-1234-5678 */
    if (/^050\d/.test(d)) {
      if (d.length <= 4) return d;
      const r = d.slice(4);
      if (r.length <= 4) return d.slice(0, 4) + '-' + r;
      return d.slice(0, 4) + '-' + r.slice(0, 4) + (r.length > 4 ? '-' + r.slice(4) : '');
    }
    /* 지역번호 031-123-4567 · 031-1234-5678 · 070-1234-5678 · 060/080 */
    if (/^0[3-9]\d/.test(d)) {
      if (d.length <= 3) return d;
      const p = d.slice(0, 3), r = d.slice(3);
      if (r.length <= 3) return p + '-' + r;
      if (r.length <= 7) return p + '-' + r.slice(0, 3) + '-' + r.slice(3);
      return p + '-' + r.slice(0, 4) + (r.length > 4 ? '-' + r.slice(4) : '');
    }
    return intl ? d : s;
  }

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
        : '상담 관리는 관리자 계정으로만 열립니다.';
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
    state.crows = [];
    state.cLoaded = false;
    state.cError = '';
    setAuthMode('login');
    setView('login');
  }

  /* 상담관리 페이지용 진입 — 관리자 확인 뒤 상담 일지만 불러온다 */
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
    await loadConsultations();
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
     상담 일지 — public.consultations (consult.html 독립 페이지)
     -------------------------------------------------------------
     ▶ 셀 클릭 → 바로 입력 → Enter/Tab/포커스 아웃 시 자동 저장
     ▶ Ctrl+V 로 엑셀 여러 칸·여러 줄 붙여넣기 (엑셀 시리얼 날짜 40399 → 2010-08-09)
     ▶ 행 메뉴 → 예약 표로 넘기기 · 행 삭제
     ▶ 표가 DB에 없으면(consultations.sql 미적용) 안내만 띄우고 나머지 탭은 그대로
     ============================================================= */
  const C_STATUSES = ['진행중', '2차안내', '확정', '종료'];
  const C_COLS = ['status', 'inquired_at', 'name', 'contact', 'region', 'content', 'approach', 'memo', 'remarks'];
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

  /* 손으로 적은 상태 → 정해진 네 값 (못 알아보면 null)
     진행/중 → 진행중 · 2/2차/안내 → 2차안내 · 확/완 → 확정 · 종/보류/x/X → 종료
     DB에 남아 있는 예전 값(완료 → 확정, 보류(X) → 종료)도 여기서 새 이름으로 읽는다. */
  function cNormStatus(v) {
    const t = String(v == null ? '' : v).trim();
    if (!t) return '진행중';
    if (C_STATUSES.indexOf(t) >= 0) return t;
    if (t === '완료') return '확정';
    if (t === '보류(X)' || t === '보류') return '종료';
    if (/^(2|2차|이차|안내)/.test(t)) return '2차안내';
    if (/^(확|완)/.test(t)) return '확정';
    if (/^(종|보류)/.test(t) || /^x$/i.test(t)) return '종료';
    if (/^(진행|진|상담)/.test(t) || t === '중') return '진행중';
    return null;
  }

  function cStatusCls(st) {
    if (st === '확정') return 'c-row--confirmed';
    if (st === '2차안내') return 'c-row--second';
    if (st === '종료') return 'c-row--closed';
    return 'c-row--open';
  }

  function normalizeConsult(r) {
    return {
      id: r.id,
      status: cNormStatus(r.status) || '진행중',
      inquired_at: r.inquired_at || null,
      name: r.name || '',
      contact: r.contact || '',
      region: r.region || '',
      content: r.content || '',
      approach: r.approach == null ? null : String(r.approach),
      depart_date: r.depart_date || null,
      memo: r.memo || '',
      remarks: r.remarks == null ? null : String(r.remarks),
      pax: r.pax == null ? null : Number(r.pax),
      booking_id: r.booking_id || null,
      created_at: r.created_at || ''
    };
  }

  /* 어프로치(7열)·비고(9열) 표시값 — 새 컬럼(approach·remarks)에 값이 없으면
     옛 컬럼(depart_date·pax)의 값을 그대로 보여 준다(기존 데이터 보존).
     빈 문자열('')은 사용자가 칸을 비운 것이라 옛 값으로 되돌아가지 않는다. */
  function cApproachValue(r) {
    if (r.approach != null) return String(r.approach);
    return r.depart_date ? fmtCellDate(r.depart_date) : '';
  }
  function cRemarksValue(r) {
    if (r.remarks != null) return String(r.remarks);
    return r.pax ? String(r.pax) : '';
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
      r._hay = [r.name, r.contact, r.region, r.content, cApproachValue(r), r.memo, cRemarksValue(r), r.status].join(' ').toLowerCase();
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
    if (stat) stat.innerHTML = '<span class="xcstat__warn">상담 일지 표를 사용할 수 없습니다</span><span class="xcstat__spacer"></span><span>예약관리(admin.html)는 그대로 사용할 수 있습니다</span>';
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
      '<td class="cctext capproach" data-ci="6"><textarea class="cellin" data-c="approach" rows="1" spellcheck="false" aria-label="어프로치" maxlength="2000">' + esc(cApproachValue(r)) + '</textarea></td>' +
      cInput('memo', r.memo, { ci: 7, maxlength: 500, label: '메모·체류기간' }) +
      '<td class="cctext cremarks" data-ci="8"><textarea class="cellin" data-c="remarks" rows="1" spellcheck="false" aria-label="비고" maxlength="2000">' + esc(cRemarksValue(r)) + '</textarea></td>' +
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
    const label = total > rows.length
      ? '이 페이지 ' + rows.length + '건 · 전체 ' + total.toLocaleString('ko-KR') + '건'
      : rows.length + '건';
    tf.innerHTML = '<tr class="xfoot">' +
      '<th class="xgutter" title="지금 표시된 상담 건수">합계</th>' +
      '<td class="xfoot__rows" colspan="9">' + label + '</td>' +
      '<td class="xact"></td></tr>';
  }

  function renderConsultStat(rows, total, start) {
    const el = $('#cStat');
    if (!el) return;
    const all = state.crows;
    const cnt = {};
    C_STATUSES.forEach(function (s) { cnt[s] = 0; });
    all.forEach(function (r) { if (cnt[r.status] != null) cnt[r.status] += 1; });
    const linked = all.filter(function (r) { return !!r.booking_id; }).length;
    let approachN = 0, remarkN = 0;
    (rows || []).forEach(function (r) {
      if (String(cApproachValue(r)).trim()) approachN += 1;
      if (String(cRemarksValue(r)).trim()) remarkN += 1;
    });
    el.innerHTML = '상담 <b>' + all.length.toLocaleString('ko-KR') + '</b>건 · ' +
      C_STATUSES.map(function (s) { return s + ' <b>' + cnt[s] + '</b>'; }).join(' · ') +
      (linked ? ' · 예약 전환 <b>' + linked + '</b>' : '') +
      '<span class="xcstat__spacer"></span>' +
      '이 페이지 <b>' + (rows || []).length + '</b>건 · 어프로치 <b>' + approachN + '</b>건 · 비고 <b>' + remarkN + '</b>건' +
      '<span class="xcstat__spacer"></span>' +
      '<span class="xcstat__hint"><kbd>Tab</kbd> 옆 칸 · <kbd>Enter</kbd> 아래 칸 · <kbd>Shift</kbd>·<kbd>Alt</kbd>+<kbd>Enter</kbd> 내용·어프로치·비고 줄바꿈 · <kbd>Esc</kbd> 입력 취소</span>';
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
    if (col === 'inquired_at') return row[col] || '';
    if (col === 'approach') return cApproachValue(row);
    if (col === 'remarks') return cRemarksValue(row);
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

    if (col === 'inquired_at') {
      const iso = parseDateFlexible(el.value);
      if (iso === undefined) {
        toast('날짜를 알아보지 못했습니다 · 예) 261208 / 2026-12-08 / 40399', true);
        el.value = fmtCellDate(row[col]);
        return;
      }
      next = iso || '';
      el.value = fmtCellDate(iso);
      if (next !== prev) { patch[col] = iso || null; row[col] = iso || null; }
    } else if (col === 'status') {
      const v = cNormStatus(el.value);
      if (!v) {
        toast('상태는 진행중 · 2차안내 · 확정 · 종료 중에서 골라 주세요', true);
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
      next = col === 'contact' ? fmtPhone(v) : v;
      el.value = next;
      if (next !== prev) { patch[col] = next; row[col] = next; }
      if (el.tagName === 'TEXTAREA') cAutoSize(el);
    }
    el.dataset.prev = next;

    if (!Object.keys(patch).length) return;
    state.cHayVer += 1;
    cQueuePatch(row.id, patch);
    if (col === 'status' && state.cstat !== 'all' && state.cstat !== row.status) renderConsult();
    else cRefreshStat();
  }

  /* 셀을 고친 뒤 하단 요약(상태별 건수·어프로치·비고 건수)만 다시 계산한다 —
     표 전체를 다시 그리지 않아 입력 중인 칸의 포커스를 잃지 않는다 */
  function cRefreshStat() {
    const rows = cFiltered();
    const pages = cPageCount(rows.length);
    const page = Math.min(Math.max(1, state.cpage), pages);
    const start = (page - 1) * C_PAGE;
    renderConsultStat(rows.slice(start, start + C_PAGE), rows.length, start);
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
    if (row.approach) memoParts.push(row.approach);
    if (row.memo) memoParts.push(row.memo);
    if (row.remarks) memoParts.push(row.remarks);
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
    toast('예약관리 표에 새 행으로 넘겼습니다 · 예약관리에서 출발일·요금을 채워 주세요');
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
    if (col === 'inquired_at') {
      const iso = parseDateFlexible(text);
      if (iso === undefined) return null;
      const p = {}; p[col] = iso || null; return p;
    }
    if (col === 'status') {
      const st = cNormStatus(text);
      return st ? { status: st } : null;
    }
    if (col === 'contact') { const p = {}; p.contact = fmtPhone(text); return p; }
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
      if (col === 'contact') {
        /* 숫자만 쳐도 010-1234-5678 처럼 하이픈이 들어간다 — 커서는 보던 자리의 숫자 뒤에 그대로 */
        const raw = el.value;
        const f = fmtPhone(raw);
        if (f !== raw) {
          let pos = null;
          try { pos = el.selectionStart; } catch (err) {}
          const before = pos == null ? null : digits(raw.slice(0, pos)).length;
          el.value = f;
          if (before != null) {
            let idx = 0;
            if (before > 0) {
              let cnt = 0; idx = f.length;
              for (let i = 0; i < f.length; i += 1) {
                const ch = f.charAt(i);
                if (ch >= '0' && ch <= '9') {
                  cnt += 1;
                  if (cnt === before) { idx = i + 1; break; }
                }
              }
            }
            try { el.setSelectionRange(idx, idx); } catch (err) {}
          }
        }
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
      /* 내용·어프로치·비고(여러 줄 칸)에 탭 없이 여러 줄을 붙이면 칸 안 줄바꿈으로 둔다 */
      if (el.tagName === 'TEXTAREA' && probe.indexOf('\t') < 0) return;
      e.preventDefault();
      cPasteBlock(el, text);
    });

    tbody.addEventListener('keydown', function (e) {
      const el = e.target;
      if (!el.classList || !el.classList.contains('cellin')) return;
      const key = e.key;
      const isArea = el.tagName === 'TEXTAREA';

      if (key === 'Enter') {
        /* 내용 칸(textarea): Shift+Enter(브라우저 기본) · Alt+Enter(직접 넣기) 둘 다 셀 안 줄바꿈 */
        if (isArea && (e.shiftKey || e.altKey)) {
          if (e.altKey) {
            e.preventDefault();
            const s0 = el.selectionStart, s1 = el.selectionEnd;
            if (typeof s0 === 'number' && typeof s1 === 'number') {
              el.value = el.value.slice(0, s0) + '\n' + el.value.slice(s1);
              try { el.setSelectionRange(s0 + 1, s0 + 1); } catch (err) {}
            } else { el.value += '\n'; }
          }
          cAutoSize(el);
          return;
        }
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
          if (col === 'inquired_at') el.value = fmtCellDate(row[col]);
          else el.value = cFieldValue(row, col);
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

    const expBtn = $('#cExportBtn');
    if (expBtn) expBtn.addEventListener('click', exportConsultCsv);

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
  /* =============================================================
     📥 엑셀 저장 — 지금 상태 탭·검색에 걸린 상담 전체를 CSV 로
     -------------------------------------------------------------
     · 페이지 나누기와 무관하게 '전체'를 내려받는다
       (필터가 전체면 6,061건 전부, 검색 중이면 검색 결과 전부).
     · UTF-8 BOM(\uFEFF) 을 붙여 엑셀에서 한글이 깨지지 않는다.
     · 쉼표·따옴표·줄바꿈은 RFC 4180 규칙으로 감싼다.
     · 연락처는 0으로 시작하는 숫자·하이픈만 있는 값이면 ="010-..." 로
       적어 엑셀이 숫자로 바꾸며 앞자리 0을 지우지 않게 한다.
     · 날짜는 2026-12-16(YYYY-MM-DD) 로 적어 엑셀이 날짜로 알아보게 한다.
     ============================================================= */
  function csvCell(v) {
    const s = v == null ? '' : String(v);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function csvText(v) {
    const s = v == null ? '' : String(v).trim();
    if (!s) return '';
    const d = s.replace(/[^0-9]/g, '');
    if (/^[0-9+\-() ]+$/.test(s) && d.charAt(0) === '0') return '="' + s + '"';
    return s;
  }
  function downloadCsv(filename, header, rows) {
    const lines = [header.map(csvCell).join(',')];
    rows.forEach(function (r) { lines.push(r.map(csvCell).join(',')); });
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

  function exportConsultCsv() {
    if (!state.cLoaded) { toast('상담 일지를 아직 불러오지 못했습니다', true); return; }
    const rows = cFiltered();
    if (!rows.length) { toast('내려받을 상담이 없습니다', true); return; }
    const header = ['상태', '문의날짜', '이름', '연락처', '나라/지역', '내용', '어프로치', '메모·체류기간', '비고'];
    const body = rows.map(function (r) {
      return [
        r.status,
        r.inquired_at || '',
        r.name,
        csvText(r.contact),
        r.region,
        r.content,
        cApproachValue(r),
        r.memo,
        cRemarksValue(r)
      ];
    });
    downloadCsv('준투어_상담관리_' + todayKST().replace(/-/g, '') + '.csv', header, body);
    toast('상담 ' + rows.length.toLocaleString('ko-KR') + '건을 엑셀(CSV)로 내려받았습니다');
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

  /* ---------------- 시작 ---------------- */
  async function boot() {
    if (!window.supabase || !window.supabase.createClient) {
      authMsg('데이터 연결 모듈을 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 새로고침해 주세요.');
      return;
    }
    state.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    bindAuth();
    bindConsult();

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
