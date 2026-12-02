/* =============================================================
   준투어 — 내부 예약·입금 관리 (admin.html)
   -------------------------------------------------------------
   ▶ 데이터 : Supabase (joontour-board 프로젝트 · public.bookings)
   ▶ 권한  : site_admins 에 등록된 관리자 이메일만 읽기/쓰기 (RLS 로 서버에서 차단)
   ▶ 공개 메뉴에는 이 페이지 링크를 넣지 않습니다. robots.txt 에서도 막습니다.
   ============================================================= */
(function () {
  'use strict';

  const SUPABASE_URL = 'https://lexomgfpawzxqoqbzrfp.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxleG9tZ2ZwYXd6eHFvcWJ6cmZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMzk0NzYsImV4cCI6MjExMTcxNTQ3Nn0.bL-TJprbdzyIMvLMdZytcjaNebX-q2AG_EHWj4T-m6c';

  const STATUSES = [
    { key: '상담·가예약', cls: 'st-consult' },
    { key: '계약금 입금', cls: 'st-deposit' },
    { key: '완납', cls: 'st-paid' },
    { key: '여행완료', cls: 'st-done' },
    { key: '취소', cls: 'st-cancel' }
  ];
  const STATUS_CLS = STATUSES.reduce(function (m, s) { m[s.key] = s.cls; return m; }, {});

  const $ = function (sel) { return document.querySelector(sel); };
  const $$ = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };

  const state = {
    sb: null,
    user: null,
    isAdmin: false,
    rows: [],
    status: 'all',
    month: 'all',
    q: '',
    editing: null,
    busy: false,
    authMode: 'login'
  };

  /* ---------------- 공통 유틸 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function num(v) { const n = Number(v); return isFinite(n) ? n : 0; }
  function won(v) { return num(v).toLocaleString('ko-KR'); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function fmtDate(v) {
    if (!v) return '';
    const parts = String(v).split('-');
    if (parts.length < 3) return v;
    return parts[0] + '.' + parts[1] + '.' + parts[2];
  }
  function monthOf(v) { return v ? String(v).slice(0, 7) : ''; }
  function monthLabel(m) {
    const p = m.split('-');
    return p[0] + '년 ' + Number(p[1]) + '월';
  }
  function paidOf(r) { return num(r.deposit_amount) + num(r.balance_amount); }
  function dueOf(r) { return Math.max(0, num(r.total_amount) - paidOf(r)); }
  function digits(v) { return String(v == null ? '' : v).replace(/[^0-9]/g, ''); }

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
    if (name !== 'app') { $('#modal').hidden = true; }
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
        : '예약·입금 관리는 관리자 계정으로만 열립니다.';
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
      setAuthMode('login');
      setView('login');
    }
  }

  async function signOut() {
    try { await state.sb.auth.signOut(); } catch (e) {}
    state.rows = [];
    setAuthMode('login');
    setView('login');
  }

  /* ---------------- 데이터 ---------------- */
  async function loadBookings() {
    const tbody = $('#tableBody');
    tbody.innerHTML = '<tr><td colspan="11" class="loading">예약을 불러오는 중…</td></tr>';
    $('#cardList').innerHTML = '<div class="loading">예약을 불러오는 중…</div>';
    $('#emptyBox').innerHTML = '';

    const res = await state.sb.from('bookings').select('*').order('created_at', { ascending: false });
    if (res.error) {
      tbody.innerHTML = '';
      $('#cardList').innerHTML = '';
      $('#emptyBox').innerHTML = '<div class="empty"><div class="empty__mark">!</div><h3>예약을 불러오지 못했습니다</h3><p>' + esc(res.error.message) + '</p></div>';
      toast('목록을 불러오지 못했습니다', true);
      return;
    }
    state.rows = (res.data || []).slice().sort(function (a, b) {
      const ad = a.depart_date || '';
      const bd = b.depart_date || '';
      if (ad && bd && ad !== bd) return ad < bd ? 1 : -1;
      if (ad && !bd) return -1;
      if (!ad && bd) return 1;
      return String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });
    renderMonthOptions();
    render();
  }

  function scopedByMonthAndQuery() {
    const q = state.q.trim().toLowerCase();
    return state.rows.filter(function (r) {
      if (state.month !== 'all' && monthOf(r.depart_date) !== state.month) return false;
      if (!q) return true;
      const hay = [
        r.customer_name, r.phone, r.course, r.memo, r.depositor, r.status
      ].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }

  function visibleRows() {
    const base = scopedByMonthAndQuery();
    if (state.status === 'all') return base;
    return base.filter(function (r) { return r.status === state.status; });
  }

  function renderMonthOptions() {
    const sel = $('#monthFilter');
    const months = {};
    state.rows.forEach(function (r) { const m = monthOf(r.depart_date); if (m) months[m] = true; });
    const list = Object.keys(months).sort().reverse();
    if (state.month !== 'all' && list.indexOf(state.month) < 0) state.month = 'all';
    let html = '<option value="all">전체 월</option>';
    list.forEach(function (m) {
      html += '<option value="' + m + '"' + (state.month === m ? ' selected' : '') + '>' + monthLabel(m) + '</option>';
    });
    sel.innerHTML = html;
  }

  function render() {
    renderTabs();
    const base = scopedByMonthAndQuery();
    const rows = visibleRows();
    renderSummary(rows, base.length);
    renderList(rows);
  }

  function renderTabs() {
    const base = scopedByMonthAndQuery();
    const counts = { all: base.length };
    STATUSES.forEach(function (s) { counts[s.key] = 0; });
    base.forEach(function (r) { if (counts[r.status] != null) counts[r.status] += 1; });

    let html = '<button class="tab' + (state.status === 'all' ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' + (state.status === 'all') + '" data-status="all">전체<span class="tab__n">' + counts.all + '</span></button>';
    STATUSES.forEach(function (s) {
      html += '<button class="tab' + (state.status === s.key ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' + (state.status === s.key) + '" data-status="' + esc(s.key) + '">' + esc(s.key) + '<span class="tab__n">' + counts[s.key] + '</span></button>';
    });
    $('#statusTabs').innerHTML = html;
  }

  function renderSummary(rows, baseCount) {
    let total = 0, paid = 0, due = 0, deposit = 0, balance = 0, pax = 0;
    rows.forEach(function (r) {
      total += num(r.total_amount);
      deposit += num(r.deposit_amount);
      balance += num(r.balance_amount);
      paid += paidOf(r);
      due += dueOf(r);
      pax += num(r.pax);
    });

    $('#sumCount').innerHTML = rows.length + '<small>건</small>';
    const scopeLabel = state.status === 'all' ? '전체' : state.status;
    $('#sumCountSub').textContent = scopeLabel + (state.month === 'all' ? ' · 전체 월' : ' · ' + monthLabel(state.month)) + (state.q.trim() ? ' · 검색 적용' : '');
    $('#sumTotal').innerHTML = won(total) + '<small>원</small>';
    $('#sumPax').textContent = '여행 인원 ' + pax + '명';
    $('#sumPaid').innerHTML = won(paid) + '<small>원</small>';
    $('#sumPaidSub').textContent = '계약금 ' + won(deposit) + ' · 잔금 ' + won(balance);
    $('#sumDue').innerHTML = won(due) + '<small>원</small>';
    $('#dueCard').classList.toggle('is-zero', due <= 0);
    $('#sumDueSub').textContent = due > 0 ? rows.filter(function (r) { return dueOf(r) > 0; }).length + '건 미수' : '미수금 없음';

    $('#listNote').textContent = baseCount + '건 중 ' + rows.length + '건 표시 · 출발일 기준 정리';
  }

  function statusSelect(r) {
    let html = '<select class="status-select ' + (STATUS_CLS[r.status] || '') + '" data-id="' + esc(r.id) + '" aria-label="' + esc(r.customer_name) + ' 상태 변경">';
    STATUSES.forEach(function (s) {
      html += '<option value="' + esc(s.key) + '"' + (r.status === s.key ? ' selected' : '') + '>' + esc(s.key) + '</option>';
    });
    html += '</select>';
    return html;
  }

  function renderList(rows) {
    const tbody = $('#tableBody');
    const cards = $('#cardList');
    const empty = $('#emptyBox');

    if (!rows.length) {
      tbody.innerHTML = '';
      cards.innerHTML = '';
      const hasAny = state.rows.length > 0;
      empty.innerHTML = hasAny
        ? '<div class="empty"><div class="empty__mark">⌕</div><h3>조건에 맞는 예약이 없습니다</h3><p>상태·월·검색어를 바꿔 보세요.</p></div>'
        : '<div class="empty"><div class="empty__mark">＋</div><h3>아직 등록된 예약이 없습니다</h3><p>상담이 들어오면 <b>새 예약</b>으로 한 건씩 쌓아 두세요.<br>계약금·잔금을 적으면 미수금이 자동으로 계산됩니다.</p><button class="btn btn--primary" type="button" data-new="1">첫 예약 등록하기</button></div>';
      return;
    }
    empty.innerHTML = '';

    let tr = '';
    let card = '';
    rows.forEach(function (r) {
      const due = dueOf(r);
      const dueCls = due > 0 ? 'due' : 'due is-zero';
      const memo = r.memo ? String(r.memo).replace(/\s+/g, ' ') : '';
      tr += '<tr>' +
        '<td>' + (r.depart_date ? fmtDate(r.depart_date) + (r.return_date ? '<div class="muted">~ ' + fmtDate(r.return_date) + '</div>' : '') : '<span class="muted">미정</span>') + '</td>' +
        '<td>' + statusSelect(r) + '</td>' +
        '<td class="name">' + esc(r.customer_name) + '</td>' +
        '<td>' + (r.phone ? '<a href="tel:' + esc(digits(r.phone)) + '">' + esc(r.phone) + '</a>' : '<span class="muted">—</span>') + '</td>' +
        '<td>' + (r.course ? esc(r.course) : '<span class="muted">—</span>') + '</td>' +
        '<td class="num">' + (r.pax ? esc(r.pax) : '<span class="muted">—</span>') + '</td>' +
        '<td class="num">' + won(r.total_amount) + '</td>' +
        '<td class="num">' + won(paidOf(r)) + '</td>' +
        '<td class="num ' + (due > 0 ? 'due' : 'due is-zero') + '">' + won(due) + '</td>' +
        '<td class="memo-cell"><span title="' + esc(memo) + '">' + (memo ? esc(memo) : '<span class="muted">—</span>') + '</span></td>' +
        '<td><div class="row-actions"><button class="btn btn--ghost btn--sm" type="button" data-edit="' + esc(r.id) + '">수정</button></div></td>' +
        '</tr>';

      card += '<article class="bcard">' +
        '<div class="bcard__top">' + statusSelect(r) +
        '<span class="bcard__name">' + esc(r.customer_name) + '</span>' +
        '<span class="bcard__date">' + (r.depart_date ? fmtDate(r.depart_date) : '출발일 미정') + '</span></div>' +
        '<div class="bcard__meta">' +
        (r.course ? '<span>' + esc(r.course) + '</span>' : '') +
        (r.pax ? '<span>' + esc(r.pax) + '명</span>' : '') +
        (r.phone ? '<span>' + esc(r.phone) + '</span>' : '') +
        '</div>' +
        '<div class="bcard__money">' +
        '<div>총 금액<strong>' + won(r.total_amount) + '</strong></div>' +
        '<div>입금<strong>' + won(paidOf(r)) + '</strong></div>' +
        '<div class="' + dueCls + '">미수금<strong>' + won(due) + '</strong></div>' +
        '</div>' +
        (memo ? '<div class="bcard__memo">' + esc(memo) + '</div>' : '') +
        '<div class="bcard__actions"><button class="btn btn--ghost btn--sm" type="button" data-edit="' + esc(r.id) + '">수정</button></div>' +
        '</article>';
    });

    tbody.innerHTML = tr;
    cards.innerHTML = card;
  }

  /* ---------------- 모달 ---------------- */
  function moneyInput(el) {
    const d = digits(el.value);
    el.value = d ? Number(d).toLocaleString('ko-KR') : '';
  }

  function updateDue() {
    const total = num(digits($('#fTotal').value));
    const paid = num(digits($('#fDeposit').value)) + num(digits($('#fBalance').value));
    const due = Math.max(0, total - paid);
    $('#dueValue').textContent = won(due) + '원';
    $('#dueBox').classList.toggle('is-due', due > 0);
    $('#dueHint').textContent = total === 0
      ? '총 금액을 적으면 미수금이 계산됩니다'
      : '총 ' + won(total) + '원 − 입금 ' + won(paid) + '원';
  }

  function openModal(row) {
    state.editing = row || null;
    $('#modalTitle').textContent = row ? '예약 수정' : '새 예약';
    $('#deleteBtn').hidden = !row;

    $('#fStatus').value = row ? row.status : '상담·가예약';
    $('#fName').value = row ? (row.customer_name || '') : '';
    $('#fPhone').value = row ? (row.phone || '') : '';
    $('#fPax').value = row && row.pax != null ? row.pax : '';
    $('#fDepart').value = row && row.depart_date ? row.depart_date : '';
    $('#fReturn').value = row && row.return_date ? row.return_date : '';
    $('#fCourse').value = row ? (row.course || '') : '';
    $('#fTotal').value = row && num(row.total_amount) ? won(row.total_amount) : '';
    $('#fDeposit').value = row && num(row.deposit_amount) ? won(row.deposit_amount) : '';
    $('#fBalance').value = row && num(row.balance_amount) ? won(row.balance_amount) : '';
    $('#fDepositor').value = row ? (row.depositor || '') : '';
    $('#fDepositDate').value = row && row.deposit_date ? row.deposit_date : '';
    $('#fBalanceDate').value = row && row.balance_date ? row.balance_date : '';
    $('#fMemo').value = row ? (row.memo || '') : '';
    updateDue();

    $('#modal').hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(function () { try { $('#fName').focus(); } catch (e) {} }, 60);
  }

  function closeModal() {
    $('#modal').hidden = true;
    document.body.style.overflow = '';
    state.editing = null;
  }

  async function saveBooking(e) {
    e.preventDefault();
    if (state.busy) return;
    const name = $('#fName').value.trim();
    if (!name) { toast('고객명을 적어 주세요', true); $('#fName').focus(); return; }

    const payload = {
      status: $('#fStatus').value,
      customer_name: name,
      phone: $('#fPhone').value.trim(),
      depart_date: $('#fDepart').value || null,
      return_date: $('#fReturn').value || null,
      course: $('#fCourse').value.trim(),
      pax: $('#fPax').value ? Number($('#fPax').value) : null,
      total_amount: num(digits($('#fTotal').value)),
      deposit_amount: num(digits($('#fDeposit').value)),
      balance_amount: num(digits($('#fBalance').value)),
      depositor: $('#fDepositor').value.trim(),
      deposit_date: $('#fDepositDate').value || null,
      balance_date: $('#fBalanceDate').value || null,
      memo: $('#fMemo').value.trim()
    };

    if (payload.depart_date && payload.return_date && payload.return_date < payload.depart_date) {
      toast('귀국일이 출발일보다 빠릅니다', true);
      $('#fReturn').focus();
      return;
    }

    const btn = $('#saveBtn');
    const isEdit = !!state.editing;
    state.busy = true;
    busy(btn, true, '저장 중…');
    try {
      let res;
      if (isEdit) {
        res = await state.sb.from('bookings').update(payload).eq('id', state.editing.id).select();
      } else {
        res = await state.sb.from('bookings').insert(payload).select();
      }
      if (res.error) {
        toast('저장하지 못했습니다: ' + res.error.message, true);
        return;
      }
      closeModal();
      toast(isEdit ? '예약을 수정했습니다' : '예약을 등록했습니다');
      await loadBookings();
    } finally {
      state.busy = false;
      busy(btn, false);
    }
  }

  async function quickStatus(id, value) {
    const prev = state.rows.find(function (r) { return r.id === id; });
    const res = await state.sb.from('bookings').update({ status: value }).eq('id', id);
    if (res.error) {
      toast('상태를 바꾸지 못했습니다', true);
      await loadBookings();
      return;
    }
    if (prev) prev.status = value;
    render();
    toast('상태를 "' + value + '"(으)로 바꿨습니다');
  }

  async function deleteBooking() {
    if (!state.editing) return;
    const row = state.editing;
    const label = row.customer_name + (row.depart_date ? ' · ' + fmtDate(row.depart_date) : '');
    if (!window.confirm('이 예약을 삭제할까요?\n\n' + label + '\n\n삭제하면 되돌릴 수 없습니다.')) return;
    const btn = $('#deleteBtn');
    busy(btn, true, '삭제 중…');
    const res = await state.sb.from('bookings').delete().eq('id', row.id);
    busy(btn, false);
    if (res.error) { toast('삭제하지 못했습니다: ' + res.error.message, true); return; }
    closeModal();
    toast('예약을 삭제했습니다');
    await loadBookings();
  }

  /* ---------------- CSV ---------------- */
  function csvCell(v) {
    const s = String(v == null ? '' : v);
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function downloadCsv() {
    const rows = visibleRows();
    if (!rows.length) { toast('내려받을 예약이 없습니다', true); return; }

    const head = ['상태', '고객명', '연락처', '출발일', '귀국일', '골프장/지역', '인원',
      '총금액', '계약금', '계약금 입금일', '잔금', '잔금 입금일', '입금합계', '미수금',
      '입금자명', '메모', '등록일'];
    let total = 0, paid = 0, due = 0;
    const lines = [head.map(csvCell).join(',')];
    rows.forEach(function (r) {
      total += num(r.total_amount); paid += paidOf(r); due += dueOf(r);
      lines.push([
        r.status, r.customer_name, r.phone,
        r.depart_date || '', r.return_date || '', r.course || '',
        r.pax == null ? '' : r.pax,
        num(r.total_amount), num(r.deposit_amount), r.deposit_date || '',
        num(r.balance_amount), r.balance_date || '',
        paidOf(r), dueOf(r), r.depositor || '', r.memo || '',
        r.created_at ? String(r.created_at).slice(0, 10) : ''
      ].map(csvCell).join(','));
    });
    lines.push('');
    lines.push(['합계', rows.length + '건', '', '', '', '', '', total, '', '', '', '', paid, due, '', '', ''].map(csvCell).join(','));

    const csv = '\ufeff' + lines.join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const d = new Date();
    const name = '준투어_예약입금_' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '.csv';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast(rows.length + '건을 CSV로 저장했습니다');
  }

  /* ---------------- 이벤트 ---------------- */
  function bindEvents() {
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
      if (res.data.session) {
        await handleSession(res.data.session);
        return;
      }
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

    $('#statusTabs').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-status]');
      if (!btn) return;
      state.status = btn.getAttribute('data-status');
      render();
    });

    $('#monthFilter').addEventListener('change', function (e) {
      state.month = e.target.value;
      render();
    });

    let qTimer = null;
    $('#searchInput').addEventListener('input', function (e) {
      const v = e.target.value;
      clearTimeout(qTimer);
      qTimer = setTimeout(function () { state.q = v; render(); }, 160);
    });

    $('#csvBtn').addEventListener('click', downloadCsv);
    $('#newBtn').addEventListener('click', function () { openModal(null); });
    $('#modalClose').addEventListener('click', closeModal);
    $('#cancelBtn').addEventListener('click', closeModal);
    $('#modal').addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) closeModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('#modal').hidden) closeModal();
    });

    $('#bookingForm').addEventListener('submit', saveBooking);
    $('#deleteBtn').addEventListener('click', deleteBooking);

    $$('.js-money').forEach(function (el) {
      el.addEventListener('input', function () { moneyInput(el); updateDue(); });
      el.addEventListener('blur', function () { moneyInput(el); updateDue(); });
    });

    // 표·카드 공통 클릭 위임
    document.addEventListener('click', function (e) {
      const editBtn = e.target.closest('[data-edit]');
      if (editBtn) {
        const row = state.rows.find(function (r) { return r.id === editBtn.getAttribute('data-edit'); });
        if (row) openModal(row);
        return;
      }
      const newBtn = e.target.closest('[data-new]');
      if (newBtn) { openModal(null); }
    });

    document.addEventListener('change', function (e) {
      const sel = e.target.closest('.status-select');
      if (sel) quickStatus(sel.getAttribute('data-id'), sel.value);
    });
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
    bindEvents();

    state.sb.auth.onAuthStateChange(function (event, session) {
      if (event === 'PASSWORD_RECOVERY') {
        setView('reset');
        return;
      }
      if (event === 'SIGNED_OUT') {
        handleSession(null);
      }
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
