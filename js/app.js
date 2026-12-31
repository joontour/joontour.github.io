/* =============================================================
   준투어 홈페이지 — 공통 동작 (골프장 카드 · 상세 모달 · 영상 · 문의 버튼)
   3가지 시안(v1~v3)이 이 파일을 함께 사용합니다.
   ============================================================= */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const byId = (id) => COURSES.find((c) => c.id === id);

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

  /* ---------------- 클립보드 복사 ---------------- */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
  }

  /* ---------------- 카카오톡 ----------------
     SITE.kakaoChatUrl 이 채워지면 그 주소로 바로 연결하고,
     비어 있으면 ID를 복사한 뒤 카카오톡 실행을 안내합니다. */
  function openKakao() {
    if (SITE.kakaoChatUrl) {
      window.open(SITE.kakaoChatUrl, '_blank', 'noopener');
      return;
    }
    copyText(SITE.kakaoId).then(() => {
      toast('카카오톡 ID [' + SITE.kakaoId + '] 를 복사했어요. 카카오톡에서 친구추가 후 채팅해 주세요.');
      const hint = $('#kakaoHint');
      if (hint) hint.classList.add('is-on');
    });
  }

  /* 썸네일 규칙 — 사진 폴더의 thumbN.jpg. 없으면 원본으로 넘어갑니다(깨진 이미지 방지). */
  const thumbOf = (src) => String(src).replace(/\/(\d+)\.(?:jpe?g|png|webp)$/i, '/thumb$1.jpg');

  /* ---------------- 골프장 카드 ---------------- */
  function cardHTML(c) {
    const thumb = thumbOf(c.images[0]);
    return '' +
      '<button class="course-card" type="button" data-course="' + c.id + '" aria-label="' + c.name + ' 자세히 보기">' +
        '<span class="course-card__media">' +
          '<img src="' + thumb + '" alt="' + c.name + ' 전경" loading="lazy" decoding="async" data-orig="' + c.images[0] + '" onerror="this.onerror=null;this.src=this.dataset.orig">' +
          '<span class="course-card__region">' + c.regionLabel + '</span>' +
        '</span>' +
        '<span class="course-card__body">' +
          '<span class="course-card__place">' + c.place + '</span>' +
          '<span class="course-card__title">' + c.name + '</span>' +
          '<span class="course-card__summary">' + c.summary + '</span>' +
          '<span class="course-card__tags">' + c.tags.slice(0, 3).map((t) => '<span>' + t + '</span>').join('') + '</span>' +
          '<span class="course-card__more">자세히 보기</span>' +
        '</span>' +
      '</button>';
  }

  function renderCourses(region) {
    const grid = $('#courseGrid');
    if (!grid) return;
    const list = (region && region !== 'all') ? COURSES.filter((c) => c.region === region) : COURSES;
    grid.innerHTML = list.map(cardHTML).join('');
    grid.classList.remove('is-swapping');
    requestAnimationFrame(() => grid.classList.add('is-swapping'));
    $$('.course-card', grid).forEach((btn, i) => {
      btn.style.setProperty('--i', i);
    });
  }

  function renderFilter() {
    const bar = $('#courseFilter');
    if (!bar) return;
    bar.innerHTML = REGIONS.map((r, i) =>
      '<button class="filter-btn' + (i === 0 ? ' is-active' : '') + '" type="button" data-region="' + r.key + '">' +
        r.label + '<span class="filter-btn__count">' + (r.key === 'all' ? COURSES.length : COURSES.filter((c) => c.region === r.key).length) + '</span>' +
      '</button>'
    ).join('');
    bar.addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-btn');
      if (!btn) return;
      $$('.filter-btn', bar).forEach((b) => b.classList.toggle('is-active', b === btn));
      renderCourses(btn.dataset.region);
    });
  }

  /* ---------------- 상세 모달 ---------------- */
  let lastFocused = null;

  function openCourse(id) {
    const c = byId(id);
    if (!c) return;
    const modal = $('#modal');
    if (!modal) return;
    lastFocused = document.activeElement;
    modal.innerHTML = '' +
      '<div class="jm__backdrop" data-close></div>' +
      '<div class="jm__panel" role="dialog" aria-modal="true" aria-labelledby="jmTitle">' +
        '<button class="jm__close" type="button" data-close aria-label="닫기">닫기</button>' +
        '<div class="jm__scroll">' +
          '<div class="jm__hero">' +
            '<img src="' + c.images[0] + '" alt="' + c.name + ' 전경">' +
            '<div class="jm__herotext">' +
              '<span class="jm__region">' + c.regionLabel + ' · ' + c.place.split('·').pop().trim() + '</span>' +
              '<h2 class="jm__title" id="jmTitle">' + c.name + '</h2>' +
              '<p class="jm__summary">' + c.summary + '</p>' +
            '</div>' +
          '</div>' +
          '<div class="jm__thumbs">' +
            c.images.map((src, i) =>
              '<button class="jm__thumb' + (i === 0 ? ' is-active' : '') + '" type="button" data-src="' + src + '" aria-label="사진 ' + (i + 1) + '">' +
                '<img src="' + thumbOf(src) + '" alt="" loading="lazy" data-orig="' + src + '" onerror="this.onerror=null;this.src=this.dataset.orig">' +
              '</button>').join('') +
          '</div>' +
          '<div class="jm__content">' +
            '<div class="jm__text">' +
              c.paragraphs.map((p) => '<p>' + p + '</p>').join('') +
              '<div class="jm__source">' +
                '<span class="jm__source-label">' + (c.source.label || '네이버 블로그 원문') + '</span>' +
                '<a href="' + c.source.url + '" target="_blank" rel="noopener">' + c.source.title + '</a>' +
                '<span class="jm__source-date">' + c.source.date + (c.source.label ? '' : ' · ' + SITE.blogName) + '</span>' +
              '</div>' +
            '</div>' +
            '<aside class="jm__side">' +
              '<h3 class="jm__side-title">한눈에 보기</h3>' +
              '<dl class="jm__specs">' + c.specs.map((s) => '<div><dt>' + s.label + '</dt><dd>' + s.value + '</dd></div>').join('') + '</dl>' +
              '<h3 class="jm__side-title">이런 점이 좋아요</h3>' +
              '<ul class="jm__highlights">' + c.highlights.map((h) => '<li>' + h + '</li>').join('') + '</ul>' +
              '<div class="jm__cta">' +
                '<a class="btn btn--phone" href="' + SITE.tel + '">전화 상담 ' + SITE.phone + '</a>' +
                '<button class="btn btn--kakao" type="button" data-kakao>카톡 상담</button>' +
              '</div>' +
            '</aside>' +
          '</div>' +
        '</div>' +
      '</div>';
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('no-scroll');
    const closeBtn = $('.jm__close', modal);
    if (closeBtn) closeBtn.focus();

    modal.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) { closeModal(); return; }
      if (e.target.closest('[data-kakao]')) { openKakao(); return; }
      const thumb = e.target.closest('.jm__thumb');
      if (thumb) {
        $$('.jm__thumb', modal).forEach((t) => t.classList.toggle('is-active', t === thumb));
        const hero = $('.jm__hero img', modal);
        if (hero) hero.src = thumb.dataset.src;
      }
    });
  }

  function closeModal() {
    const modal = $('#modal');
    if (!modal || !modal.classList.contains('is-open')) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML = '';
    document.body.classList.remove('no-scroll');
    if (lastFocused && lastFocused.isConnected) lastFocused.focus();
  }

  /* ---------------- 영상 모달 (유튜브 임베드) ---------------- */
  const ytThumb = (v) => v.thumb || YOUTUBE.thumbUrl(v.youtubeId);
  const ytShorts = (v) => YOUTUBE.shortsUrl(v.youtubeId);

  function openVideo(id) {
    const v = VIDEOS.find((x) => x.id === id);
    if (!v) return;
    const modal = $('#modal');
    if (!modal) return;
    lastFocused = document.activeElement;
    const course = v.courseId ? byId(v.courseId) : null;
    modal.innerHTML = '' +
      '<div class="jm__backdrop" data-close></div>' +
      '<div class="jm__panel jm__panel--video" role="dialog" aria-modal="true" aria-labelledby="jmVidTitle">' +
        '<button class="jm__close" type="button" data-close aria-label="닫기">닫기</button>' +
        '<div class="jm__videowrap">' +
          '<iframe src="' + YOUTUBE.embedUrl(v.youtubeId) + '" title="' + v.title + '" ' +
            'frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" ' +
            'referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>' +
        '</div>' +
        '<div class="jm__vidtext">' +
          '<span class="jm__region">' + v.region + ' · ' + YOUTUBE.channel + '</span>' +
          '<h2 class="jm__title" id="jmVidTitle">' + v.title + '</h2>' +
          '<p class="jm__summary">' + v.desc + '</p>' +
          '<div class="jm__vidlinks">' +
            '<a class="jm__vidlink" href="' + ytShorts(v) + '" target="_blank" rel="noopener">유튜브에서 보기</a>' +
            (course ? '<button class="jm__vidlink" type="button" data-course="' + course.id + '">' + course.name + ' 자세히 보기</button>' : '') +
          '</div>' +
        '</div>' +
      '</div>';
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('no-scroll');
    modal.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) closeModal();
    });
  }

  /* ---------------- 영상 · 테마 목록 ---------------- */
  function renderVideos() {
    const grid = $('#videoGrid');
    if (!grid) return;
    grid.innerHTML = VIDEOS.map((v) => {
      const thumb = ytThumb(v);
      return '<figure class="video-card">' +
        '<button class="video-card__frame" type="button" data-video="' + v.id + '" aria-label="' + v.title + ' 영상 재생">' +
          '<img class="video-card__bg" src="' + thumb + '" alt="" aria-hidden="true" loading="lazy" decoding="async">' +
          '<img class="video-card__thumb" src="' + thumb + '" alt="' + v.title + ' 영상 미리보기" loading="lazy" decoding="async">' +
          '<span class="video-card__play" aria-hidden="true"></span>' +
          '<span class="video-card__duration">' + (v.length || 'Shorts') + '</span>' +
        '</button>' +
        '<figcaption class="video-card__body">' +
          '<span class="video-card__region">' + v.region + '</span>' +
          '<h3 class="video-card__title">' + v.title + '</h3>' +
          '<p class="video-card__desc">' + v.desc + '</p>' +
          '<button class="video-card__btn" type="button" data-video="' + v.id + '">영상 보기</button>' +
        '</figcaption>' +
      '</figure>';
    }).join('');
  }

  function renderThemes() {
    const grid = $('#themeGrid');
    if (!grid) return;
    grid.innerHTML = THEMES.map((t) =>
      '<article class="theme-card">' +
        '<span class="theme-card__mark">' + t.mark + '</span>' +
        '<h3 class="theme-card__title">' + t.title + '</h3>' +
        '<p class="theme-card__desc">' + t.desc + '</p>' +
        '<div class="theme-card__links">' +
          t.courses.map((id) => {
            const c = byId(id);
            return c ? '<button type="button" data-course="' + id + '">' + c.name + '</button>' : '';
          }).join('') +
        '</div>' +
      '</article>'
    ).join('');
  }

  /* ---------------- 모바일 메뉴 ---------------- */
  function initNav() {
    const toggle = $('#navToggle');
    const menu = $('#navMenu');
    if (!toggle || !menu) return;
    toggle.addEventListener('click', () => {
      const open = document.body.classList.toggle('nav-open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    $$('a', menu).forEach((a) => a.addEventListener('click', () => {
      document.body.classList.remove('nav-open');
      toggle.setAttribute('aria-expanded', 'false');
    }));
  }

  /* ---------------- 스크롤 등장 효과 ---------------- */
  function initReveal() {
    const items = $$('[data-reveal]');
    if (!items.length) return;
    if (!('IntersectionObserver' in window)) { items.forEach((i) => i.classList.add('is-in')); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    items.forEach((i) => io.observe(i));
  }

  /* ---------------- 헤더 스크롤 상태 ---------------- */
  function initHeader() {
    const header = $('#header');
    if (!header) return;
    const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---------------- 상담 버튼 연결 ---------------- */
  function initContacts() {
    $$('[data-kakao]').forEach((b) => b.addEventListener('click', openKakao));
    $$('[data-copy-kakao]').forEach((b) => b.addEventListener('click', () => {
      copyText(SITE.kakaoId).then(() => toast('카카오톡 ID [' + SITE.kakaoId + '] 를 복사했어요.'));
    }));
    $$('[data-copy]').forEach((b) => b.addEventListener('click', () => {
      copyText(b.dataset.copy).then(() => toast(b.dataset.copy + ' 를 복사했어요.'));
    }));

    /* 오픈채팅 링크가 있으면 안내 문구를 '바로 연결'로 바꾸고 ID 복사 버튼은 감춥니다. */
    const hint = $('#kakaoHint');
    if (hint) {
      hint.textContent = SITE.kakaoChatUrl
        ? '버튼을 누르면 카카오톡 1:1 상담방이 바로 열려요. 편하게 인사 남겨 주세요.'
        : 'ID를 복사한 뒤 카카오톡에서 친구추가하고 편하게 채팅해 주세요.';
    }
    if (SITE.kakaoChatUrl) $$('[data-copy-kakao]').forEach((b) => { b.hidden = true; });
  }

  /* ---------------- 푸터 사업자 정보 (주소 · 사업자등록번호) ----------------
     SITE 값이 비어 있으면 그 항목은 푸터에 표시하지 않습니다.
     사업자등록번호는 js/data.js 의 businessNumber 한 줄만 채우면 자동으로 나옵니다. */
  function initSiteInfo() {
    $$('[data-site-info]').forEach((el) => {
      const key = el.dataset.siteInfo;
      const value = SITE[key] || '';
      const target = el.querySelector('[data-bind="' + key + '"]') || el;
      target.textContent = value;
      el.hidden = !value;
    });
  }

  /* ---------------- 시작 ---------------- */
  document.addEventListener('DOMContentLoaded', function () {
    document.documentElement.style.setProperty('--vh', window.innerHeight * 0.01 + 'px');
    renderFilter();
    renderCourses('all');
    renderVideos();
    renderThemes();
    initNav();
    initReveal();
    initHeader();
    initContacts();
    initSiteInfo();

    document.addEventListener('click', (e) => {
      const courseBtn = e.target.closest('[data-course]');
      if (courseBtn) { openCourse(courseBtn.dataset.course); return; }
      const videoBtn = e.target.closest('[data-video]');
      if (videoBtn) { openVideo(videoBtn.dataset.video); return; }
      const kakaoBtn = e.target.closest('[data-kakao]:not([data-bound])');
      if (kakaoBtn) openKakao();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModal();
        document.body.classList.remove('nav-open');
      }
    });

    $$('[data-bind="year"]').forEach((el) => { el.textContent = new Date().getFullYear(); });
    $$('[data-bind="phone"]').forEach((el) => { el.textContent = SITE.phone; });
    $$('[data-bind="kakao"]').forEach((el) => { el.textContent = SITE.kakaoId; });
  });
})();
