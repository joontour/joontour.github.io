/* =============================================================
   준투어 — 메모장 (memo.html) 독립 페이지
   -------------------------------------------------------------
   ▶ 데이터 : Supabase (joontour-board · public.memos)
   ▶ 권한  : site_admins 에 등록된 관리자 이메일만 읽기/쓰기 (RLS)
   ▶ 셀 클릭 → 바로 입력 → Enter/Tab/포커스 아웃 시 자동 저장
   ▶ Ctrl+V 로 엑셀 여러 칸·여러 줄 붙여넣기 (엑셀 시리얼 날짜 40399 → 2010-08-09)
   ▶ 행 메뉴 → 날짜 오늘로 · 행 삭제
   ▶ 📥 엑셀 저장 → 지금 검색에 걸린 메모 전체를 UTF-8 BOM CSV 로 내려받기
   -------------------------------------------------------------
   상담관리(consult.html)와 같은 엑셀형 UI 를 쓰되 훨씬 단순하다.
   상태 칸·상태 탭은 없고, 칸은 다섯 개다.
     #  |  메모 날짜  |  상품  |  내용  |  관련 사람  |  비고
   · 메모 날짜와 상품은 같은 폭(96px). 내용이 남는 폭을 모두 갖고, 비고는 260px.
   · DB 컬럼은 그대로 — 상품 = region, 관련 사람 = person, 비고 = note.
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
    mrows: [],
    mq: '',
    mHayVer: 0,
    mLoaded: false,
    mError: '',
    mAdding: false,
    mMenuId: null,
  };

  /* ---------------- 공통 유틸 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function digits(v) { return String(v == null ? '' : v).replace(/[^0-9]/g, ''); }

  function todayKST() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }
  function nowHM() {
    const d = new Date();
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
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

  /* ---------------- 클립보드 복사 (메모 내용 · 명함 이미지) ---------------- */
  function fallbackCopyText(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.left = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    let ok = false;
    try { ta.select(); ok = document.execCommand('copy'); } catch (e) { ok = false; }
    try { document.body.removeChild(ta); } catch (e) {}
    return ok;
  }
  function copyPlainText(text) {
    return new Promise(function (resolve) {
      if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(
          function () { resolve(true); },
          function () { resolve(fallbackCopyText(text)); }
        );
        return;
      }
      resolve(fallbackCopyText(text));
    });
  }

  /* 📇 명함 이미지 — assets/img/namecard-share.png 를 미리 받아 두고 클릭 때 클립보드에 넣는다 */
  const NAMECARD_SRC = 'assets/img/namecard-share.png';
  let namecardPromise = null;
  function loadNamecardBlob() {
    if (!namecardPromise) {
      namecardPromise = fetch(NAMECARD_SRC, { cache: 'force-cache' })
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.blob();
        })
        .then(function (b) { return new Blob([b], { type: 'image/png' }); })
        .catch(function (err) { namecardPromise = null; throw err; });
    }
    return namecardPromise;
  }
  function warmNamecard() {
    try { loadNamecardBlob().catch(function () {}); } catch (e) {}
  }
  async function copyNamecardImage() {
    const btn = $('#mCardBtn');
    if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) {
      toast('이 브라우저는 이미지 복사를 지원하지 않습니다. 명함 이미지를 사진으로 저장해 보내 주세요.', true);
      return;
    }
    if (btn && btn.disabled) return;
    busy(btn, true, '복사 중…');
    try {
      const blob = await loadNamecardBlob();
      const item = new ClipboardItem({ 'image/png': blob });
      await navigator.clipboard.write([item]);
      toast('명함 이미지를 복사했습니다. 카카오톡에 Ctrl+V 하세요.');
    } catch (err) {
      toast('명함 이미지를 복사하지 못했습니다. 잠시 뒤 다시 눌러 주세요.', true);
    } finally {
      busy(btn, false);
    }
  }
  function copyRowContent(id) {
    const row = mFind(id);
    if (!row) return;
    const text = String(row.content == null ? '' : row.content).trim();
    if (!text) { toast('이 행에는 복사할 내용이 없습니다', true); return; }
    copyPlainText(text).then(function (ok) {
      if (ok) toast('메모 내용을 복사했습니다. 카카오톡에 Ctrl+V 하세요.');
      else toast('복사가 막혔습니다. 브라우저 주소창이 https인지 확인해 주세요.', true);
    });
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
        : '메모장은 관리자 계정으로만 열립니다.';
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
    state.mrows = [];
    state.mLoaded = false;
    state.mError = '';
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
    warmNamecard();
    await loadMemos();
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
     메모장 — public.memos
     ============================================================= */
  const M_COLS = ['memo_date', 'region', 'content', 'person', 'note'];
  const M_MISSING = '메모장 표(public.memos)가 DB에 아직 없습니다. supabase/memos.sql 을 Supabase SQL Editor에서 한 번 실행해 주세요.';

  function normalizeMemo(r) {
    return {
      id: r.id,
      memo_date: r.memo_date || null,
      region: r.region || '',
      person: r.person || '',
      content: r.content || '',
      note: r.note || '',
      created_at: r.created_at || ''
    };
  }

  /* 최신 메모 날짜가 위로. 날짜가 빈 줄은 맨 아래. 같은 날짜면 나중에 적은 것이 위. */
  function sortMemo() {
    state.mrows.sort(function (a, b) {
      const ad = a.memo_date || '', bd = b.memo_date || '';
      if (ad !== bd) {
        if (!ad) return 1;
        if (!bd) return -1;
        return ad < bd ? 1 : -1;
      }
      const ac = String(a.created_at || ''), bc = String(b.created_at || '');
      if (ac !== bc) return ac < bc ? 1 : -1;
      return 0;
    });
  }

  function mFind(id) {
    for (let i = 0; i < state.mrows.length; i++) if (state.mrows[i].id === id) return state.mrows[i];
    return null;
  }

  /* 검색 — 지역·관련 사람·내용·비고·날짜를 한 번에 훑는다 */
  function mHay(r) {
    if (r._v !== state.mHayVer) {
      r._hay = [r.region, r.person, r.content, r.note, r.memo_date, fmtCellDate(r.memo_date)].join(' ').toLowerCase();
      r._v = state.mHayVer;
    }
    return r._hay;
  }
  function mSearchHit(r) {
    const q = state.mq.trim().toLowerCase();
    if (!q) return true;
    return mHay(r).indexOf(q) >= 0;
  }
  function mFiltered() {
    return state.mrows.filter(mSearchHit);
  }

  async function loadMemos() {
    const tbody = $('#mRows');
    if (tbody) tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#6f7a74;padding:34px">메모장을 불러오는 중…</td></tr>';
    let res;
    try {
      res = await state.sb.from('memos').select('*')
        .order('memo_date', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });
    } catch (e) { res = { error: e }; }
    if (res && res.error) {
      state.mLoaded = false;
      state.mError = String((res.error && res.error.message) || res.error || '');
      renderMemoError();
      return;
    }
    state.mLoaded = true;
    state.mError = '';
    state.mrows = (res.data || []).map(normalizeMemo);
    state.mHayVer += 1;
    sortMemo();
    renderMemo();
    markSaved();
  }

  function renderMemoError() {
    const msg = state.mError || '';
    const missing = !msg || /does not exist|42P01|Could not find the table|schema cache|relation/i.test(msg);
    const text = missing ? M_MISSING : ('메모장을 불러오지 못했습니다 · ' + esc(msg));
    const tbody = $('#mRows');
    if (tbody) {
      tbody.innerHTML = '<tr><td colspan="7">' +
        '<div class="xempty"><h3>메모장을 열 수 없습니다</h3><p>' + text + '</p></div></td></tr>';
    }
    const tf = $('#mFoot'); if (tf) tf.innerHTML = '';
    const stat = $('#mStat');
    if (stat) stat.innerHTML = '<span class="xcstat__warn">메모장 표를 사용할 수 없습니다</span><span class="xcstat__spacer"></span><span>다른 관리자 페이지는 그대로 사용할 수 있습니다</span>';
    renderCount(0, 0);
  }

  function renderCount(shown, total) {
    const el = $('#mCount');
    if (!el) return;
    el.innerHTML = shown === total
      ? '전체 <b>' + total.toLocaleString('ko-KR') + '</b>건'
      : '검색 <b>' + shown.toLocaleString('ko-KR') + '</b>건 · 전체 <b>' + total.toLocaleString('ko-KR') + '</b>건';
  }

  function renderMemo() {
    if (state.mError) { renderMemoError(); return; }
    const rows = mFiltered();
    const tbody = $('#mRows');
    if (!tbody) return;
    renderCount(rows.length, state.mrows.length);
    if (!rows.length) {
      const hasAny = state.mrows.length > 0;
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:30px;color:#6f7a74">' +
        (hasAny ? '조건에 맞는 메모가 없습니다. 검색어를 바꿔 보세요.' : '아직 메모가 없습니다. <b>+ 메모 추가</b>로 첫 메모를 적어 보세요.') +
        '</td></tr>';
      renderFoot([], 0);
      renderStat(rows.length);
      return;
    }
    let html = '', n = 0;
    rows.forEach(function (r) { n += 1; html += mRowHtml(r, n); });
    tbody.innerHTML = html;
    mAutoSizeAll();
    renderFoot(rows, state.mrows.length);
    renderStat(rows.length);
  }

  function mInput(col, value, opts) {
    const o = opts || {};
    return '<td class="' + (o.td || '') + '" data-ci="' + o.ci + '">' +
      '<input class="cellin" data-c="' + col + '" type="text" autocomplete="off" spellcheck="false"' +
      (o.inputmode ? ' inputmode="' + o.inputmode + '"' : '') +
      (o.maxlength ? ' maxlength="' + o.maxlength + '"' : '') +
      ' value="' + esc(value) + '" aria-label="' + esc(o.label || col) + '"' +
      (o.title ? ' title="' + esc(o.title) + '"' : '') + '>' +
      '</td>';
  }

  function mRowHtml(r, n) {
    return '<tr data-mid="' + esc(r.id) + '">' +
      '<th class="xgutter"><span class="rownum">' + n + '</span></th>' +
      mInput('memo_date', fmtCellDate(r.memo_date), { ci: 0, td: 'xdate', inputmode: 'numeric', maxlength: 10, label: '메모 날짜', title: fmtLongDate(r.memo_date) }) +
      mInput('region', r.region, { ci: 1, td: 'mregion', maxlength: 120, label: '상품', title: r.region }) +
      '<td class="mctext" data-ci="2"><textarea class="cellin" data-c="content" rows="1" spellcheck="false" aria-label="내용">' + esc(r.content) + '</textarea></td>' +
      mInput('person', r.person, { ci: 3, td: 'mname', maxlength: 120, label: '관련 사람' }) +
      '<td class="mctext mntext" data-ci="4"><textarea class="cellin" data-c="note" rows="1" spellcheck="false" aria-label="비고">' + esc(r.note) + '</textarea></td>' +
      '<td class="xact"><button class="xcopybtn" type="button" tabindex="-1" data-mcopy="' + esc(r.id) + '" title="이 행의 내용을 복사합니다 · 카카오톡에 Ctrl+V">📋 복사</button>' +
      '<button class="xact__btn" type="button" tabindex="-1" data-mmenu="' + esc(r.id) + '" aria-label="메모 행 메뉴">⋯</button></td>' +
      '</tr>';
  }

  function renderFoot(rows, total) {
    const tf = $('#mFoot');
    if (!tf) return;
    if (!rows || !rows.length) { tf.innerHTML = ''; return; }
    const label = total > rows.length
      ? '검색 ' + rows.length + '건 · 전체 ' + total.toLocaleString('ko-KR') + '건'
      : rows.length + '건';
    tf.innerHTML = '<tr class="xfoot">' +
      '<th class="xgutter" title="지금 표시된 메모 건수">합계</th>' +
      '<td class="xfoot__rows" colspan="5">' + label + '</td>' +
      '<td class="xact"></td></tr>';
  }

  function renderStat(shown) {
    const el = $('#mStat');
    if (!el) return;
    const all = state.mrows;
    const today = all.filter(function (r) { return r.memo_date === todayKST(); }).length;
    el.innerHTML = '메모 <b>' + all.length.toLocaleString('ko-KR') + '</b>건' +
      (shown !== all.length ? ' · 검색 결과 <b>' + shown.toLocaleString('ko-KR') + '</b>건' : '') +
      (today ? ' · 오늘 <b>' + today + '</b>건' : '') +
      '<span class="xcstat__spacer"></span>' +
      '<span class="xcstat__hint"><kbd>Tab</kbd> 옆 칸 · <kbd>Enter</kbd> 아래 칸 · <kbd>Shift</kbd>·<kbd>Alt</kbd>+<kbd>Enter</kbd> 내용·비고 줄바꿈 · <kbd>Esc</kbd> 입력 취소</span>';
  }

  function mAutoSize(ta) {
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = Math.min(190, Math.max(32, ta.scrollHeight)) + 'px';
  }
  function mAutoSizeAll() {
    $$('#mRows td.mctext textarea').forEach(mAutoSize);
  }

  /* ---------------- 셀 저장 ---------------- */
  const mQueues = new Map();
  function mQueuePatch(id, patch) {
    const item = mQueues.get(id) || { data: {}, busy: false };
    Object.assign(item.data, patch);
    mQueues.set(id, item);
    if (!item.busy) mRunQueue(id);
  }
  async function mRunQueue(id) {
    const item = mQueues.get(id);
    if (!item || item.busy) return;
    item.busy = true;
    markSaving();
    while (Object.keys(item.data).length) {
      const data = item.data;
      item.data = {};
      let res = await state.sb.from('memos').update(data).eq('id', id);
      if (res.error && /JWT|token|401/i.test(String(res.error.message || '') + ' ' + String(res.error.code || ''))) {
        try { await state.sb.auth.refreshSession(); } catch (e) {}
        res = await state.sb.from('memos').update(data).eq('id', id);
      }
      if (res.error) {
        toast('메모를 저장하지 못했습니다: ' + res.error.message, true);
        markError();
        Object.assign(item.data, data, item.data);
        break;
      }
    }
    item.busy = false;
    if (!Object.keys(item.data).length) markSaved();
  }

  function mFieldValue(row, col) {
    if (col === 'memo_date') return row[col] || '';
    return row[col] == null ? '' : String(row[col]);
  }

  function mCommit(el) {
    const td = el.closest('td');
    const tr = el.closest('tr');
    if (!td || !tr || !tr.dataset.mid) return;
    const row = mFind(tr.dataset.mid);
    if (!row) return;
    const col = el.dataset.c;
    const prev = el.dataset.prev != null ? el.dataset.prev : mFieldValue(row, col);
    const patch = {};
    let next = '';

    if (col === 'memo_date') {
      const iso = parseDateFlexible(el.value);
      if (iso === undefined) {
        toast('날짜를 알아보지 못했습니다 · 예) 261216 / 2026-12-16 / 12/16', true);
        el.value = fmtCellDate(row.memo_date);
        return;
      }
      next = iso || '';
      el.value = fmtCellDate(iso);
      td.title = fmtLongDate(iso);
      if (next !== prev) { patch.memo_date = iso || null; row.memo_date = iso || null; }
    } else {
      const v = String(el.value || '').trim();
      next = v;
      el.value = v;
      if (next !== prev) { patch[col] = v; row[col] = v; }
      if (el.tagName === 'TEXTAREA') mAutoSize(el);
    }
    el.dataset.prev = next;

    if (!Object.keys(patch).length) return;
    state.mHayVer += 1;
    mQueuePatch(row.id, patch);
  }

  /* ---------------- 셀 이동 ---------------- */
  function mTrs() { return $$('#mRows tr[data-mid]'); }
  function mFocus(tr, col, atEnd) {
    if (!tr) return;
    const el = tr.querySelector('[data-c="' + col + '"]');
    if (!el) return;
    el.focus();
    if (el.tagName === 'TEXTAREA') { const l = el.value.length; try { el.setSelectionRange(l, l); } catch (e) {} }
    else if (atEnd) { const l = el.value.length; try { el.setSelectionRange(l, l); } catch (e) {} }
    else { try { el.select(); } catch (e) {} }
  }
  function mMove(el, dir) {
    const tr = el.closest('tr');
    const col = el.dataset.c;
    const list = mTrs();
    const i = list.indexOf(tr);
    const next = list[i + dir];
    if (!next) return false;
    mFocus(next, col);
    return true;
  }
  function mNextCell(el) {
    const td = el.closest('td');
    const tr = el.closest('tr');
    if (!td || !tr) return;
    let d = td.nextElementSibling;
    while (d) {
      const f = d.querySelector ? d.querySelector('.cellin') : null;
      if (f) { f.focus(); try { f.select(); } catch (e) {} return; }
      d = d.nextElementSibling;
    }
    const list = mTrs();
    const i = list.indexOf(tr);
    if (i >= 0 && list[i + 1]) mFocus(list[i + 1], 'memo_date');
  }
  function mNeighbor(el, dir) {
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

  /* 방향키 — 상담관리·예약 표와 같은 규칙 */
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

  /* ---------------- 메모 추가·삭제 ---------------- */
  async function addMemo() {
    if (state.mAdding) return;
    state.mAdding = true;
    const btn = $('#mNewBtn');
    busy(btn, true, '추가 중…');
    try {
      const res = await state.sb.from('memos').insert({ memo_date: todayKST() }).select().single();
      if (res.error) {
        const missing = /does not exist|42P01|Could not find the table|schema cache/i.test(String(res.error.message || ''));
        toast(missing ? M_MISSING : ('메모를 추가하지 못했습니다: ' + res.error.message), true);
        return;
      }
      const row = normalizeMemo(res.data);
      state.mrows.push(row);
      state.mHayVer += 1;
      if (state.mq) {
        state.mq = '';
        const qi = $('#mSearchInput');
        if (qi) qi.value = '';
      }
      sortMemo();
      renderMemo();
      const tr = $('#mRows tr[data-mid="' + row.id + '"]');
      if (tr) { tr.scrollIntoView({ block: 'nearest' }); mFocus(tr, 'content'); }
      markSaved();
      toast('메모를 추가했습니다 · 내용부터 적어 주세요');
    } finally {
      state.mAdding = false;
      busy(btn, false);
    }
  }

  async function deleteMemo(row) {
    const label = (row.region ? '[' + row.region + '] ' : '') +
      (row.content ? String(row.content).split('\n')[0].slice(0, 40) : '내용 없음') +
      (row.memo_date ? ' · ' + fmtLongDate(row.memo_date) : '');
    if (!window.confirm('이 메모 행을 삭제할까요?\n\n' + label + '\n\n삭제하면 되돌릴 수 없습니다.')) return;
    const res = await state.sb.from('memos').delete().eq('id', row.id);
    if (res.error) { toast('삭제하지 못했습니다: ' + res.error.message, true); return; }
    state.mrows = state.mrows.filter(function (r) { return r.id !== row.id; });
    state.mHayVer += 1;
    renderMemo();
    toast('메모 행을 삭제했습니다');
  }

  async function setMemoToday(row) {
    const today = todayKST();
    const res = await state.sb.from('memos').update({ memo_date: today }).eq('id', row.id);
    if (res.error) { toast('날짜를 바꾸지 못했습니다: ' + res.error.message, true); return; }
    row.memo_date = today;
    state.mHayVer += 1;
    renderMemo();
    toast('메모 날짜를 오늘(' + fmtCellDate(today) + ')로 바꿨습니다');
  }

  /* ---------------- 행 메뉴 ---------------- */
  function closeMMenu() {
    const m = $('#mMenu');
    if (!m) return;
    m.hidden = true;
    m.innerHTML = '';
    state.mMenuId = null;
  }
  function openMMenu(id, anchor) {
    const row = mFind(id);
    if (!row) return;
    state.mMenuId = id;
    const m = $('#mMenu');
    let html = '<div class="xmenu__title">이 메모</div>';
    html += '<button type="button" data-mtoday="1">📅 날짜를 오늘로</button>';
    html += '<div class="xmenu__sep"></div><button type="button" class="is-danger" data-mdel="1">이 행 삭제</button>';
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

  /* ---------------- 붙여넣기 (Ctrl+V) ---------------- */
  function mPasteValue(col, raw) {
    const text = String(raw == null ? '' : raw).trim();
    if (col === 'memo_date') {
      const iso = parseDateFlexible(text);
      if (iso === undefined) return null;
      return { memo_date: iso || null };
    }
    const p = {}; p[col] = text; return p;
  }

  async function mPasteBlock(el, text) {
    const tr0 = el.closest('tr');
    const td0 = el.closest('td');
    const list = mTrs();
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
        if (idx >= M_COLS.length) return;
        const val = String(raw == null ? '' : raw).trim();
        if (!val) return;
        const p = mPasteValue(M_COLS[idx], val);
        if (!p) { stats.bad += 1; return; }
        Object.assign(into, p);
        stats.cells += 1;
      });
    }

    const targets = list.slice(startRow).map(function (tr) { return mFind(tr.dataset.mid); }).filter(Boolean);
    markSaving();
    let failed = 0;

    const exist = Math.min(matrix.length, targets.length);
    for (let i = 0; i < exist; i++) {
      const row = targets[i];
      const patch = {};
      build(matrix[i], patch);
      if (!Object.keys(patch).length) continue;
      const res = await state.sb.from('memos').update(patch).eq('id', row.id);
      if (res.error) { failed += 1; continue; }
      Object.keys(patch).forEach(function (k) { if (k in row) row[k] = patch[k]; });
      stats.rows += 1;
    }

    const rest = matrix.slice(exist);
    if (rest.length) {
      const payloads = rest.map(function (cells) {
        const p = { memo_date: todayKST() };
        build(cells, p);
        return p;
      });
      const res = await state.sb.from('memos').insert(payloads).select();
      if (res.error) {
        failed += payloads.length;
        toast('붙여넣은 줄을 저장하지 못했습니다: ' + res.error.message, true);
      } else {
        (res.data || []).forEach(function (r) { state.mrows.push(normalizeMemo(r)); });
        stats.rows += (res.data || []).length;
      }
    }

    state.mHayVer += 1;
    sortMemo();
    renderMemo();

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

  /* =============================================================
     📥 엑셀 저장 — 지금 검색에 걸린 메모 전체를 CSV 로
     -------------------------------------------------------------
     · UTF-8 BOM(\uFEFF) 을 붙여 엑셀에서 한글이 깨지지 않는다.
     · 쉼표·따옴표·줄바꿈은 RFC 4180 규칙으로 감싼다.
     · 날짜는 2026-12-16(YYYY-MM-DD) 로 적어 엑셀이 날짜로 알아보게 한다.
     ============================================================= */
  function csvCell(v) {
    const s = v == null ? '' : String(v);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function csvDate(iso) { return iso ? String(iso) : ''; }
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
  function stampToday() { return todayKST().replace(/-/g, ''); }

  function exportMemos() {
    if (!state.mLoaded) { toast('메모장을 아직 불러오지 못했습니다', true); return; }
    const rows = mFiltered();
    if (!rows.length) { toast('내려받을 메모가 없습니다', true); return; }
    const header = ['메모 날짜', '상품', '내용', '관련 사람', '비고'];
    const body = rows.map(function (r) {
      return [csvDate(r.memo_date), r.region, r.content, r.person, r.note];
    });
    downloadCsv('준투어_메모장_' + stampToday() + '.csv', header, body);
    toast('메모 ' + rows.length.toLocaleString('ko-KR') + '건을 엑셀(CSV)로 내려받았습니다');
  }

  /* ---------------- 이벤트 ---------------- */
  function bindMemo() {
    const tbody = $('#mRows');
    if (!tbody) return;

    tbody.addEventListener('focusin', function (e) {
      const el = e.target;
      if (!el.classList || !el.classList.contains('cellin')) return;
      const tr0 = el.closest('tr');
      const row0 = tr0 && tr0.dataset.mid ? mFind(tr0.dataset.mid) : null;
      el.dataset.prev = row0 ? mFieldValue(row0, el.dataset.c) : el.value;
      if (el.tagName !== 'TEXTAREA') { try { el.select(); } catch (err) {} }
    });

    tbody.addEventListener('input', function (e) {
      const el = e.target;
      if (!el.classList || !el.classList.contains('cellin')) return;
      if (el.tagName === 'TEXTAREA') mAutoSize(el);
    });

    tbody.addEventListener('focusout', function (e) {
      const el = e.target;
      if (!el.classList || !el.classList.contains('cellin')) return;
      mCommit(el);
    });

    tbody.addEventListener('paste', function (e) {
      const el = e.target;
      if (!el.classList || !el.classList.contains('cellin')) return;
      const cb = e.clipboardData || window.clipboardData;
      const text = cb ? cb.getData('text/plain') : '';
      if (!text) return;
      const probe = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
      if (probe.indexOf('\t') < 0 && probe.indexOf('\n') < 0) return;
      /* 내용·비고(여러 줄 칸)에 탭 없이 여러 줄을 붙이면 칸 안 줄바꿈으로 둔다.
         (예전에는 아래 줄 메모를 덮어쓰는 사고가 났다) */
      if (el.tagName === 'TEXTAREA' && probe.indexOf('\t') < 0) return;
      e.preventDefault();
      mPasteBlock(el, text);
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
          mAutoSize(el);
          return;
        }
        e.preventDefault();
        mCommit(el);
        mMove(el, e.shiftKey ? -1 : 1);
        return;
      }
      if (key === 'Tab') {
        e.preventDefault();
        mCommit(el);
        if (e.shiftKey) mMove(el, -1); else mNextCell(el);
        return;
      }
      if (key === 'Escape') {
        e.preventDefault();
        const tr = el.closest('tr');
        const row = tr && tr.dataset.mid ? mFind(tr.dataset.mid) : null;
        if (row) {
          const col = el.dataset.c;
          if (col === 'memo_date') el.value = fmtCellDate(row.memo_date);
          else el.value = row[col] == null ? '' : String(row[col]);
          el.dataset.prev = mFieldValue(row, col);
          if (isArea) mAutoSize(el);
        }
        el.blur();
        return;
      }
      if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
        const goH = function (el2, dir2) {
          const n = mNeighbor(el2, dir2);
          if (!n) return false;
          n.focus();
          try {
            if (dir2 < 0) { const l = n.value.length; n.setSelectionRange(l, l); }
            else n.setSelectionRange(0, 0);
          } catch (err) {}
          return true;
        };
        if (arrowKeys(el, e, mMove, goH)) return;
      }
    });

    tbody.addEventListener('click', function (e) {
      const copyBtn = e.target.closest('[data-mcopy]');
      if (copyBtn) {
        e.stopPropagation();
        copyRowContent(copyBtn.getAttribute('data-mcopy'));
        return;
      }
      const btn = e.target.closest('[data-mmenu]');
      if (!btn) return;
      e.stopPropagation();
      openMMenu(btn.getAttribute('data-mmenu'), btn);
    });

    const q = $('#mSearchInput');
    if (q) {
      let timer = null;
      q.addEventListener('input', function () {
        const v = q.value;
        clearTimeout(timer);
        timer = setTimeout(function () { state.mq = v; renderMemo(); }, 120);
      });
      q.addEventListener('search', function () { state.mq = q.value; renderMemo(); });
    }

    const addBtn = $('#mNewBtn');
    if (addBtn) addBtn.addEventListener('click', addMemo);

    const expBtn = $('#mExportBtn');
    if (expBtn) expBtn.addEventListener('click', exportMemos);

    const cardBtn = $('#mCardBtn');
    if (cardBtn) cardBtn.addEventListener('click', copyNamecardImage);

    const menu = $('#mMenu');
    if (menu) {
      menu.addEventListener('click', function (e) {
        const todayBtn = e.target.closest('[data-mtoday]');
        if (todayBtn) {
          const row = mFind(state.mMenuId);
          closeMMenu();
          if (row) setMemoToday(row);
          return;
        }
        const del = e.target.closest('[data-mdel]');
        if (del) {
          const row = mFind(state.mMenuId);
          closeMMenu();
          if (row) deleteMemo(row);
        }
      });
    }

    document.addEventListener('click', function (e) {
      if (!e.target.closest('#mMenu') && !e.target.closest('[data-mmenu]')) closeMMenu();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeMMenu();
    });
    const scroll = $('#memoScroll');
    if (scroll) scroll.addEventListener('scroll', closeMMenu);
    window.addEventListener('resize', closeMMenu);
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
    bindMemo();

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
