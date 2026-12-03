/* =============================================================
   준투어 — 소식 · 후기 (회원제 게시판)
   -------------------------------------------------------------
   ▶ 데이터 : Supabase (joontour-board 프로젝트)
   ▶ 회원가입 : 이름 + 이메일 + 비밀번호 (이메일 인증 없이 바로 가입)
   ▶ 글쓰기 : 로그인한 회원은 '고객후기'만 / 관리자(s695374@gmail.com, joontour1@gmail.com)는 '공지·특가'·'이벤트'도
   ▶ 사진   : 글당 최대 5장. 올리기 전에 브라우저에서 1400px 이내로 줄이고 JPEG/WebP 0.82로 압축해
              Supabase Storage 'board-images' 버킷(공개 읽기)에 올립니다. 주소는 posts.image_urls 에 저장.
   ▶ 관리자 이메일을 바꾸려면 Supabase 의 site_admins 표에 이메일을 넣으면 됩니다.
   ============================================================= */
(function () {
  'use strict';

  const SUPABASE_URL = 'https://lexomgfpawzxqoqbzrfp.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxleG9tZ2ZwYXd6eHFvcWJ6cmZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMzk0NzYsImV4cCI6MjExMTcxNTQ3Nn0.bL-TJprbdzyIMvLMdZytcjaNebX-q2AG_EHWj4T-m6c';
  const PAGE_SIZE = 9;

  /* 고정 글 — 게시판이 열릴 때 올린 오픈 공지를 항상 맨 앞 카드로 */
  const POST_COLS = 'id, category, title, content, author_name, is_admin, created_at, image_urls';
  const PINNED_TITLE = '준투어 소식 · 후기 게시판을 열었어요';

  const STORAGE_BUCKET = 'board-images';
  const MAX_IMAGES = 5;          // 글 한 편에 붙일 수 있는 사진 수
  const MAX_EDGE = 1400;         // 긴 쪽 최대 길이(px)
  const IMG_QUALITY = 0.82;      // JPEG/WebP 품질
  const MAX_PICK_BYTES = 25 * 1024 * 1024; // 고르는 원본 한 장의 상한(압축 전)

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
    pinned: null,     // 목록 맨 앞에 고정할 글
    loaded: 0,
    done: false,
    authMode: 'login',
    editing: null,
    busy: false,
    keepImages: [],   // 수정할 때 그대로 두는 기존 사진 URL
    newFiles: [],     // 새로 고른 사진 { file, preview, compressed?: Blob, ext }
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

  function imageList(post) {
    const arr = post && post.image_urls;
    return Array.isArray(arr) ? arr.filter(Boolean).slice(0, MAX_IMAGES) : [];
  }

  /* posts 테이블에 is_pinned 컬럼이 생기면 그것도 함께 존중하고,
     아직 없으면 오픈 공지 제목으로 알아봅니다. */
  function isPinned(p) {
    return !!(p && (p.is_pinned || String(p.title || '').trim() === PINNED_TITLE));
  }

  /* 고정 글은 페이지와 상관없이 늘 1번 카드 — 따로 불러와 맨 앞에 붙이고 중복은 제거 */
  function mergePinned(rows) {
    const pin = state.pinned;
    if (!pin) return rows;
    const seen = {};
    const out = [pin];
    seen[pin.id] = true;
    rows.forEach((p) => {
      if (p && !seen[p.id]) { seen[p.id] = true; out.push(p); }
    });
    return out;
  }

  async function fetchPinned() {
    if (state.category !== 'all' && state.category !== 'notice') return null;
    const { data, error } = await state.sb.from('posts')
      .select(POST_COLS)
      .ilike('title', '%게시판을 열었어요%')
      .limit(5);
    if (error || !Array.isArray(data)) return null;
    return data.find(isPinned) || null;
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
    const imgs = imageList(p);
    const cover = imgs.length
      ? '<span class="board-card__cover">' +
          '<img src="' + esc(imgs[0]) + '" alt="" loading="lazy" decoding="async">' +
          (imgs.length > 1 ? '<span class="board-card__photos">사진 ' + imgs.length + '장</span>' : '') +
        '</span>'
      : '';
    return '' +
      '<button class="board-card' + (imgs.length ? ' board-card--photo' : '') + '" type="button" data-post="' + esc(p.id) + '">' +
        cover +
        '<span class="board-card__top">' +
          '<span class="board-card__cat board-card__cat--' + esc(p.category) + '">' + esc(cat.label) + '</span>' +
          (isPinned(p) ? '<span class="board-card__pin">📌 고정</span>' : '') +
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
    if (more) more.hidden = state.done;
  }

  async function loadPosts(reset) {
    const list = $('#boardList');
    if (!list) return;
    if (reset) {
      state.posts = [];
      state.pinned = null;
      state.loaded = 0;
      state.done = false;
      list.innerHTML = '<p class="board__empty">글을 불러오고 있어요…</p>';
      state.pinned = await fetchPinned();
    }
    const from = state.loaded;
    const to = from + PAGE_SIZE - 1;
    let q = state.sb.from('posts')
      .select(POST_COLS)
      .order('created_at', { ascending: false })
      .range(from, to);
    if (state.category !== 'all') q = q.eq('category', state.category);
    const { data, error } = await q;
    if (error) {
      list.innerHTML = '<p class="board__empty">글을 불러오지 못했어요. 잠시 후 다시 확인해 주세요.</p>';
      return;
    }
    const rows = data || [];
    state.loaded = from + rows.length;
    state.done = rows.length < PAGE_SIZE;
    state.posts = mergePinned(state.posts.concat(rows));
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
    releasePreviews();
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML = '';
    document.body.classList.remove('no-scroll');
    if (state.lastFocused && state.lastFocused.isConnected) state.lastFocused.focus();
  }

  function releasePreviews() {
    state.newFiles.forEach((f) => { if (f.preview) URL.revokeObjectURL(f.preview); });
    state.newFiles = [];
    state.keepImages = [];
    state.editing = null;
  }

  /* ---------------- 사진 확대 보기 ---------------- */
  function openLightbox(url) {
    const modal = $('#boardModal');
    if (!modal) return;
    let box = $('.board-lightbox', modal);
    if (!box) {
      box = document.createElement('div');
      box.className = 'board-lightbox';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-label', '사진 크게 보기');
      box.innerHTML = '<button class="board-lightbox__close" type="button" aria-label="사진 크게 보기 닫기">닫기</button><img alt="">';
      modal.appendChild(box);
    }
    const img = $('img', box);
    img.src = url;
    img.alt = '첨부 사진 크게 보기';
    box.classList.add('is-open');
    $('.board-lightbox__close', box).focus({ preventScroll: true });
  }

  function closeLightbox() {
    const box = $('.board-lightbox');
    if (!box || !box.classList.contains('is-open')) return false;
    box.classList.remove('is-open');
    const img = $('img', box);
    if (img) img.removeAttribute('src');
    return true;
  }

  /* ---------------- 글 상세 ---------------- */
  function galleryHTML(urls) {
    if (!urls.length) return '';
    return '<div class="board-gallery board-gallery--' + Math.min(urls.length, 5) + '">' +
      urls.map((u, i) =>
        '<button class="board-gallery__item" type="button" data-lightbox="' + esc(u) + '" aria-label="사진 ' + (i + 1) + ' 크게 보기">' +
          '<img src="' + esc(u) + '" alt="첨부 사진 ' + (i + 1) + '" loading="lazy" decoding="async">' +
        '</button>'
      ).join('') +
    '</div>';
  }

  async function openDetail(id) {
    const { data, error } = await state.sb.from('posts')
      .select('id, category, title, content, author_id, author_name, is_admin, created_at, image_urls')
      .eq('id', id).single();
    if (error || !data) { toast('글을 열지 못했어요. 잠시 후 다시 시도해 주세요.'); return; }
    const cat = CATS[data.category] || { label: '' };
    const mine = state.user && data.author_id && state.user.id === data.author_id;
    const canEdit = mine || state.isAdmin;
    const imgs = imageList(data);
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
          galleryHTML(imgs) +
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

  /* ---------------- 사진 고르기 · 압축 ---------------- */
  function photoCount() {
    return state.keepImages.length + state.newFiles.length;
  }

  /** 기존 사진과 새로 고른 사진을 한 줄로 이어 붙여, 순서를 자유롭게 바꿀 수 있게 한다 */
  function photoSlots() {
    const out = [];
    state.keepImages.forEach((url, i) => out.push({ kind: 'keep', url: url, gi: i }));
    state.newFiles.forEach((item, i) => out.push({ kind: 'new', item: item, gi: i }));
    return out;
  }

  function applySlots(slots) {
    state.keepImages = slots.filter((s) => s.kind === 'keep').map((s) => s.url);
    state.newFiles = slots.filter((s) => s.kind === 'new').map((s) => s.item);
  }

  /** 첫 번째 사진이 카드 대표사진이 된다 */
  function movePhoto(from, to) {
    const slots = photoSlots();
    if (from === to || from < 0 || to < 0 || from >= slots.length || to >= slots.length) return;
    const moved = slots.splice(from, 1)[0];
    slots.splice(to, 0, moved);
    applySlots(slots);
    renderPhotoPicker();
  }

  function renderPhotoPicker() {
    const grid = $('#bfPhotoGrid');
    const add = $('#bfPhotoAdd');
    const count = $('#bfPhotoCount');
    if (!grid) return;
    const slots = photoSlots();
    const total = slots.length;
    let html = '';
    slots.forEach((slot, i) => {
      const src = slot.kind === 'keep' ? slot.url : slot.item.preview;
      const delKey = (slot.kind === 'keep' ? 'keep:' : 'new:') + slot.gi;
      html += '<span class="board-photo__item' + (i === 0 ? ' is-cover' : '') + '" draggable="true" data-photo-idx="' + i + '">' +
        '<img src="' + esc(src) + '" alt="첨부 사진 ' + (i + 1) + '" draggable="false">' +
        (i === 0 ? '<span class="board-photo__cover">대표</span>' : '') +
        '<button class="board-photo__del" type="button" data-photo-del="' + delKey + '" aria-label="사진 빼기">×</button>' +
        (i > 0 ? '<button class="board-photo__move board-photo__move--prev" type="button" data-photo-move="' + i + ':-1" aria-label="사진 ' + (i + 1) + '번을 앞으로 옮기기">‹</button>' : '') +
        (i < total - 1 ? '<button class="board-photo__move board-photo__move--next" type="button" data-photo-move="' + i + ':1" aria-label="사진 ' + (i + 1) + '번을 뒤로 옮기기">›</button>' : '') +
      '</span>';
    });
    grid.innerHTML = html;
    if (add) add.hidden = total >= MAX_IMAGES;
    if (count) count.textContent = total + ' / ' + MAX_IMAGES;
  }

  function supportsWebp() {
    try {
      const c = document.createElement('canvas');
      c.width = 1; c.height = 1;
      return c.toDataURL('image/webp').indexOf('data:image/webp') === 0;
    } catch (e) { return false; }
  }
  const WEBP_OK = supportsWebp();

  function loadImageBitmap(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => loadImageEl(file));
    }
    return loadImageEl(file);
  }

  function loadImageEl(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode_failed')); };
      img.src = url;
    });
  }

  function scaledSize(w, h) {
    const long = Math.max(w, h);
    if (long <= MAX_EDGE) return { w: Math.round(w), h: Math.round(h) };
    const k = MAX_EDGE / long;
    return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
  }

  /** 고른 사진 → 1400px 이내 · JPEG/WebP 0.82 Blob (GIF는 원본 유지) */
  async function compressImage(file) {
    if (file.type === 'image/gif') return { blob: file, ext: 'gif', contentType: 'image/gif' };
    const bmp = await loadImageBitmap(file);
    const srcW = bmp.width || bmp.naturalWidth;
    const srcH = bmp.height || bmp.naturalHeight;
    const big = Math.max(srcW, srcH);
    // 이미 충분히 작고 가벼운 JPEG/WebP면 그대로 올린다(재인코딩 화질 손실 방지)
    if (big <= MAX_EDGE && file.size <= 900 * 1024 && (file.type === 'image/jpeg' || file.type === 'image/webp')) {
      return { blob: file, ext: file.type === 'image/png' ? 'png' : (file.type === 'image/webp' ? 'webp' : 'jpg'), contentType: file.type };
    }
    const size = scaledSize(srcW, srcH);
    const canvas = document.createElement('canvas');
    canvas.width = size.w;
    canvas.height = size.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas_failed');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // 투명 PNG도 배경이 검게 나오지 않도록 흰 바탕을 깐다(JPEG로 저장될 때)
    if (!WEBP_OK || file.type === 'image/png') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size.w, size.h);
    }
    ctx.drawImage(bmp, 0, 0, size.w, size.h);
    if (bmp.close) bmp.close();

    const type = WEBP_OK ? 'image/webp' : 'image/jpeg';
    let blob = await new Promise((res) => canvas.toBlob(res, type, IMG_QUALITY));
    if (!blob) blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', IMG_QUALITY));
    if (!blob) throw new Error('encode_failed');
    return { blob: blob, ext: blob.type === 'image/png' ? 'png' : (blob.type === 'image/webp' ? 'webp' : 'jpg'), contentType: blob.type };
  }

  function onPickPhotos(files) {
    if (!files || !files.length) return 0;
    const room = MAX_IMAGES - photoCount();
    if (room <= 0) { toast('사진은 ' + MAX_IMAGES + '장까지 붙일 수 있어요.'); return 0; }
    const picked = Array.from(files);
    let added = 0;
    for (const file of picked) {
      if (added >= room) { toast('사진은 ' + MAX_IMAGES + '장까지 붙일 수 있어요.'); break; }
      if (!/^image\//.test(file.type)) { toast('이미지 파일만 올릴 수 있어요.'); continue; }
      if (file.size > MAX_PICK_BYTES) { toast('사진 한 장은 25MB까지 고를 수 있어요.'); continue; }
      state.newFiles.push({ file: file, preview: URL.createObjectURL(file) });
      added += 1;
    }
    renderPhotoPicker();
    return added;
  }

  /* ---------------- 끌어다 놓기 · 붙여넣기 ---------------- */
  let dragDepth = 0;

  function writeFormOpen() { return !!$('#boardForm'); }

  /** 파일을 끌고 있는지(썸네일 순서 바꾸기 같은 내부 드래그와 구분) */
  function hasFileDrag(dt) {
    if (!dt) return false;
    const types = dt.types ? Array.prototype.slice.call(dt.types) : [];
    return types.indexOf('Files') >= 0;
  }

  function setDropActive(on) {
    const form = $('#boardForm');
    const panel = form ? form.closest('.jm__panel') : null;
    if (!panel) return;
    panel.classList.toggle('is-dragover', on);
    const drop = $('#bfDrop');
    if (drop) drop.setAttribute('aria-hidden', on ? 'false' : 'true');
  }

  function clipboardImages(cd) {
    const out = [];
    if (!cd) return out;
    const items = cd.items ? Array.prototype.slice.call(cd.items) : [];
    for (const item of items) {
      if (item.kind === 'file' && /^image\//.test(item.type)) {
        const f = item.getAsFile();
        if (f) out.push(f);
      }
    }
    if (!out.length && cd.files) {
      for (const f of Array.prototype.slice.call(cd.files)) {
        if (/^image\//.test(f.type)) out.push(f);
      }
    }
    return out;
  }

  function storagePath(url) {
    const mark = '/object/public/' + STORAGE_BUCKET + '/';
    const i = String(url || '').indexOf(mark);
    if (i < 0) return '';
    return decodeURIComponent(String(url).slice(i + mark.length).split('?')[0]);
  }

  async function uploadImages() {
    const out = [];
    const total = state.newFiles.length;
    for (let i = 0; i < total; i++) {
      const item = state.newFiles[i];
      const btn = $('.board-form__submit');
      if (btn) btn.textContent = '사진 올리는 중 ' + (i + 1) + '/' + total + '…';
      let packed;
      try {
        packed = await compressImage(item.file);
      } catch (e) {
        throw new Error('이 사진은 브라우저에서 열지 못했어요. 다른 사진으로 다시 시도해 주세요.');
      }
      const rnd = Math.random().toString(36).slice(2, 10);
      const path = state.user.id + '/' + Date.now().toString(36) + '-' + rnd + '.' + packed.ext;
      const up = await state.sb.storage.from(STORAGE_BUCKET).upload(path, packed.blob, {
        contentType: packed.contentType,
        cacheControl: '31536000',
        upsert: false
      });
      if (up.error) throw new Error('사진을 올리지 못했어요. 잠시 후 다시 시도해 주세요.');
      const pub = state.sb.storage.from(STORAGE_BUCKET).getPublicUrl(path);
      out.push(pub.data.publicUrl);
    }
    return out;
  }

  async function removeStoredImages(urls) {
    const paths = (urls || []).map(storagePath).filter(Boolean);
    if (!paths.length) return;
    try { await state.sb.storage.from(STORAGE_BUCKET).remove(paths); } catch (e) { /* 무시 */ }
  }

  /* ---------------- 글쓰기 / 수정 ---------------- */
  function openWrite(post) {
    state.editing = post || null;
    state.keepImages = imageList(post);
    state.newFiles = [];
    const isEdit = !!post;
    const catOptions = (state.isAdmin
      ? ['notice', 'event', 'review']
      : ['review']).map((k) =>
        '<option value="' + k + '"' + ((post ? post.category : 'review') === k ? ' selected' : '') + '>' + CATS[k].label + '</option>'
      ).join('');
    mountModal('' +
      '<div class="jm__panel board-modal__panel" role="dialog" aria-modal="true" aria-labelledby="boardFormTitle">' +
        '<button class="jm__close" type="button" data-close aria-label="닫기">닫기</button>' +
        '<div class="jm__scroll board-form__scroll">' +
        '<form class="board-form" id="boardForm" novalidate>' +
          '<p class="eyebrow">' + (isEdit ? 'EDIT' : 'WRITE') + '</p>' +
          '<h2 id="boardFormTitle">' + (isEdit ? '글 고치기' : '이야기 남기기') + '</h2>' +
          '<p class="board-form__lead">' + (state.isAdmin
            ? '준투어 소식이나 특가, 이벤트를 사진과 함께 올려 주세요.'
            : '다녀오신 이야기를 사진과 함께 편하게 적어 주세요.') + '</p>' +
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
          '<div class="board-field board-field--photo">' +
            '<label for="bfImages">사진 <span class="board-photo__count" id="bfPhotoCount">0 / ' + MAX_IMAGES + '</span></label>' +
            '<div class="board-photo">' +
              '<div class="board-photo__grid" id="bfPhotoGrid"></div>' +
              '<button class="board-photo__add" id="bfPhotoAdd" type="button">📷 사진 추가</button>' +
            '</div>' +
            '<input id="bfImages" type="file" accept="image/*" multiple hidden>' +
            '<span class="board-field__hint">파일을 선택하거나 마우스로 끌어다 놓으세요 (Ctrl+V 붙여넣기 가능 · 최대 ' + MAX_IMAGES + '장) · 고른 사진은 자동으로 1400px 이내로 줄여 올려요.</span>' +
          '</div>' +
          '<p class="board-form__err" id="bfErr" role="alert"></p>' +
          '<button class="btn btn--primary board-form__submit" type="submit">' + (isEdit ? '수정 저장' : '등록하기') + '</button>' +
        '</form>' +
        '</div>' +
        '<div class="board-drop" id="bfDrop" aria-hidden="true">' +
          '<div class="board-drop__inner">' +
            '<span class="board-drop__icon" aria-hidden="true">🖼️</span>' +
            '<strong>여기에 사진을 놓으세요</strong>' +
            '<small>놓으면 바로 첨부돼요 · 최대 ' + MAX_IMAGES + '장</small>' +
          '</div>' +
        '</div>' +
      '</div>');

    renderPhotoPicker();
    const form = $('#boardForm');
    form.addEventListener('submit', submitPost);

    const pick = $('#bfImages');
    if (pick) pick.addEventListener('change', (e) => {
      onPickPhotos(e.target.files);
      e.target.value = '';
    });
    const addBtn = $('#bfPhotoAdd');
    if (addBtn) addBtn.addEventListener('click', () => { const p = $('#bfImages'); if (p) p.click(); });
    const grid = $('#bfPhotoGrid');
    if (grid) {
      grid.addEventListener('click', (e) => {
        if (e.target.closest('[data-photo-add]')) { const p = $('#bfImages'); if (p) p.click(); return; }
        const mv = e.target.closest('[data-photo-move]');
        if (mv) {
          const parts = String(mv.dataset.photoMove).split(':');
          const from = parseInt(parts[0], 10);
          movePhoto(from, from + parseInt(parts[1], 10));
          return;
        }
        const del = e.target.closest('[data-photo-del]');
        if (!del) return;
        const [kind, idxRaw] = String(del.dataset.photoDel).split(':');
        const idx = parseInt(idxRaw, 10);
        if (kind === 'keep') state.keepImages.splice(idx, 1);
        else if (kind === 'new') {
          const item = state.newFiles.splice(idx, 1)[0];
          if (item && item.preview) URL.revokeObjectURL(item.preview);
        }
        renderPhotoPicker();
      });

      // 썸네일을 끌어서 순서 바꾸기(첫 장이 대표사진)
      let dragFrom = -1;
      grid.addEventListener('dragstart', (e) => {
        const item = e.target.closest('[data-photo-idx]');
        if (!item) return;
        dragFrom = parseInt(item.dataset.photoIdx, 10);
        grid.classList.add('is-reordering');
        item.classList.add('is-dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          try { e.dataTransfer.setData('text/plain', String(dragFrom)); } catch (err) { /* 무시 */ }
        }
      });
      grid.addEventListener('dragend', () => {
        dragFrom = -1;
        grid.classList.remove('is-reordering');
        $$('.board-photo__item', grid).forEach((el) => el.classList.remove('is-dragging', 'is-drop-target'));
      });
      grid.addEventListener('dragover', (e) => {
        if (dragFrom < 0) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        const over = e.target.closest('[data-photo-idx]');
        $$('.board-photo__item', grid).forEach((el) => {
          el.classList.toggle('is-drop-target', !!over && el === over && !el.classList.contains('is-dragging'));
        });
      });
      grid.addEventListener('drop', (e) => {
        if (dragFrom < 0) return;
        e.preventDefault();
        e.stopPropagation();
        const over = e.target.closest('[data-photo-idx]');
        const from = dragFrom;
        dragFrom = -1;
        grid.classList.remove('is-reordering');
        $$('.board-photo__item', grid).forEach((el) => el.classList.remove('is-dragging', 'is-drop-target'));
        movePhoto(from, over ? parseInt(over.dataset.photoIdx, 10) : photoCount() - 1);
      });
    }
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
    const idleLabel = state.editing ? '수정 저장' : '등록하기';
    if (btn) { btn.disabled = true; btn.textContent = '저장하는 중…'; }
    formError('');

    let uploaded = [];
    try {
      if (state.newFiles.length) uploaded = await uploadImages();
    } catch (err) {
      await removeStoredImages(uploaded);
      state.busy = false;
      if (btn) { btn.disabled = false; btn.textContent = idleLabel; }
      formError(err && err.message ? err.message : '사진을 올리지 못했어요. 잠시 후 다시 시도해 주세요.');
      return;
    }

    // 화면에 보이는 순서(대표사진이 맨 앞) 그대로 저장한다
    let nextNew = 0;
    const imageUrls = photoSlots()
      .map((slot) => (slot.kind === 'keep' ? slot.url : uploaded[nextNew++]))
      .filter(Boolean)
      .slice(0, MAX_IMAGES);
    const payload = {
      category: state.isAdmin ? cat : 'review',
      title: title,
      content: content,
      author_name: name,
      is_admin: state.isAdmin,
      image_urls: imageUrls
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
    if (btn) { btn.disabled = false; btn.textContent = idleLabel; }
    if (error) {
      await removeStoredImages(uploaded);
      formError('저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
      return;
    }

    // 수정하며 뺀 기존 사진은 저장이 끝난 뒤 Storage에서 정리
    if (state.editing) {
      const before = imageList(state.editing);
      const dropped = before.filter((u) => imageUrls.indexOf(u) < 0);
      if (dropped.length) removeStoredImages(dropped);
    }

    const wasEdit = !!state.editing;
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
    const modal = $('#boardModal');
    let post = null;
    try { post = JSON.parse(modal.dataset.post || '{}'); } catch (e) { post = null; }
    const { error } = await state.sb.from('posts').delete().eq('id', id);
    if (error) { toast('삭제하지 못했어요. 잠시 후 다시 시도해 주세요.'); return; }
    if (post && imageList(post).length) removeStoredImages(imageList(post));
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
        '<div class="jm__scroll board-form__scroll">' +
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
        '</div>' +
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
        if (e.target.closest('.board-lightbox')) {
          if (e.target.closest('.board-lightbox__close') || e.target.tagName === 'IMG' || e.target === e.currentTarget.querySelector('.board-lightbox')) {
            closeLightbox();
          }
          return;
        }
        if (e.target.closest('[data-close]')) { closeBoardModal(); return; }
        const zoom = e.target.closest('[data-lightbox]');
        if (zoom) { openLightbox(zoom.dataset.lightbox); return; }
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
      if (e.key !== 'Escape') return;
      if (closeLightbox()) return;
      closeBoardModal();
    });

    /* ---- 사진: 글쓰기 모달 어디로든 끌어다 놓기 ---- */
    document.addEventListener('dragenter', (e) => {
      if (!writeFormOpen() || !hasFileDrag(e.dataTransfer)) return;
      e.preventDefault();
      dragDepth += 1;
      setDropActive(true);
    }, true);
    document.addEventListener('dragover', (e) => {
      if (!writeFormOpen() || !hasFileDrag(e.dataTransfer)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      dragDepth = Math.max(dragDepth, 1);
      setDropActive(true);
    }, true);
    document.addEventListener('dragleave', (e) => {
      if (!writeFormOpen() || !hasFileDrag(e.dataTransfer)) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) setDropActive(false);
    }, true);
    document.addEventListener('drop', (e) => {
      if (!writeFormOpen() || !hasFileDrag(e.dataTransfer)) return;
      e.preventDefault();
      e.stopPropagation();
      dragDepth = 0;
      setDropActive(false);
      if (state.busy) return;
      const files = Array.prototype.slice.call(e.dataTransfer.files || []);
      if (!files.length) return;
      onPickPhotos(files);
    }, true);
    window.addEventListener('dragend', () => { dragDepth = 0; setDropActive(false); });
    window.addEventListener('blur', () => { dragDepth = 0; setDropActive(false); });

    /* ---- 사진: Ctrl+V / 캡처 이미지 붙여넣기 ---- */
    document.addEventListener('paste', (e) => {
      if (!writeFormOpen() || state.busy) return;
      const files = clipboardImages(e.clipboardData);
      if (!files.length) return;   // 글(텍스트) 붙여넣기는 그대로 둔다
      e.preventDefault();
      const added = onPickPhotos(files);
      if (added) toast('붙여넣은 사진 ' + added + '장을 첨부했어요.');
    }, true);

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
