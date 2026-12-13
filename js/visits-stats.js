/* =============================================================
   준투어 — 방문자 통계 요약 (admin.html · hq.html 상단 카드)
   -------------------------------------------------------------
   ▶ 데이터 : Supabase public.visits (관리자만 select 가능 · RLS)
   ▶ 집계   : 한국 시간(KST) 00:00 기준 오늘 / 최근 7일 / 누적
   ▶ 표시   : 오늘 방문 · 최근 7일 · 누적, 오늘 유입 경로별 건수, PC/모바일 비율
   ▶ 붙이는 법 : <div data-visits-stats data-theme="admin|hq" hidden></div>
                (테마는 페이지 톤에 맞춰 admin=크림·딥그린 / hq=네이비·골드)
   ============================================================= */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://lexomgfpawzxqoqbzrfp.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxleG9tZ2ZwYXd6eHFvcWJ6cmZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMzk0NzYsImV4cCI6MjExMTcxNTQ3Nn0.bL-TJprbdzyIMvLMdZytcjaNebX-q2AG_EHWj4T-m6c';

  var KST_MS = 9 * 60 * 60 * 1000;
  var SOURCES = [
    { key: 'naver',     label: '네이버',   color: '#03c75a' },
    { key: 'instagram', label: '인스타',   color: '#d6336c' },
    { key: 'youtube',   label: '유튜브',   color: '#e03131' },
    { key: 'kakao',     label: '카톡',     color: '#b8860b' },
    { key: 'google',    label: '구글',     color: '#1a73e8' },
    { key: 'facebook',  label: '페이스북', color: '#1877f2' },
    { key: 'tistory',   label: '티스토리', color: '#e8590c' },
    { key: 'daum',      label: '다음',     color: '#2b6cb0' },
    { key: 'direct',    label: '직접',     color: '#6b7280' },
    { key: 'other',     label: '기타',     color: '#8a7f6b' }
  ];

  var CSS = ''
    + '.vstat{--vsink:#243029;--vssub:#6d7a70;--vsline:#d9dedb;--vsbg:#fff;--vsaccent:#1b4d3e;--vschip:#f2f6f3;'
    + 'font-size:11.5px;color:var(--vsink);line-height:1.4}'
    + '.vstat[hidden]{display:none!important}'
    + '.vstat__box{background:var(--vsbg);border:1px solid var(--vsline);border-left:3px solid var(--vsaccent);'
    + 'border-radius:9px;padding:8px 12px 9px;margin-bottom:10px}'
    + '.vstat__top{display:flex;align-items:baseline;gap:6px}'
    + '.vstat__title{font-size:11px;font-weight:700;letter-spacing:.01em;color:var(--vsaccent)}'
    + '.vstat__meta{font-size:10px;color:var(--vssub)}'
    + '.vstat__body{display:flex;align-items:center;gap:6px 16px;flex-wrap:wrap;margin-top:3px}'
    + '.vstat__kpis{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap}'
    + '.vstat__k{display:flex;align-items:baseline;gap:3px;white-space:nowrap}'
    + '.vstat__k em{font-style:normal;font-size:10.5px;color:var(--vssub)}'
    + '.vstat__k b{font-size:17px;font-weight:700;letter-spacing:-.02em;font-variant-numeric:tabular-nums}'
    + '.vstat__k small{font-size:10px;color:var(--vssub)}'
    + '.vstat__k--today b{color:var(--vsaccent)}'
    + '.vstat__dev{display:flex;align-items:center;gap:1px;height:5px;width:74px;border-radius:99px;'
    + 'overflow:hidden;background:var(--vsline);flex:0 0 auto;align-self:center}'
    + '.vstat__dev i{display:block;height:100%}'
    + '.vstat__dev i.pc{background:var(--vsaccent)}'
    + '.vstat__dev i.mo{background:#b98b46}'
    + '.vstat__srcs{display:flex;align-items:center;gap:5px;flex-wrap:wrap}'
    + '.vstat__tag{display:inline-flex;align-items:center;gap:4px;padding:1px 7px;border-radius:999px;'
    + 'background:var(--vschip);border:1px solid var(--vsline);font-size:10.5px;color:var(--vsink);white-space:nowrap}'
    + '.vstat__tag b{font-weight:700;font-variant-numeric:tabular-nums}'
    + '.vstat__tag i{width:5px;height:5px;border-radius:50%;display:block}'
    + '.vstat__none{font-size:10.5px;color:var(--vssub)}'
    + '.vstat__reload{margin-left:auto;border:0;background:transparent;color:var(--vssub);font-size:11px;'
    + 'padding:2px 4px;border-radius:6px;cursor:pointer}'
    + '.vstat__reload:hover{background:var(--vschip)}'
    + '.vstat__err{font-size:10.5px;color:#a6402f}'
    + '@media(max-width:640px){.vstat__box{gap:8px 12px;padding:8px 10px}.vstat__k b{font-size:15px}'
    + '.vstat__kpis{gap:10px}.vstat__dev{width:54px}}'
    /* ---------------- hq.html — 네이비·골드 톤 ---------------- */
    + '.vstat[data-theme="hq"]{--vsink:#edf2f7;--vssub:#a9b7c9;--vsline:rgba(237,242,247,.18);'
    + '--vsbg:rgba(255,255,255,.075);--vsaccent:#d4af6a;--vschip:rgba(255,255,255,.09)}'
    + '.vstat[data-theme="hq"] .vstat__box{border-radius:13px;padding:11px 14px 12px;margin-bottom:12px;'
    + 'box-shadow:0 10px 26px rgba(12,18,28,.18)}'
    + '.vstat[data-theme="hq"] .vstat__k--today b{color:#f0d698}'
    + '.vstat[data-theme="hq"] .vstat__dev i.pc{background:#6edbb8}'
    + '.vstat[data-theme="hq"] .vstat__dev i.mo{background:#d4af6a}'
    + '.vstat[data-theme="hq"] .vstat__reload:hover{background:rgba(255,255,255,.1)}'
    + '.vstat[data-theme="hq"] .vstat__err{color:#ffb4a2}';

  var mount = null;
  var sb = null;
  var loading = false;

  function injectCss() {
    if (document.getElementById('vstat-css')) return;
    var st = document.createElement('style');
    st.id = 'vstat-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };

  /* KST 기준 오늘 00:00 (UTC Date 객체) */
  function kstTodayStart() {
    var t = new Date(Date.now() + KST_MS);
    return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) - KST_MS);
  }

  function num(n) {
    return (n == null ? '—' : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','));
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }

  function shell(html) {
    mount.hidden = false;
    mount.innerHTML = '<div class="vstat__box">' + html + '</div>';
  }

  function skeleton() {
    shell('<div class="vstat__top"><span class="vstat__title">📊 홈페이지 방문</span>'
      + '<span class="vstat__meta">불러오는 중…</span></div>');
  }

  function renderError(msg) {
    shell('<div class="vstat__top"><span class="vstat__title">📊 홈페이지 방문</span>'
      + '<span class="vstat__err">' + esc(msg) + '</span>'
      + reloadBtn() + '</div>');
  }

  function reloadBtn() {
    return '<button class="vstat__reload" type="button" data-vs-reload title="새로고침">↻</button>';
  }

  function counts(sb2, sinceIso) {
    var q = sb2.from('visits').select('id', { count: 'exact', head: true });
    if (sinceIso) q = q.gte('visited_at', sinceIso);
    return q;
  }

  function load() {
    if (loading) return;
    loading = true;
    skeleton();

    var today = kstTodayStart();
    var week = new Date(today.getTime() - 6 * 86400000);

    Promise.all([
      counts(sb, null),
      counts(sb, today.toISOString()),
      counts(sb, week.toISOString()),
      sb.from('visits').select('source,device').gte('visited_at', today.toISOString()).limit(2000)
    ]).then(function (res) {
      var total = res[0] && !res[0].error ? res[0].count : null;
      var todayN = res[1] && !res[1].error ? res[1].count : null;
      var weekN = res[2] && !res[2].error ? res[2].count : null;
      var rows = (res[3] && !res[3].error && res[3].data) ? res[3].data : [];
      var err = res[0] && res[0].error;

      if (err && !rows.length && todayN == null) {
        renderError(/permission|policy|jwt|401|403/i.test(String(err.message || err.code || ''))
          ? '방문 통계를 볼 권한이 없습니다. 관리자 계정으로 로그인해 주세요.'
          : '방문 통계를 불러오지 못했습니다. 잠시 뒤 ↻ 를 눌러 주세요.');
        loading = false;
        return;
      }

      var by = {}, pc = 0, mo = 0;
      rows.forEach(function (r) {
        var s = r.source || 'other';
        by[s] = (by[s] || 0) + 1;
        if (r.device === 'mobile') mo++; else pc++;
      });
      var devN = pc + mo;
      var pcPct = devN ? Math.round(pc / devN * 100) : 0;

      var tags = SOURCES.filter(function (s) { return by[s.key]; })
        .sort(function (a, b) { return by[b.key] - by[a.key]; })
        .map(function (s) {
          return '<span class="vstat__tag"><i style="background:' + s.color + '"></i>'
            + esc(s.label) + ' <b>' + num(by[s.key]) + '</b></span>';
        }).join('');

      var now = new Date();
      var hh = pad2((now.getUTCHours() + 9) % 24), mm = pad2(now.getUTCMinutes());

      shell(
        '<div class="vstat__top">'
          + '<span class="vstat__title">📊 홈페이지 방문</span>'
          + '<span class="vstat__meta">KST 오늘 00시 기준 · ' + hh + ':' + mm + '</span>'
          + reloadBtn()
        + '</div>'
        + '<div class="vstat__body">'
        + '<div class="vstat__kpis">'
          + '<span class="vstat__k vstat__k--today"><em>오늘</em><b>' + num(todayN) + '</b><small>건</small></span>'
          + '<span class="vstat__k"><em>최근 7일</em><b>' + num(weekN) + '</b><small>건</small></span>'
          + '<span class="vstat__k"><em>누적</em><b>' + num(total) + '</b><small>건</small></span>'
          + '<span class="vstat__k"><em>PC ' + (devN ? pcPct + '%' : '—') + '</em>'
          + '<span class="vstat__dev" title="오늘 PC ' + pc + '건 · 모바일 ' + mo + '건">'
          + '<i class="pc" style="width:' + (devN ? pcPct : 50) + '%"></i>'
          + '<i class="mo" style="width:' + (devN ? 100 - pcPct : 50) + '%"></i></span>'
          + '<em>모바일 ' + (devN ? (100 - pcPct) + '%' : '—') + '</em></span>'
        + '</div>'
        + '<div class="vstat__srcs">'
          + (tags || '<span class="vstat__none">오늘 유입 기록 없음</span>')
        + '</div>'
        + '</div>'
      );
      loading = false;
    }).catch(function () {
      renderError('방문 통계를 불러오지 못했습니다. 잠시 뒤 ↻ 를 눌러 주세요.');
      loading = false;
    });
  }

  function bind() {
    document.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-vs-reload]') : null;
      if (b) { e.preventDefault(); load(); }
    });
  }

  /* admin.js / hq.html 이 만든 Supabase 클라이언트를 그대로 씁니다(로그인 세션 공유). */
  function waitClient(tries) {
    tries = tries || 0;
    if (window.jtSb) return useClient(window.jtSb);
    if (tries >= 50) {
      if (window.supabase && window.supabase.createClient) {
        try {
          window.jtSb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
            auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
          });
          return useClient(window.jtSb);
        } catch (e) { /* 무시 */ }
      }
      return;
    }
    setTimeout(function () { waitClient(tries + 1); }, 200);
  }

  function useClient(client) {
    sb = client;
    sb.auth.getSession().then(function (r) {
      var s = r && r.data ? r.data.session : null;
      if (s && s.user) { load(); return; }
      waitSession(0);
    }).catch(function () { waitSession(0); });

    try {
      sb.auth.onAuthStateChange(function (ev, session) {
        if (session && session.user) load();
      });
    } catch (e) { /* 무시 */ }
  }

  /* 로그인 화면에서 막 돌아온 경우를 위해 잠깐 기다립니다. */
  function waitSession(tries) {
    if (tries >= 30) return;
    setTimeout(function () {
      sb.auth.getSession().then(function (r) {
        var s = r && r.data ? r.data.session : null;
        if (s && s.user) load();
        else waitSession(tries + 1);
      }).catch(function () { waitSession(tries + 1); });
    }, 400);
  }

  function init() {
    mount = document.querySelector('[data-visits-stats]');
    if (!mount) return;
    injectCss();
    bind();
    waitClient(0);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
