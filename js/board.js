/* =============================================================
   준투어 — 소식 · 후기 (회원제 게시판)
   -------------------------------------------------------------
   ▶ 데이터 : Supabase (joontour-board 프로젝트)
   ▶ 회원가입 : 이름 + 이메일 + 비밀번호 (이메일 인증 없이 바로 가입)
   ▶ 글쓰기 : 로그인한 회원은 '고객후기'만 / 관리자(s695374@gmail.com, joontour1@gmail.com)는 '공지·특가'·'이벤트'도
   ▶ 관리자 이메일을 바꾸려면 Supabase 의 site_admins 표에 이메일을 넣으면 됩니다.
   ============================================================= */
(function () {
  'use strict';

  const SUPABASE_URL = 'https://lexomgfpawzxqoqbzrfp.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxleG9tZ2ZwYXd6eHFvcWJ6cmZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMzk0NzYsImV4cCI6MjExMTcxNTQ3Nn0.bL-TJprbdzyIMvLMdZytcjaNebX-q2AG_EHWj4T-m6c';
  const PAGE_SIZE = 9;

  const CATS = {
    notice: { label: '공지·특가' },
    event: { label: '이벤트' },
    review: { label: '고객후기' }
  };
  const TABS = [
    { key: 'all', label: '전체' },
    { key: 'notice', label: '공지·특가' },
    { key: 'event', label: '이벤트' },
    { key: 'review', label: '고객후기' }
  ];

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const state = {
    sb: null,
    user: null,
    isAdmin: false,
    category: 'all',
    posts: [],
    loaded: 0,
    done: false,
    authMode: 'login',
    editing: null,
    busy: false,
    lastFocused: null
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate());
  }

  /* ---------------- 토스트 ---------------- */
  let toastTimer = null;
  function toast(msg) {
    let el = $('#toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-on'), 3200);
  }

  /* ---------------- 목록 ---------------- */
  function renderTabs() {
    const bar = $('#boardTabs');
    if (!bar) return;
    bar.innerHTML = TABS.map((t) =>
      '<button class="board-tab' + (t.key === state.category ? ' is-active' : '') + '" type="button" role="tab" aria-selected="' + (t.key === state.category) + '" data-tab="' + t.key + '">' + t.label + '</button>'
    ).join('');
  }

  function cardHTML(p) {
    const cat = CATS[p.category] || { label: '' };
    const excerpt = String(p.content || '').replace(/\s+/g, ' ').trim();
    return '' +
      '<button class="board-card" type="button" data-post="' + esc(p.id) + '">' +
        '<span class="board-card__top">' +
          '<span class="board-card__cat board-card__cat--' + esc(p.category) + '">' + esc(cat.label) + '</span>' +
          '<span class="board-card__date">' + fmtDate(p.created_at) + '</span>' +
        '</span>' +
        '<span class="board-card__title">' + esc(p.title) + '</span>' +
        '<span class="board-card__excerpt">' + esc(excerpt) + '</span>' +
        '<span class="board-card__foot">' +
          '<span class="board-card__author"><b>' + esc(p.author_name) + '</b>' + (p.is_admin && p.author_name !== '준투어' ? ' · 준투어' : '') + '</span>' +
          '<span class="board-card__go">읽어보기 →</span>' +
        '</span>' +
      '</button>';
  }

  function renderList(append) {
    const list = $('#boardList');
    if (!list) return;
    if (!state.posts.length) {
      list.innerHTML = '<p class="board__empty">' +
        (state.category === 'review'
          ? '아직 올라온 후기가 없어요. 다녀오신 이야기를 첫 번째로 남겨 주세요.'
          : '아직 올라온 글이 없어요. 곧 준투어 소식을 올릴게요.') +
        '</p>';
      $('#boardMoreBtn').hidden = true;
      return;
    }
    list.innerHTML = state.posts.map(cardHTML).join('');
    const more = $('#boardMoreBtn');
    if (more) more.hidden = state.done || state.posts.length < PAGE_SIZE;
  }

  async function loadPosts(reset) {
    const list = $('#boardList');
    if (!list) return;
    if (reset) {
      state.posts = [];
      state.loaded = 0;
      state.done = false;
      list.innerHTML = '<p class="board__empty">글을 불러오고 있어요…</p>';
    }
    const from = state.loaded;
    const to = from + PAGE_SIZE - 1;
    let q = state.sb.from('posts')
      .select('id, category, title, content, author_name, is_admin, created_at')
      .order('created_at', { ascending: false })
      .range(from, to);
    if (state.category !== 'all') q = q.eq('category', state.category);
    const { data, error } = await q;
    if (error) {
      list.innerHTML = '<p class="board__empty">글을 불러오지 못했어요. 잠시 후 다시 확인해 주세요.</p>';
      return;
    }
    state.posts = state.posts.concat(data || []);
    state.loaded = state.posts.length;
    state.done = !data || data.length < PAGE_SIZE;
    renderList();
  }

  /* ---------------- 로그인 상태 ---------------- */
  function renderUser() {
    const label = $('#boardUser');
    const btn = $('#boardAuthBtn');
    const write = $('#boardWriteBtn');
    if (!label) return;
    if (state.user) {
      const name = displayName(state.user);
      label.innerHTML = '<b>' + esc(name) + '</b>님' + (state.isAdmin ? ' <span class="board__admin">관리자</span>' : '');
      btn.textContent = '로그아웃';
      btn.classList.add('is-out');
      if (write) write.textContent = '글쓰기';
    } else {
      label.textContent = '로그인하면 다녀오신 후기를 남길 수 있어요';
      btn.textContent = '로그인';
      btn.classList.remove('is-out');
    }
  }

  function displayName(user) {
    if (!user) return '';
    const m = user.user_metadata || {};
    if (m.name) return m.name;
    return String(user.email || '').split('@')[0];
  }

  async function refreshAdmin() {
    state.isAdmin = false;
    if (!state.user) return;
    const { data, error } = await state.sb.rpc('is_admin');
    if (!error) state.isAdmin = !!data;
  }

  async function syncSession() {
    const { data } = await state.sb.auth.getSession();
    state.user = data && data.session ? data.session.user : null;
    await refreshAdmin();
    renderUser();
  }

  /* ---------------- 모달 공통 ---------------- */
  function mountModal(inner) {
    const modal = $('#boardModal');
    if (!modal) return;
    state.lastFocused = document.activeElement;
    modal.innerHTML = '<div class="jm__backdrop" data-close></div>' + inner;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('no-scroll');
    const focusable = modal.querySelector('input, textarea, select, button');
    if (focusable) focusable.focus({ preventScroll: true });
  }

  function closeBoardModal() {
    const modal = $('#boardModal');
    if (!modal || !modal.classList.contains('is-open')) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML = '';
    document.body.classList.remove('no-scroll');
    if (state.lastFocused && state.lastFocused.isConnected) state.lastFocused.focus();
  }

  /* ---------------- 글 상세 ---------------- */
  async function openDetail(id) {
    const { data, error } = await state.sb.from('posts')
      .select('id, category, title, content, author_id, author_name, is_admin, created_at')
      .eq('id', id).single();
    if (error || !data) { toast('글을 열지 못했어요. 잠시 후 다시 시도해 주세요.'); return; }
    const cat = CATS[data.category] || { label: '' };
    const mine = state.user && data.author_id && state.user.id === data.author_id;
    const canEdit = mine || state.isAdmin;
    mountModal('' +
      '<div class="jm__panel board-modal__panel" role="dialog" aria-modal="true" aria-labelledby="boardPostTitle">' +
        '<button class="jm__close" type="button" data-close aria-label="닫기">닫기</button>' +
        '<div class="jm__scroll board-post">' +
          '<div class="board-post__meta">' +
            '<span class="board-card__cat board-card__cat--' + esc(data.category) + '">' + esc(cat.label) + '</span>' +
            '<span>' + fmtDate(data.created_at) + '</span>' +
            '<span>' + esc(data.author_name) + (data.is_admin && data.author_name !== '준투어' ? ' · 준투어' : '') + '</span>' +
          '</div>' +
          '<h2 class="board-post__title" id="boardPostTitle">' + esc(data.title) + '</h2>' +
          '<div class="board-post__body">' + esc(data.content) + '</div>' +
          (canEdit
            ? '<div class="board-post__actions">' +
                '<button class="btn btn--ghost board-post__act" type="button" data-edit="' + esc(data.id) + '">수정</button>' +
                '<button class="btn btn--ghost board-post__act board-post__act--del" type="button" data-del="' + esc(data.id) + '">삭제</button>' +
              '</div>'
            : '') +
        '</div>' +
      '</div>');
    const modal = $('#boardModal');
    modal.dataset.post = JSON.stringify(data);
  }

  /* ---------------- 글쓰기 / 수정 ---------------- */
  function openWrite(post) {
    state.editing = post || null;
    const isEdit = !!post;
    const catOptions = (state.isAdmin
      ? ['notice', 'event', 'review']
      : ['review']).map((k) =>
        '<option value="' + k + '"' + ((post ? post.category : 'review') === k ? ' selected' : '') + '>' + CATS[k].label + '</option>'
      ).join('');
    mountModal('' +
      '<div class="jm__panel board-modal__panel" role="dialog" aria-modal="true" aria-labelledby="boardFormTitle">' +
        '<button class="jm__close" type="button" data-close aria-label="닫기">닫기</button>' +
        '<form class="board-form" id="boardForm" novalidate>' +
          '<p class="eyebrow">' + (isEdit ? 'EDIT' : 'WRITE') + '</p>' +
          '<h2 id="boardFormTitle">' + (isEdit ? '글 고치기' : '이야기 남기기') + '</h2>' +
          '<p class="board-form__lead">' + (state.isAdmin
            ? '준투어 소식이나 특가, 이벤트를 올려 주세요.'
            : '다녀오신 이야기를 편하게 적어 주세요. 사진은 카카오톡으로 보내주시면 제가 붙여 드릴게요.') + '</p>' +
          '<div class="board-field">' +
            '<label for="bfCat">분류</label>' +
            '<select id="bfCat"' + (state.isAdmin ? '' : ' disabled') + '>' + catOptions + '</select>' +
            (!state.isAdmin ? '<span class="board-field__hint">고객후기는 누구나, 공지·특가는 준투어만 올릴 수 있어요.</span>' : '') +
          '</div>' +
          '<div class="board-field">' +
            '<label for="bfName">이름</label>' +
            '<input id="bfName" type="text" maxlength="20" required value="' + esc(displayName(state.user)) + '" autocomplete="name">' +
          '</div>' +
          '<div class="board-field">' +
            '<label for="bfTitle">제목</label>' +
            '<input id="bfTitle" type="text" maxlength="80" required placeholder="예) 다이너스티CC 다녀왔어요" value="' + esc(post ? post.title : '') + '" autocomplete="off">' +
          '</div>' +
          '<div class="board-field">' +
            '<label for="bfContent">내용</label>' +
            '<textarea id="bfContent" rows="9" maxlength="4000" required placeholder="다녀오신 골프장과 일정, 좋았던 점을 편하게 적어 주세요.">' + esc(post ? post.content : '') + '</textarea>' +
          '</div>' +
          '<p class="board-form__err" id="bfErr" role="alert"></p>' +
          '<button class="btn btn--primary board-form__submit" type="submit">' + (isEdit ? '수정 저장' : '등록하기') + '</button>' +
        '</form>' +
      '</div>');
    const form = $('#boardForm');
    form.addEventListener('submit', submitPost);
  }

  function formError(msg) {
    const el = $('#bfErr');
    if (el) el.textContent = msg;
  }

  async function submitPost(e) {
    e.preventDefault();
    if (state.busy) return;
    const cat = $('#bfCat').value || 'review';
    const name = $('#bfName').value.trim();
    const title = $('#bfTitle').value.trim();
    const content = $('#bfContent').value.trim();
    if (!name) { formError('이름을 적어 주세요.'); return; }
    if (title.length < 2) { formError('제목을 두 글자 이상 적어 주세요.'); return; }
    if (content.length < 2) { formError('내용을 두 글자 이상 적어 주세요.'); return; }
    state.busy = true;
    const btn = $('.board-form__submit');
    if (btn) { btn.disabled = true; btn.textContent = '저장하는 중…'; }
    const payload = {
      category: state.isAdmin ? cat : 'review',
      title: title,
      content: content,
      author_name: name,
      is_admin: state.isAdmin
    };
    let error = null;
    if (state.editing) {
      const res = await state.sb.from('posts').update(payload).eq('id', state.editing.id);
      error = res.error;
    } else {
      const res = await state.sb.from('posts').insert(payload);
      error = res.error;
    }
    state.busy = false;
    if (btn) { btn.disabled = false; btn.textContent = state.editing ? '수정 저장' : '등록하기'; }
    if (error) {
      formError('저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
      return;
    }
    const wasEdit = !!state.editing;
    state.editing = null;
    closeBoardModal();
    toast(wasEdit ? '글을 고쳤어요.' : '고맙습니다. 글이 등록되었어요.');
    if (state.category !== 'all' && payload.category !== state.category) {
      state.category = 'all';
      renderTabs();
    }
    loadPosts(true);
  }

  async function deletePost(id) {
    if (!window.confirm('이 글을 삭제할까요? 삭제한 글은 되돌릴 수 없어요.')) return;
    const { error } = await state.sb.from('posts').delete().eq('id', id);
    if (error) { toast('삭제하지 못했어요. 잠시 후 다시 시도해 주세요.'); return; }
    closeBoardModal();
    toast('글을 삭제했어요.');
    loadPosts(true);
  }

  /* ---------------- 로그인 / 회원가입 ---------------- */
  function openAuth(mode) {
    state.authMode = mode || 'login';
    const isJoin = state.authMode === 'signup';
    mountModal('' +
      '<div class="jm__panel board-modal__panel board-modal__panel--auth" role="dialog" aria-modal="true" aria-labelledby="boardAuthTitle">' +
        '<button class="jm__close" type="button" data-close aria-label="닫기">닫기</button>' +
        '<form class="board-form" id="boardAuthForm" novalidate>' +
          '<p class="eyebrow">' + (isJoin ? 'JOIN' : 'SIGN IN') + '</p>' +
          '<h2 id="boardAuthTitle">' + (isJoin ? '회원가입' : '로그인') + '</h2>' +
          '<p class="board-form__lead">' + (isJoin
            ? '이름, 이메일, 비밀번호만 적으면 바로 쓸 수 있어요. 인증 메일을 기다릴 필요 없습니다.'
            : '가입하실 때 쓴 이메일과 비밀번호를 적어 주세요.') + '</p>' +
          (isJoin
            ? '<div class="board-field"><label for="auName">이름</label><input id="auName" type="text" maxlength="20" required autocomplete="name" placeholder="예) 김준호"></div>'
            : '') +
          '<div class="board-field"><label for="auEmail">이메일</label><input id="auEmail" type="email" required autocomplete="email" placeholder="you@example.com"></div>' +
          '<div class="board-field"><label for="auPw">비밀번호</label><input id="auPw" type="password" required minlength="6" autocomplete="' + (isJoin ? 'new-password' : 'current-password') + '" placeholder="6자 이상"></div>' +
          '<p class="board-form__err" id="auErr" role="alert"></p>' +
          '<button class="btn btn--primary board-form__submit" type="submit">' + (isJoin ? '가입하고 시작하기' : '로그인') + '</button>' +
          '<p class="board-form__switch">' + (isJoin
            ? '이미 가입하셨나요? <button type="button" data-auth="login">로그인</button>'
            : '처음이신가요? <button type="button" data-auth="signup">회원가입</button>') + '</p>' +
        '</form>' +
      '</div>');
    const form = $('#boardAuthForm');
    form.addEventListener('submit', submitAuth);
  }

  function authError(msg) {
    const el = $('#auErr');
    if (el) el.textContent = msg;
  }

  async function submitAuth(e) {
    e.preventDefault();
    if (state.busy) return;
    const isJoin = state.authMode === 'signup';
    const email = $('#auEmail').value.trim();
    const pw = $('#auPw').value;
    const name = isJoin ? $('#auName').value.trim() : '';
    if (isJoin && !name) { authError('이름을 적어 주세요.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { authError('이메일 주소를 확인해 주세요.'); return; }
    if (pw.length < 6) { authError('비밀번호는 6자 이상으로 정해 주세요.'); return; }
    state.busy = true;
    const btn = $('.board-form__submit');
    if (btn) { btn.disabled = true; btn.textContent = isJoin ? '가입하는 중…' : '로그인 중…'; }
    let error = null;
    if (isJoin) {
      const { data, error: err } = await state.sb.auth.signUp({
        email: email,
        password: pw,
        options: { data: { name: name } }
      });
      error = err;
      if (!error && data && data.user && !data.session) {
        error = { message: 'confirm_required' };
      }
    } else {
      const { error: err } = await state.sb.auth.signInWithPassword({ email: email, password: pw });
      error = err;
    }
    state.busy = false;
    if (btn) { btn.disabled = false; btn.textContent = isJoin ? '가입하고 시작하기' : '로그인'; }
    if (error) {
      const m = String(error.message || '');
      if (m === 'confirm_required') authError('가입은 되었지만 이메일 확인이 필요해요. 메일함을 확인해 주세요.');
      else if (/Invalid login credentials/i.test(m)) authError('이메일이나 비밀번호가 맞지 않아요.');
      else if (/User already registered|already been registered/i.test(m)) authError('이미 가입된 이메일이에요. 로그인해 주세요.');
      else if (/Password should be at least/i.test(m)) authError('비밀번호는 6자 이상으로 정해 주세요.');
      else if (/Email not confirmed/i.test(m)) authError('이메일 확인이 아직 안 됐어요.');
      else if (/rate limit|too many/i.test(m)) authError('잠시 뒤에 다시 시도해 주세요.');
      else authError('가입하지 못했어요. 잠시 후 다시 시도해 주세요.');
      return;
    }
    await syncSession();
    closeBoardModal();
    toast(isJoin ? (displayName(state.user) + '님, 환영해요.') : (displayName(state.user) + '님, 반가워요.'));
    openWrite(null);
  }

  async function signOut() {
    await state.sb.auth.signOut();
    state.user = null;
    state.isAdmin = false;
    renderUser();
    toast('로그아웃했어요.');
  }

  /* ---------------- 이벤트 연결 ---------------- */
  function bind() {
    const tabs = $('#boardTabs');
    if (tabs) {
      tabs.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-tab]');
        if (!btn) return;
        state.category = btn.dataset.tab;
        renderTabs();
        loadPosts(true);
      });
    }
    const write = $('#boardWriteBtn');
    if (write) write.addEventListener('click', () => {
      if (!state.user) { openAuth('login'); return; }
      openWrite(null);
    });
    const authBtn = $('#boardAuthBtn');
    if (authBtn) authBtn.addEventListener('click', () => {
      if (state.user) signOut(); else openAuth('login');
    });
    const more = $('#boardMoreBtn');
    if (more) more.addEventListener('click', () => loadPosts(false));

    const list = $('#boardList');
    if (list) list.addEventListener('click', (e) => {
      const card = e.target.closest('[data-post]');
      if (card) openDetail(card.dataset.post);
    });

    const modal = $('#boardModal');
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target.closest('[data-close]')) { closeBoardModal(); return; }
        const authSwitch = e.target.closest('[data-auth]');
        if (authSwitch) { openAuth(authSwitch.dataset.auth); return; }
        const edit = e.target.closest('[data-edit]');
        if (edit) {
          const post = JSON.parse(modal.dataset.post || '{}');
          openWrite(post);
          return;
        }
        const del = e.target.closest('[data-del]');
        if (del) deletePost(del.dataset.del);
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeBoardModal();
    });

    if (state.sb) {
      state.sb.auth.onAuthStateChange(async (event) => {
        if (event === 'SIGNED_OUT') {
          state.user = null;
          state.isAdmin = false;
          renderUser();
        }
      });
    }
  }

  document.addEventListener('DOMContentLoaded', async function () {
    if (!$('#board')) return;
    if (!window.supabase || !window.supabase.createClient) {
      const list = $('#boardList');
      if (list) list.innerHTML = '<p class="board__empty">게시판을 불러오지 못했어요. 잠시 후 새로고침해 주세요.</p>';
      return;
    }
    state.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
    renderTabs();
    bind();
    await syncSession();
    loadPosts(true);
  });
})();
