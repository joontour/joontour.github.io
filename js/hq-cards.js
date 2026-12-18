/* =============================================================
   준투어 비서실 — 📇 명함첩 (hq.html 「명함첩」 탭)
   -------------------------------------------------------------
   ▶ 데이터 : Supabase (joontour-board · public.business_cards)
   ▶ 권한  : site_admins 에 등록된 관리자만 읽기/쓰기 (RLS · is_admin())
   ▶ 열    : ★ | 이름 | 직급 | 회사명 | 핸드폰 번호 | 회사 전화번호 | 이메일 | 회사 주소 | 비고
   ▶ 정렬  : ★ 즐겨찾기 우선 → 이름 가나다순(localeCompare('ko'))
   ▶ 저장  : 셀을 고치고 Enter·Tab·포커스 아웃 하면 바로 DB에 자동 저장
   ▶ 전화  : 숫자만 쳐도 010-1234-5678 · 02-123-4567 · 1588-1234 자동 하이픈
   ▶ 저장  : 📥 엑셀 저장 → 지금 검색·필터에 걸린 명함을 UTF-8 BOM CSV 로
   ============================================================= */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://lexomgfpawzxqoqbzrfp.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxleG9tZ2ZwYXd6eHFvcWJ6cmZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMzk0NzYsImV4cCI6MjExMTcxNTQ3Nn0.bL-TJprbdzyIMvLMdZytcjaNebX-q2AG_EHWj4T-m6c';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var FIELDS = ['name', 'position', 'company', 'mobile', 'office_phone', 'email', 'address', 'note'];
  var PHONE_COLS = { mobile: 1, office_phone: 1 };
  var COLSPAN = 10;
  var MISSING = '명함첩 표를 아직 만들지 못했어요. 잠시 뒤 새로고침해 주세요.';

  var state = {
    sb: null,
    admin: false,
    rows: [],
    loaded: false,
    loading: false,
    visible: false,
    q: '',
    starOnly: false,
    adding: false,
    authChecked: false,
    bound: false
  };

  /* ---------------- 공통 유틸 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function digits(v) { return String(v == null ? '' : v).replace(/[^0-9]/g, ''); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function todayKST() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }
  function stampToday() { return todayKST().replace(/-/g, ''); }

  var toastTimer = null;
  function toast(msg, isError) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.style.background = isError ? '#7d2f22' : '';
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 3000);
  }

  /* 한국 전화번호 모양으로 하이픈 넣기 — 숫자만 넣어도 010-1234-5678 · 02-123-4567 ·
     031-123-4567 · 070-1234-5678 · 1588-1234 · +82 10-1234-5678.
     문자·*·# 등 전화번호가 아닌 값은 그대로 둔다(데이터를 바꾸지 않는다). */
  function fmtPhone(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    if (!/^[0-9()\-\s.+]+$/.test(s)) return s;
    var d = digits(s);
    if (!d) return s;
    var intl = false;
    if (/^\+?82/.test(s.replace(/\s+/g, ''))) {
      var rest = d.slice(2);
      if (rest.length >= 8) {
        d = rest.charAt(0) === '0' ? rest : '0' + rest;
        intl = true;
      }
    }
    /* 대표번호 1588-1234 · 1644-1234 */
    if (/^1[5-9]\d{2}/.test(d)) {
      if (d.length <= 4) return d;
      var p4 = d.slice(0, 4), r4 = d.slice(4);
      return r4.length <= 4 ? p4 + '-' + r4 : p4 + '-' + r4.slice(0, 4) + '-' + r4.slice(4);
    }
    /* 휴대전화 010-1234-5678 · 011-123-4567(10자리) */
    if (/^01\d/.test(d)) {
      if (d.length <= 3) return d;
      var p = d.slice(0, 3), r = d.slice(3);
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
      var r2 = d.slice(2);
      if (r2.length <= 3) return '02-' + r2;
      if (d.length <= 9) return '02-' + r2.slice(0, 3) + '-' + r2.slice(3);
      return '02-' + r2.slice(0, 4) + '-' + r2.slice(4, 8) + (r2.length > 8 ? '-' + r2.slice(8) : '');
    }
    /* 인터넷전화 0505-1234-5678 */
    if (/^050\d/.test(d)) {
      if (d.length <= 4) return d;
      var r3 = d.slice(4);
      if (r3.length <= 4) return d.slice(0, 4) + '-' + r3;
      return d.slice(0, 4) + '-' + r3.slice(0, 4) + (r3.length > 4 ? '-' + r3.slice(4) : '');
    }
    /* 지역번호 031-123-4567 · 031-1234-5678 · 070-1234-5678 · 060/080 */
    if (/^0[3-9]\d/.test(d)) {
      if (d.length <= 3) return d;
      var p5 = d.slice(0, 3), r5 = d.slice(3);
      if (r5.length <= 3) return p5 + '-' + r5;
      if (r5.length <= 7) return p5 + '-' + r5.slice(0, 3) + '-' + r5.slice(3);
      return p5 + '-' + r5.slice(0, 4) + (r5.length > 4 ? '-' + r5.slice(4) : '');
    }
    return intl ? d : s;
  }

  /* ---------------- 데이터 ---------------- */
  function normalize(r) {
    var o = { id: r.id, starred: r.starred === true, created_at: r.created_at || '', updated_at: r.updated_at || '' };
    FIELDS.forEach(function (f) { o[f] = r[f] == null ? '' : String(r[f]); });
    return o;
  }
  function find(id) {
    for (var i = 0; i < state.rows.length; i += 1) if (state.rows[i].id === id) return state.rows[i];
    return null;
  }
  function fieldValue(row, col) {
    if (col === 'starred') return row.starred ? '1' : '';
    return row[col] == null ? '' : String(row[col]);
  }

  /* ★ 즐겨찾기 우선 → 이름 가나다순 → 회사명 → 만든 순서 */
  function sortRows() {
    state.rows.sort(function (a, b) {
      if (a.starred !== b.starred) return a.starred ? -1 : 1;
      var c = String(a.name || '').localeCompare(String(b.name || ''), 'ko');
      if (c) return c;
      c = String(a.company || '').localeCompare(String(b.company || ''), 'ko');
      if (c) return c;
      return String(a.created_at || '').localeCompare(String(b.created_at || ''));
    });
  }

  function matchesQuery(row, q) {
    var s = String(q || '').trim().toLowerCase();
    if (!s) return true;
    var hay = FIELDS.map(function (f) { return String(row[f] || ''); }).join(' ').toLowerCase();
    if (hay.indexOf(s) >= 0) return true;
    /* 숫자만 친 검색어(01012345678 · 5678)는 하이픈을 빼고 두 전화번호와 비교 */
    if (/^[0-9\s\-()+]+$/.test(s)) {
      var d = digits(s);
      if (d) {
        var pd = digits(row.mobile) + ' ' + digits(row.office_phone);
        if (pd.indexOf(d) >= 0) return true;
      }
    }
    return false;
  }

  function filtered() {
    return state.rows.filter(function (r) {
      if (state.starOnly && !r.starred) return false;
      return matchesQuery(r, state.q);
    });
  }

  /* ---------------- 화면 ---------------- */
  function setGate(kind) {
    var gate = $('#cardGate');
    var sheet = $('#cardSheet');
    if (!gate || !sheet) return;
    if (!kind) { gate.hidden = true; sheet.hidden = false; return; }
    sheet.hidden = true;
    gate.hidden = false;
    var title = $('#cardGateTitle'), desc = $('#cardGateDesc'), btn = $('#cardGateBtn');
    if (kind === 'denied') {
      title.textContent = '관리자 권한이 없는 계정이에요';
      desc.textContent = '준투어 관리자로 등록된 이메일(joontour1@gmail.com · s695374@gmail.com)로 로그인해 주세요.';
      btn.textContent = '다른 계정으로 로그인';
    } else {
      title.textContent = '🔒 관리자 로그인 후 볼 수 있어요';
      desc.textContent = '명함첩은 관리자 계정으로만 열립니다. 준투어 탭에서 로그인하면 명함이 바로 불러와져요.';
      btn.textContent = '관리자 로그인하러 가기';
    }
  }

  function renderCount(shown, total) {
    var el = $('#cardCount');
    if (!el) return;
    el.innerHTML = shown === total
      ? '전체 <b>' + total.toLocaleString('ko-KR') + '</b>건'
      : '표시 <b>' + shown.toLocaleString('ko-KR') + '</b>건 · 전체 <b>' + total.toLocaleString('ko-KR') + '</b>건';
  }

  function renderError(msg) {
    var tbody = $('#cardRows');
    var text = /does not exist|42P01|Could not find the table|schema cache|relation/i.test(String(msg || ''))
      ? MISSING : ('명함첩을 불러오지 못했어요 · ' + esc(msg || '알 수 없는 오류'));
    if (tbody) {
      tbody.innerHTML = '<tr><td colspan="' + COLSPAN + '" class="cempty cempty--err">' + text + '</td></tr>';
    }
    var tf = $('#cardFoot'); if (tf) tf.innerHTML = '';
    renderCount(0, 0);
  }

  function cellInput(col, row, ci, opts) {
    var o = opts || {};
    return '<td data-ci="' + ci + '"' + (o.td ? ' class="' + o.td + '"' : '') + '>' +
      '<input class="cin" data-c="' + col + '" type="' + (o.type || 'text') + '" autocomplete="off" spellcheck="false"' +
      (o.inputmode ? ' inputmode="' + o.inputmode + '"' : '') +
      (o.maxlength ? ' maxlength="' + o.maxlength + '"' : '') +
      ' value="' + esc(row[col]) + '" aria-label="' + esc(o.label || col) + '"' +
      (o.title ? ' title="' + esc(o.title) + '"' : '') + '>' +
      '</td>';
  }

  function rowHtml(r) {
    return '<tr data-cid="' + esc(r.id) + '"' + (r.starred ? ' class="is-star"' : '') + '>' +
      '<td class="cstar-td"><button type="button" class="cstar' + (r.starred ? ' is-on' : '') + '" data-star="' + esc(r.id) + '"' +
        ' aria-pressed="' + (r.starred ? 'true' : 'false') + '" title="' + (r.starred ? '즐겨찾기 해제' : '즐겨찾기') + '" aria-label="즐겨찾기">' +
        (r.starred ? '★' : '☆') + '</button></td>' +
      cellInput('name', r, 0, { label: '이름', maxlength: 120 }) +
      cellInput('position', r, 1, { label: '직급', maxlength: 120 }) +
      cellInput('company', r, 2, { label: '회사명', maxlength: 200 }) +
      cellInput('mobile', r, 3, { label: '핸드폰 번호', type: 'tel', inputmode: 'tel', maxlength: 60 }) +
      cellInput('office_phone', r, 4, { label: '회사 전화번호', type: 'tel', inputmode: 'tel', maxlength: 60 }) +
      cellInput('email', r, 5, { label: '이메일', type: 'email', inputmode: 'email', maxlength: 200 }) +
      cellInput('address', r, 6, { label: '회사 주소', maxlength: 500 }) +
      '<td data-ci="7"><textarea class="cin" data-c="note" rows="1" spellcheck="false" maxlength="2000" aria-label="비고">' + esc(r.note) + '</textarea></td>' +
      '<td class="cdel-td"><button type="button" class="cdel" data-del="' + esc(r.id) + '" title="이 행 삭제" aria-label="명함 삭제">✕</button></td>' +
      '</tr>';
  }

  function autoSize(ta) {
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = Math.min(140, Math.max(34, ta.scrollHeight)) + 'px';
  }
  function autoSizeAll() { $$('#cardRows textarea.cin').forEach(autoSize); }

  function render() {
    var tbody = $('#cardRows');
    if (!tbody) return;
    var rows = filtered();
    renderCount(rows.length, state.rows.length);
    if (!rows.length) {
      var hasAny = state.rows.length > 0;
      var msg = hasAny
        ? (state.starOnly && state.q ? '검색어와 ★ 즐겨찾기 조건에 맞는 명함이 없습니다.' : state.starOnly ? '★ 즐겨찾기한 명함이 없습니다. 별을 눌러 표시해 보세요.' : '검색어에 맞는 명함이 없습니다.')
        : '아직 명함이 없습니다. <b>+ 명함 추가</b>로 첫 명함을 적어 보세요.';
      tbody.innerHTML = '<tr><td colspan="' + COLSPAN + '" class="cempty">' + msg + '</td></tr>';
      var tf0 = $('#cardFoot');
      if (tf0) tf0.innerHTML = '';
      return;
    }
    tbody.innerHTML = rows.map(rowHtml).join('');
    autoSizeAll();
    renderFoot(rows, state.rows.length);
  }

  function renderFoot(rows, total) {
    var tf = $('#cardFoot');
    if (!tf) return;
    var star = state.rows.filter(function (r) { return r.starred; }).length;
    var label = total > rows.length
      ? '표시 ' + rows.length + '건 · 전체 ' + total.toLocaleString('ko-KR') + '건'
      : rows.length + '건';
    tf.innerHTML = '<tr class="cfoot">' +
      '<td colspan="4">' + label + '</td>' +
      '<td colspan="' + (COLSPAN - 4) + '">★ 즐겨찾기 ' + star + '개 · ★ 우선 → 이름 가나다순</td>' +
      '</tr>';
  }

  /* ---------------- 저장 상태 표시 ---------------- */
  var savingCount = 0;
  function markSaving() {
    savingCount += 1;
    var el = $('#cardSave'), tx = $('#cardSaveText');
    if (el) el.className = 'csave is-saving';
    if (tx) tx.textContent = '저장 중…';
  }
  function markSaved() {
    savingCount = Math.max(0, savingCount - 1);
    if (savingCount > 0) return;
    var el = $('#cardSave'), tx = $('#cardSaveText');
    if (el) el.className = 'csave';
    if (tx) tx.textContent = '저장됨';
  }
  function markError() {
    savingCount = Math.max(0, savingCount - 1);
    var el = $('#cardSave'), tx = $('#cardSaveText');
    if (el) el.className = 'csave is-error';
    if (tx) tx.textContent = '저장 실패';
  }

  /* ---------------- 셀 저장 큐 ---------------- */
  var queues = new Map();
  function queuePatch(id, patch) {
    var item = queues.get(id) || { data: {}, busy: false };
    Object.assign(item.data, patch);
    queues.set(id, item);
    if (!item.busy) runQueue(id);
  }
  async function runQueue(id) {
    var item = queues.get(id);
    if (!item || item.busy) return;
    item.busy = true;
    markSaving();
    while (Object.keys(item.data).length) {
      var data = item.data;
      item.data = {};
      var res = await state.sb.from('business_cards').update(data).eq('id', id);
      if (res.error && /JWT|token|401/i.test(String(res.error.message || '') + ' ' + String(res.error.code || ''))) {
        try { await state.sb.auth.refreshSession(); } catch (e) {}
        res = await state.sb.from('business_cards').update(data).eq('id', id);
      }
      if (res.error) {
        toast('명함을 저장하지 못했습니다: ' + res.error.message, true);
        markError();
        Object.assign(item.data, data, item.data);
        break;
      }
    }
    item.busy = false;
    if (!Object.keys(item.data).length) markSaved();
  }

  /* ---------------- 셀 커밋 ---------------- */
  function commit(el) {
    var tr = el.closest('tr');
    if (!tr || !tr.dataset.cid) return { sort: false };
    var row = find(tr.dataset.cid);
    if (!row) return { sort: false };
    var col = el.dataset.c;
    if (FIELDS.indexOf(col) < 0) return { sort: false };
    var prev = el.dataset.prev != null ? el.dataset.prev : fieldValue(row, col);
    var raw = String(el.value == null ? '' : el.value).trim();
    var next = PHONE_COLS[col] ? fmtPhone(raw) : raw;
    el.value = next;
    el.dataset.prev = next;
    if (col === 'note') autoSize(el);
    if (next === prev) return { sort: false };
    row[col] = next;
    var patch = {}; patch[col] = next;
    queuePatch(row.id, patch);
    return { sort: col === 'name' };
  }

  function cellEl(rowId, col) {
    var tr = $('#cardRows tr[data-cid="' + rowId + '"]');
    return tr ? tr.querySelector('[data-c="' + col + '"]') : null;
  }
  function rowsTrs() { return $$('#cardRows tr[data-cid]'); }

  function focusCell(tr, col, atEnd) {
    if (!tr) return null;
    var el = tr.querySelector('[data-c="' + col + '"]');
    if (!el) return null;
    el.focus();
    try {
      if (el.tagName === 'TEXTAREA' || atEnd) { var l = el.value.length; el.setSelectionRange(l, l); }
      else el.select();
    } catch (e) {}
    return el;
  }

  function moveRow(el, dir) {
    var tr = el.closest('tr');
    if (!tr) return false;
    var list = rowsTrs();
    var i = list.indexOf(tr);
    var next = list[i + dir];
    if (!next) return false;
    focusCell(next, el.dataset.c, false);
    return true;
  }

  function nextCell(el) {
    var td = el.closest('td'), tr = el.closest('tr');
    if (!td || !tr) return;
    var d = td.nextElementSibling;
    while (d) {
      var f = d.querySelector ? d.querySelector('.cin') : null;
      if (f) { f.focus(); try { f.select(); } catch (e) {} return; }
      d = d.nextElementSibling;
    }
    var list = rowsTrs();
    var i = list.indexOf(tr);
    if (i >= 0 && list[i + 1]) focusCell(list[i + 1], 'name', false);
  }

  function prevCell(el) {
    var td = el.closest('td'), tr = el.closest('tr');
    if (!td || !tr) return;
    var d = td.previousElementSibling;
    while (d) {
      var f = d.querySelector ? d.querySelector('.cin') : null;
      if (f) { f.focus(); try { f.select(); } catch (e) {} return; }
      d = d.previousElementSibling;
    }
    var list = rowsTrs();
    var i = list.indexOf(tr);
    if (i > 0) {
      var f2 = list[i - 1].querySelector('[data-c="note"]');
      if (f2) { f2.focus(); try { var l = f2.value.length; f2.setSelectionRange(l, l); } catch (e) {} }
    }
  }

  function neighbor(el, dir) {
    var td = el.closest('td');
    if (!td) return null;
    var d = dir < 0 ? td.previousElementSibling : td.nextElementSibling;
    while (d) {
      var f = d.querySelector ? d.querySelector('.cin') : null;
      if (f) return f;
      d = dir < 0 ? d.previousElementSibling : d.nextElementSibling;
    }
    return null;
  }

  function caretAtEdge(el, dir) {
    var len = (el.value || '').length;
    var s = 0, e = len;
    try { s = el.selectionStart; e = el.selectionEnd; } catch (err) { return true; }
    if (s == null || e == null) return true;
    if (s === 0 && e === len) return true;
    return dir < 0 ? (s === 0 && e === 0) : (s === len && e === len);
  }
  function textareaAtEdge(el, side) {
    var v = el.value || '';
    var s = 0, e = v.length;
    try { s = el.selectionStart; e = el.selectionEnd; } catch (err) { return true; }
    if (s == null || e == null) return true;
    if (s === 0 && e === v.length) return true;
    if (side === 'start') return s === 0 || v.lastIndexOf('\n', s - 1) === -1;
    return e === v.length || v.indexOf('\n', e) === -1;
  }
  function arrowKeys(el, e, goV, goH) {
    var key = e.key;
    var vertical = key === 'ArrowUp' || key === 'ArrowDown';
    if (!vertical && key !== 'ArrowLeft' && key !== 'ArrowRight') return false;
    if (e.altKey || e.ctrlKey || e.metaKey) return false;
    var dir = (key === 'ArrowUp' || key === 'ArrowLeft') ? -1 : 1;
    if (el.tagName === 'TEXTAREA') {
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

  /* ---------------- 추가·삭제·즐겨찾기 ---------------- */
  function setBusy(btn, on, text) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.textContent; btn.disabled = true; btn.textContent = text || '처리 중…'; }
    else { btn.disabled = false; if (btn.dataset.label) btn.textContent = btn.dataset.label; }
  }

  async function addCard() {
    if (state.adding || !state.admin) return;
    state.adding = true;
    var btn = $('#cardAddBtn');
    setBusy(btn, true, '추가 중…');
    try {
      var res = await state.sb.from('business_cards').insert({ starred: false }).select().single();
      if (res.error) {
        var missing = /does not exist|42P01|Could not find the table|schema cache/i.test(String(res.error.message || ''));
        toast(missing ? MISSING : ('명함을 추가하지 못했습니다: ' + res.error.message), true);
        return;
      }
      var row = normalize(res.data);
      state.rows.push(row);
      if (state.q) { state.q = ''; var qi = $('#cardSearch'); if (qi) qi.value = ''; }
      if (state.starOnly) { state.starOnly = false; syncStarOnly(); }
      sortRows();
      render();
      var tr = $('#cardRows tr[data-cid="' + row.id + '"]');
      if (tr) {
        try { tr.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
        focusCell(tr, 'name', false);
      }
      toast('명함을 추가했습니다 · 이름부터 적어 주세요');
    } finally {
      state.adding = false;
      setBusy(btn, false);
    }
  }

  async function toggleStar(row) {
    var next = !row.starred;
    row.starred = next;
    sortRows();
    render();
    markSaving();
    var res = await state.sb.from('business_cards').update({ starred: next }).eq('id', row.id);
    if (res.error) {
      row.starred = !next;
      sortRows();
      render();
      markError();
      toast('즐겨찾기를 저장하지 못했습니다: ' + res.error.message, true);
      return;
    }
    markSaved();
    toast(next ? '★ 즐겨찾기에 올렸습니다 · 맨 위에 고정돼요' : '즐겨찾기를 해제했습니다');
  }

  async function deleteCard(row) {
    var label = (row.name || '이름 없음') + (row.company ? ' · ' + row.company : '') + (row.mobile ? ' · ' + row.mobile : '');
    if (!window.confirm('이 명함 행을 삭제할까요?\n\n' + label + '\n\n삭제하면 되돌릴 수 없습니다.')) return;
    var res = await state.sb.from('business_cards').delete().eq('id', row.id);
    if (res.error) { toast('삭제하지 못했습니다: ' + res.error.message, true); return; }
    state.rows = state.rows.filter(function (r) { return r.id !== row.id; });
    render();
    toast('명함 행을 삭제했습니다');
  }

  /* ---------------- 붙여넣기 (Ctrl+V, 엑셀 여러 칸) ---------------- */
  function pasteValue(col, raw) {
    var text = String(raw == null ? '' : raw).trim();
    var p = {};
    p[col] = PHONE_COLS[col] ? fmtPhone(text) : text;
    return p;
  }

  async function pasteBlock(el, text) {
    var tr0 = el.closest('tr');
    var td0 = el.closest('td');
    var list = rowsTrs();
    var startRow = list.indexOf(tr0);
    var startCol = td0 && td0.dataset.ci != null ? Number(td0.dataset.ci) : -1;
    if (startRow < 0 || startCol < 0) return;

    var lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    if (!lines.length) return;
    var matrix = lines.map(function (l) { return l.split('\t'); });

    var stats = { cells: 0, rows: 0 };
    function build(cells, into) {
      cells.forEach(function (raw, ci) {
        var idx = startCol + ci;
        if (idx >= FIELDS.length) return;
        var val = String(raw == null ? '' : raw).trim();
        if (!val) return;
        Object.assign(into, pasteValue(FIELDS[idx], val));
        stats.cells += 1;
      });
    }

    var targets = list.slice(startRow).map(function (tr) { return find(tr.dataset.cid); }).filter(Boolean);
    markSaving();
    var failed = 0;

    var exist = Math.min(matrix.length, targets.length);
    for (var i = 0; i < exist; i += 1) {
      var row = targets[i];
      var patch = {};
      build(matrix[i], patch);
      if (!Object.keys(patch).length) continue;
      var res = await state.sb.from('business_cards').update(patch).eq('id', row.id);
      if (res.error) { failed += 1; continue; }
      Object.keys(patch).forEach(function (k) { row[k] = patch[k]; });
      stats.rows += 1;
    }

    var rest = matrix.slice(exist);
    if (rest.length) {
      var payloads = rest.map(function (cells) {
        var p = { starred: false };
        build(cells, p);
        return p;
      });
      var res2 = await state.sb.from('business_cards').insert(payloads).select();
      if (res2.error) {
        failed += payloads.length;
        toast('붙여넣은 줄을 저장하지 못했습니다: ' + res2.error.message, true);
      } else {
        (res2.data || []).forEach(function (r) { state.rows.push(normalize(r)); });
        stats.rows += (res2.data || []).length;
      }
    }

    sortRows();
    render();
    if (stats.rows) {
      markSaved();
      toast(stats.rows + '줄 · ' + stats.cells + '칸을 붙여넣었습니다');
    } else if (!failed) {
      markSaved();
      toast('붙여넣을 값이 없습니다', true);
    }
    if (failed) { markError(); toast(failed + '줄은 저장하지 못했습니다', true); }
  }

  /* ---------------- 📥 엑셀 저장 (UTF-8 BOM CSV) ---------------- */
  function csvCell(v) {
    var s = v == null ? '' : String(v);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  /* 0으로 시작하는 전화번호는 ="010-..." 로 적어 엑셀이 앞자리 0을 지우지 않게 */
  function csvText(v) {
    var s = v == null ? '' : String(v).trim();
    if (!s) return '';
    var d = digits(s);
    if (/^[0-9+\-() ]+$/.test(s) && d.charAt(0) === '0') return '="' + s + '"';
    return s;
  }
  function downloadCsv(filename, header, rows) {
    var lines = [header.map(csvCell).join(',')];
    rows.forEach(function (r) { lines.push(r.map(csvCell).join(',')); });
    var text = '\uFEFF' + lines.join('\r\n') + '\r\n';
    var blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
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
  function exportCards() {
    if (!state.loaded) { toast('명함첩을 아직 불러오지 못했습니다', true); return; }
    var rows = filtered();
    if (!rows.length) { toast('내려받을 명함이 없습니다', true); return; }
    var header = ['★', '이름', '직급', '회사명', '핸드폰 번호', '회사 전화번호', '이메일', '회사 주소', '비고'];
    var body = rows.map(function (r) {
      return [r.starred ? '★' : '', r.name, r.position, r.company, csvText(r.mobile), csvText(r.office_phone), r.email, r.address, r.note];
    });
    downloadCsv('준투어_명함첩_' + stampToday() + '.csv', header, body);
    toast('명함 ' + rows.length.toLocaleString('ko-KR') + '건을 엑셀(CSV)로 내려받았습니다');
  }

  function syncStarOnly() {
    var b = $('#cardStarOnly');
    if (!b) return;
    b.classList.toggle('is-on', state.starOnly);
    b.setAttribute('aria-pressed', state.starOnly ? 'true' : 'false');
  }

  /* ---------------- 이벤트 ---------------- */
  function bind() {
    if (state.bound) return;
    state.bound = true;
    var tbody = $('#cardRows');
    if (!tbody) return;

    tbody.addEventListener('focusin', function (e) {
      var el = e.target;
      if (!el.classList || !el.classList.contains('cin')) return;
      var tr0 = el.closest('tr');
      var row0 = tr0 && tr0.dataset.cid ? find(tr0.dataset.cid) : null;
      el.dataset.prev = row0 ? fieldValue(row0, el.dataset.c) : el.value;
      if (el.tagName !== 'TEXTAREA') { try { el.select(); } catch (err) {} }
    });

    tbody.addEventListener('input', function (e) {
      var el = e.target;
      if (!el.classList || !el.classList.contains('cin')) return;
      var col = el.dataset.c;
      if (PHONE_COLS[col]) {
        /* 숫자만 쳐도 010-1234-5678 처럼 하이픈이 들어간다 — 커서는 보던 자리의 숫자 뒤에 그대로 */
        var raw = el.value;
        var f = fmtPhone(raw);
        if (f !== raw) {
          var pos = null;
          try { pos = el.selectionStart; } catch (err) {}
          var before = pos == null ? null : digits(raw.slice(0, pos)).length;
          el.value = f;
          if (before != null) {
            var idx = 0;
            if (before > 0) {
              var cnt = 0; idx = f.length;
              for (var i = 0; i < f.length; i += 1) {
                var ch = f.charAt(i);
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
      if (el.tagName === 'TEXTAREA') autoSize(el);
    });

    tbody.addEventListener('focusout', function (e) {
      var el = e.target;
      if (!el.classList || !el.classList.contains('cin')) return;
      var res = commit(el);
      /* 같은 표 안(별·삭제 버튼 포함)으로 포커스가 옮겨 갈 때는 다시 그리지 않는다 —
         누르려던 버튼이 다시 그리기에 사라지지 않도록. 정렬은 그 버튼 처리 쪽에서 한다. */
      if (res.sort && !(e.relatedTarget && tbody.contains(e.relatedTarget))) { sortRows(); render(); }
    });

    tbody.addEventListener('paste', function (e) {
      var el = e.target;
      if (!el.classList || !el.classList.contains('cin')) return;
      var cb = e.clipboardData || window.clipboardData;
      var text = cb ? cb.getData('text/plain') : '';
      if (!text) return;
      var probe = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
      if (probe.indexOf('\t') < 0 && probe.indexOf('\n') < 0) return;
      /* 비고(여러 줄 칸)에 탭 없이 여러 줄을 붙이면 칸 안 줄바꿈으로 둔다 */
      if (el.tagName === 'TEXTAREA' && probe.indexOf('\t') < 0) return;
      e.preventDefault();
      pasteBlock(el, text);
    });

    tbody.addEventListener('keydown', function (e) {
      var el = e.target;
      if (!el.classList || !el.classList.contains('cin')) return;
      var key = e.key;
      var isArea = el.tagName === 'TEXTAREA';

      if (key === 'Enter') {
        if (isArea && (e.shiftKey || e.altKey)) {
          if (e.altKey) {
            e.preventDefault();
            var s0 = el.selectionStart, s1 = el.selectionEnd;
            if (typeof s0 === 'number' && typeof s1 === 'number') {
              el.value = el.value.slice(0, s0) + '\n' + el.value.slice(s1);
              try { el.setSelectionRange(s0 + 1, s0 + 1); } catch (err) {}
            } else { el.value += '\n'; }
          }
          autoSize(el);
          return;
        }
        e.preventDefault();
        var rowId = el.closest('tr') && el.closest('tr').dataset.cid;
        var col = el.dataset.c;
        var res = commit(el);
        var live = el;
        if (res.sort) { sortRows(); render(); live = cellEl(rowId, col) || el; }
        if (live && live.focus) live.focus();
        if (live) moveRow(live, e.shiftKey ? -1 : 1);
        return;
      }
      if (key === 'Tab') {
        e.preventDefault();
        var rid = el.closest('tr') && el.closest('tr').dataset.cid;
        var c = el.dataset.c;
        var r2 = commit(el);
        var live2 = el;
        if (r2.sort) { sortRows(); render(); live2 = cellEl(rid, c) || el; }
        if (e.shiftKey) prevCell(live2); else nextCell(live2);
        return;
      }
      if (key === 'Escape') {
        e.preventDefault();
        var tr = el.closest('tr');
        var row = tr && tr.dataset.cid ? find(tr.dataset.cid) : null;
        if (row) {
          var cc = el.dataset.c;
          el.value = row[cc] == null ? '' : String(row[cc]);
          el.dataset.prev = fieldValue(row, cc);
          if (isArea) autoSize(el);
        }
        el.blur();
        return;
      }
      if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
        var goH = function (el2, dir2) {
          var n = neighbor(el2, dir2);
          if (!n) return false;
          n.focus();
          try {
            if (dir2 < 0) { var l = n.value.length; n.setSelectionRange(l, l); }
            else n.setSelectionRange(0, 0);
          } catch (err) {}
          return true;
        };
        if (arrowKeys(el, e, moveRow, goH)) return;
      }
    });

    tbody.addEventListener('click', function (e) {
      var star = e.target.closest('[data-star]');
      if (star) {
        var row = find(star.getAttribute('data-star'));
        if (row) toggleStar(row);
        return;
      }
      var del = e.target.closest('[data-del]');
      if (del) {
        var row2 = find(del.getAttribute('data-del'));
        if (row2) deleteCard(row2);
      }
    });

    var q = $('#cardSearch');
    if (q) {
      var timer = null;
      q.addEventListener('input', function () {
        var v = q.value;
        clearTimeout(timer);
        timer = setTimeout(function () { state.q = v; render(); }, 120);
      });
      q.addEventListener('search', function () { state.q = q.value; render(); });
    }

    var starOnly = $('#cardStarOnly');
    if (starOnly) starOnly.addEventListener('click', function () {
      state.starOnly = !state.starOnly;
      syncStarOnly();
      render();
    });

    var addBtn = $('#cardAddBtn');
    if (addBtn) addBtn.addEventListener('click', addCard);

    var expBtn = $('#cardExport');
    if (expBtn) expBtn.addEventListener('click', exportCards);

    var gateBtn = $('#cardGateBtn');
    if (gateBtn) gateBtn.addEventListener('click', function () {
      var tab = document.getElementById('tab-tour');
      if (tab) tab.click();
    });
  }

  /* ---------------- 로그인·불러오기 ---------------- */
  function getSb() {
    if (state.sb) return state.sb;
    if (window.jtSb) { state.sb = window.jtSb; return state.sb; }
    if (!window.supabase || !window.supabase.createClient) return null;
    state.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });
    return state.sb;
  }

  async function loadCards() {
    if (state.loading) return;
    state.loading = true;
    var tbody = $('#cardRows');
    if (tbody && !state.loaded) {
      tbody.innerHTML = '<tr><td colspan="' + COLSPAN + '" class="cempty">명함첩을 불러오는 중…</td></tr>';
    }
    try {
      var res = await state.sb.from('business_cards').select('*').order('created_at', { ascending: true });
      if (res.error && /JWT|token|401|expired/i.test(String(res.error.message || '') + ' ' + String(res.error.code || ''))) {
        try { await state.sb.auth.refreshSession(); } catch (e) {}
        res = await state.sb.from('business_cards').select('*').order('created_at', { ascending: true });
      }
      if (res.error) throw res.error;
      state.rows = (res.data || []).map(normalize);
      state.loaded = true;
      sortRows();
      render();
      markSaved();
    } catch (e) {
      state.loaded = false;
      renderError(e && e.message ? e.message : String(e));
    } finally {
      state.loading = false;
    }
  }

  async function checkAuth() {
    var sb = getSb();
    if (!sb) {
      setGate('login');
      var d = $('#cardGateDesc');
      if (d) d.textContent = '데이터 연결 모듈을 불러오지 못했어요. 새로고침해 주세요.';
      return;
    }
    try {
      var res = await sb.auth.getSession();
      var session = res && res.data ? res.data.session : null;
      if (!session || !session.user) {
        state.admin = false; state.rows = []; state.loaded = false;
        setGate('login');
        return;
      }
      var r = await sb.rpc('is_admin');
      if (r.error || r.data !== true) {
        state.admin = false; state.rows = []; state.loaded = false;
        setGate('denied');
        return;
      }
      state.admin = true;
      setGate(null);
      await loadCards();
    } catch (e) {
      state.admin = false;
      setGate('login');
    }
  }

  function onAuthLater() {
    setTimeout(function () {
      if (!state.visible) return;
      if (!state.admin) checkAuth();
      else loadCards();
    }, 0);
  }

  function start() {
    getSb();
    bind();
    if (state.sb && state.sb.auth && state.sb.auth.onAuthStateChange) {
      state.sb.auth.onAuthStateChange(function (event) {
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') onAuthLater();
        if (event === 'SIGNED_OUT') {
          state.admin = false; state.rows = []; state.loaded = false;
          if (state.visible) setGate('login');
        }
      });
    }
    /* #cards 로 바로 들어온 경우 — hq.html 의 setTab 이 이 스크립트보다 먼저 돈다 */
    var panel = document.getElementById('panel-cards');
    if (panel && panel.classList.contains('is-on') && !panel.hasAttribute('hidden')) {
      state.visible = true;
      checkAuth();
    }
  }

  /* hq.html 의 setTab 이 명함첩 탭을 열 때 호출 */
  window.hqCards = {
    show: function () {
      state.visible = true;
      checkAuth();
    },
    hide: function () { state.visible = false; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
