/* =============================================================
   준투어 — 홈페이지 방문 기록 (자체 방문자 카운터, 무료)
   -------------------------------------------------------------
   ▶ 데이터 : Supabase (joontour-board 프로젝트) public.visits
   ▶ 기록   : 같은 브라우저 세션에 한 번만 남깁니다(sessionStorage).
              새 탭/새 세션으로 다시 들어오면 다시 한 번 남습니다.
   ▶ 남기는 것 : 페이지 경로, 유입 경로(분류), 기기(PC/모바일), 익명 방문자 ID
                  — 이름·전화번호·IP 등 개인정보는 전혀 보내지 않습니다.
   ▶ 조회   : 관리자(admin.html · hq.html)에서만 가능 (RLS)
   ▶ 화면 영향 : 어떤 오류가 나도 조용히 넘어갑니다(try/catch).
   ============================================================= */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://lexomgfpawzxqoqbzrfp.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxleG9tZ2ZwYXd6eHFvcWJ6cmZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMzk0NzYsImV4cCI6MjExMTcxNTQ3Nn0.bL-TJprbdzyIMvLMdZytcjaNebX-q2AG_EHWj4T-m6c';

  var SESSION_KEY = 'joontour_visit_logged';   // 이 브라우저 세션에서 이미 남겼는지
  var VISITOR_KEY = 'joontour_visitor_id';     // 익명 방문자 ID (개인정보 아님)

  /* 유입 경로 분류 — document.referrer 의 호스트를 봅니다. */
  function classifySource(ref) {
    var r = String(ref || '').toLowerCase();
    if (!r) return 'direct';
    var host = '';
    try { host = new URL(r).hostname.toLowerCase(); } catch (e) { host = r; }

    if (!host || host.indexOf('joontour.com') >= 0) return 'direct';
    if (host.indexOf('naver.com') >= 0 || host.indexOf('naver.me') >= 0) return 'naver';
    if (host.indexOf('google.') >= 0) return 'google';
    if (host.indexOf('instagram.com') >= 0) return 'instagram';
    if (host.indexOf('youtube.com') >= 0 || host.indexOf('youtu.be') >= 0) return 'youtube';
    if (host.indexOf('facebook.com') >= 0 || host.indexOf('fb.com') >= 0 || host.indexOf('fb.me') >= 0) return 'facebook';
    if (host.indexOf('kakao.com') >= 0 || host.indexOf('talk.kakao') >= 0 || host.indexOf('kakaocorp.com') >= 0) return 'kakao';
    if (host.indexOf('tistory.com') >= 0) return 'tistory';
    if (host.indexOf('daum.net') >= 0) return 'daum';
    return 'other';
  }

  function device() {
    return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '') ? 'mobile' : 'pc';
  }

  function visitorId() {
    var id = '';
    try { id = localStorage.getItem(VISITOR_KEY) || ''; } catch (e) { id = ''; }
    if (id && /^[a-z0-9-]{8,80}$/i.test(id)) return id;
    id = 'v' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
    try { localStorage.setItem(VISITOR_KEY, id); } catch (e) { /* 저장 막힌 브라우저 */ }
    return id;
  }

  function alreadyLogged() {
    try { return !!sessionStorage.getItem(SESSION_KEY); } catch (e) { return false; }
  }
  function markLogged() {
    try { sessionStorage.setItem(SESSION_KEY, String(Date.now())); } catch (e) { /* 무시 */ }
  }

  function path() {
    var p = location.pathname || '/';
    return p.length > 200 ? p.slice(0, 200) : p;
  }

  function record() {
    try {
      if (alreadyLogged()) return;
      markLogged();

      var body = JSON.stringify({
        page_path: path(),
        referrer: String(document.referrer || '').slice(0, 500),
        source: classifySource(document.referrer),
        device: device(),
        visitor_id: visitorId()
      });

      fetch(SUPABASE_URL + '/rest/v1/visits', {
        method: 'POST',
        mode: 'cors',
        cache: 'no-store',
        keepalive: true,          // 화면을 닫아도 요청이 끝까지 가도록
        headers: {
          'apikey': SUPABASE_ANON_KEY,
          'Authorization': 'Bearer ' + SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
          'Prefer': 'return=minimal'
        },
        body: body
      }).catch(function () { /* 조용히 무시 */ });
    } catch (e) { /* 화면에는 어떤 영향도 주지 않습니다 */ }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', record);
  } else {
    record();
  }
})();
