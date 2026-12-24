/* ===================================================================
   준투어 B2B 인보이스 제작기 (invoice.html) — js/invoice.js
   · 오른쪽 #sheet 은 모든 글자를 클릭해 바로 고친다 (contenteditable)
   · 입금가 정산 표는 단가 × 수량 → 금액, TOTAL · 잔금 자동 계산
   · 왼쪽은 출력 · 템플릿(3종) · 방콕 골프 옵션만 — 나머지는 종이에서 직접
   =================================================================== */
(function () {
  'use strict';

  var LS = 'joontour_invoice_v1';
  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  var CE = ' contenteditable="true" spellcheck="false"';
  /* 일정표 칸(지역·시간·골프장·여행일정·식사)은 white-space: pre-wrap — CSS 뿐 아니라 인라인으로도 넣어
     카톡 이미지 복사·JPG/PNG 캔버스(html2canvas)에서도 띄어쓰기(여러 칸·들여쓰기)가 그대로 나오게 */
  var WSP = ' style="white-space:pre-wrap"';
  var TODAY = '@today';

  /* ---------------------------------------------------------------- 유틸 */
  function $(id) { return document.getElementById(id); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function br(s) { return esc(s).replace(/\r?\n/g, '<br>'); }
  function phAttr(ph) { return ph ? ' data-ph="' + esc(ph) + '"' : ''; }

  /* ---------------- 항공 노선 · 시간 정리 (itinerary.html 과 같은 규칙) ----------------
     · 노선 : ICN-BKK 처럼 영문·숫자·하이픈만, 대문자로
     · IN 노선을 완성해 넣으면 OUT 은 반대 노선(BKK-ICN)으로 자동으로 채운다 (수동 수정 가능)
     · 시간 : 숫자만 처도 19:30 처럼 콜론이 자동으로 붙는다 */
  function planeRoute(v) {
    return String(v == null ? '' : v).toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 9);
  }
  function routeParts(v) {
    var m = /^([A-Z]{3})-([A-Z]{3})$/.exec(planeRoute(v));
    return m ? { from: m[1], to: m[2] } : null;
  }
  /* IN 노선이 「AAA-BBB」로 완성되면 OUT 을 「BBB-AAA」으로 뒤집어 넣는다.
     OUT 을 직접 고쳐 둔 경우에도 IN 을 다시 고치기 전에는 건드리지 않는다. */
  function flipOutRoute() {
    var p = routeParts(state.flt.in && state.flt.in.route);
    if (!p) return false;
    var want = p.to + '-' + p.from;
    var out = state.flt.out || (state.flt.out = {});
    if (planeRoute(out.route) === want) return false;
    out.route = want;
    var el = $('sheet').querySelector('[data-edit="flt"][data-leg="out"][data-k="route"]');
    if (el && document.activeElement !== el) el.textContent = want;
    return true;
  }

  /* 치는 중 — 193 → 19:3, 1930 → 19:30 */
  function fmtTimeTyping(v) {
    var raw = String(v == null ? '' : v).replace(/[^\d:]/g, '');
    if (!raw) return '';
    if (raw.indexOf(':') > -1) {
      var p = raw.split(':');
      return (p[0] || '').slice(0, 2) + ':' + (p[1] || '').slice(0, 2);
    }
    var d = raw.replace(/\D/g, '').slice(0, 4);
    if (d.length <= 2) return d;
    return d.slice(0, 2) + ':' + d.slice(2);
  }
  /* 칸을 벗어날 때 — 9:30 → 09:30, 19:3 → 19:03, 930 → 09:30 */
  function fmtTime(v) {
    var raw = String(v == null ? '' : v).replace(/[^\d:]/g, '');
    if (!raw) return '';
    var d = raw.replace(/\D/g, '');
    if (raw.indexOf(':') > -1) {
      var p = raw.split(':');
      var h = p[0] || '', m = p[1] || '';
      /* 930 처럼 세 자리로 친 시간이 93:0 으로 보이면 09:30 으로 읽는다 */
      if (h.length === 2 && m.length >= 1 && Number(h) > 23 && d.length === 3) return '0' + d.charAt(0) + ':' + d.slice(1);
      if (h.length === 1) h = '0' + h;
      if (m.length === 1) m = '0' + m;
      return h + ':' + m;
    }
    if (d.length === 3) return '0' + d.charAt(0) + ':' + d.slice(1);
    if (d.length === 4) return d.slice(0, 2) + ':' + d.slice(2);
    return d;
  }
  /* 시간 칸을 치는 동안 콜론을 자동으로 끼워 넣는다 — 커서는 친 숫자 자리에 그대로 */
  function paintFltTime(t) {
    var L = state.flt[t.leg] || {};
    var winsel = window.getSelection ? window.getSelection() : null;
    var digitsBefore = 0;
    if (winsel && winsel.rangeCount && t.el.contains(winsel.anchorNode)) {
      try {
        var r = document.createRange();
        r.selectNodeContents(t.el);
        r.setEnd(winsel.anchorNode, winsel.anchorOffset);
        digitsBefore = (r.toString().match(/\d/g) || []).length;
      } catch (e) { digitsBefore = 0; }
    }
    var before = String(L[t.k] == null ? '' : L[t.k]);
    var shown = fmtTimeTyping(before);
    L[t.k] = shown;
    /* 화면과 값이 다르면(예: 다섯 자를 넘게 치거나 콜론이 빠졌으면) 칸을 다시 쓴다 */
    if (t.el.textContent === shown) return;
    t.el.textContent = shown;
    if (!winsel) return;
    try {
      var node = t.el.firstChild;
      if (!node) return;
      var pos = 0, seen = 0;
      while (pos < node.length && seen < digitsBefore) {
        if (/\d/.test(node.nodeValue.charAt(pos))) seen++;
        pos++;
      }
      var rng = document.createRange();
      rng.setStart(node, pos);
      rng.collapse(true);
      winsel.removeAllRanges();
      winsel.addRange(rng);
    } catch (e) { /* 커서 위치는 못 잡아도 글자는 남긴다 */ }
  }


  function num(v) {
    var s = String(v == null ? '' : v).replace(/,/g, '').match(/-?\d+(\.\d+)?/);
    return s ? parseFloat(s[0]) : 0;
  }
  function qtyNum(v) {
    var m = String(v == null ? '' : v).replace(/,/g, '').match(/-?\d+(\.\d+)?/);
    return m ? parseFloat(m[0]) : 0;
  }
  function isBlank(v) { return v === null || v === undefined || String(v).replace(/[\s,]/g, '') === ''; }

  /* ---------------- 비고란 계산식 → 단가 자동 (대표님 지시 2026-12-24) ----------------
     비고에 「10.5만 × 14박」「13만 × 4박」「300바트 × 45원」「105,000 × 14」「10.5만원 x 14박」
     처럼 곱셈식을 적으면 계산 결과를 그 줄 '단가'에 넣는다 (금액 = 단가 × 인원/수량, TOTAL·잔금 자동).
     만/천/백/억 과 원·바트 같은 통화 글자는 숫자 뒤에서 읽고, 곱셈식이 아닌 일반 메모는 null — 기존 단가를 건드리지 않는다. */
  function parseNoteUnit(note) {
    var s = String(note == null ? '' : note);
    if (!s.trim()) return null;
    var NUM = '\\d[\\d,]*(?:\\.\\d+)?';
    var CUR = '(?:원|바트|달러|엔|불|유로|동|위안|링깃|페소|THB|USD|JPY|CNY)?';
    var MAGV = { '억': 100000000, '만': 10000, '천': 1000, '백': 100 };
    function factorAt(i) {
      var m = new RegExp('^(' + NUM + ')\\s*(억|만|천|백)?\\s*' + CUR).exec(s.slice(i));
      if (!m) return null;
      var v = parseFloat(m[1].replace(/,/g, ''));
      if (!isFinite(v)) return null;
      return { value: v * (m[2] ? MAGV[m[2]] : 1), end: i + m[0].length };
    }
    function skipWs(i) { while (i < s.length && /\s/.test(s.charAt(i))) i++; return i; }
    function opLenAt(i) {
      if (s.substr(i, 3) === '곱하기') return 3;
      return '×✕✖*xX'.indexOf(s.charAt(i)) >= 0 ? 1 : 0;
    }
    for (var i = 0; i < s.length; i++) {
      if (!/\d/.test(s.charAt(i))) continue;
      if (i > 0 && /[\d.,]/.test(s.charAt(i - 1))) continue;
      var f1 = factorAt(i);
      if (!f1) continue;
      var j = skipWs(f1.end);
      var ol = opLenAt(j);
      if (!ol) continue;
      j = skipWs(j + ol);
      if (j >= s.length || !/\d/.test(s.charAt(j))) continue;
      var f2 = factorAt(j);
      if (!f2) continue;
      var val = f1.value * f2.value, k = f2.end, guard = 0;
      while (guard++ < 5) {
        var j2 = skipWs(k), ol2 = opLenAt(j2);
        if (!ol2) break;
        var j3 = skipWs(j2 + ol2);
        if (j3 >= s.length || !/\d/.test(s.charAt(j3))) break;
        var f3 = factorAt(j3);
        if (!f3) break;
        val *= f3.value; k = f3.end;
      }
      if (isFinite(val) && val > 0) return Math.round(val);
    }
    return null;
  }
  function fmt(n) {
    var v = Math.round(num(n));
    var sign = v < 0 ? '-' : '';
    return sign + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function won(n) { return fmt(n) + '원'; }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function parseDate(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s) return null;
    var m = s.match(/(\d{4})\D{1,2}(\d{1,2})\D{1,2}(\d{1,2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    m = s.match(/^(\d{1,2})\D(\d{1,2})$/);
    if (m) return new Date(new Date().getFullYear(), +m[1] - 1, +m[2]);
    return null;
  }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function ymd(d) { return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()); }
  function mdw(d) { return (d.getMonth() + 1) + '.' + pad(d.getDate()) + '(' + WD[d.getDay()] + ')'; }
  function addDays(d, n) {
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() + n);
    return x;
  }

  /* ---------------------------------------------------------------- 상태 */
  var state = null;
  var tplKey = 'dynasty_inv';
  var undoState = null;
  var busy = false;
  var saveTimer = null;

  function blankDay() { return { span: 1, region: '', golf: '', time: '', schedule: '', meals: '' }; }
  function DAY(span, region, time, schedule, meals, golf) {
    return {
      span: span || 1, region: region || '', golf: golf || '', time: time || '',
      schedule: schedule || '', meals: meals || ''
    };
  }

  /* ---------------- 템플릿 3종 ---------------- */

  /* 1) 다이너스티 — 대표님 실제 엑셀 인보이스(261213 하나로투어 김흥중 대표님 3명 4박) 기준 */
  var TPL_DYNASTY = {
    tpl: 'dynasty_inv',
    title: '태국 다이너스티CC+실버우즈골프리조트 인보이스',
    notice: '※ 태국 입국 전 TDAC 신청해 주세요 (주소 하단 기재)',
    /* DATE — 템플릿을 새로 열 때는 오늘 날짜가 들어간다(loadTpl). 저장한 인보이스는 저장 당시 값 그대로 */
    date: TODAY,
    attn: '하나로투어 김흥중 대표님',
    from: '㈜준투어 신상훈 팀장',
    team: '하나로투어 김흥중 대표님',
    pax: 3,
    start: '2026-12-13',
    nights: 4,
    redeye: true,
    flt: {
      in: { route: 'ICN-BKK', no: 'OZ743', dep: '07:10', arr: '11:15' },
      out: { route: 'BKK-ICN', no: 'KE658', dep: '21:30', arr: '04:45', next: true }
    },
    includes: [
      ' - 실버우즈리조트 2인1실, 1인 1실 1객실',
      ' - 그린피 주중 36홀, 주말 및 현지 공휴일 18홀',
      ' - 일정 내 하루 3끼 식사',
      ' - 도착일 석식 300바트',
      ' - 전신맛사지 90분 / 팁 별도'
    ].join('\n'),
    excludes: [
      ' - 1인 18홀 캐디피 400바트, 카트 700바트 / 캐디팁 300바트',
      ' - 공항 미팅센딩비용 3인 이하 시 1팀 $200',
      ' - 맛사지사 팁 1인 100바트'
    ].join('\n'),
    lines: [
      { name: '입금가', unit: 520000, qty: '3명', amount: null, note: '13만 × 4박', manual: false },
      { name: '싱글룸', unit: 30000, qty: '4박', amount: null, note: '', manual: false },
      { name: '도착일 석식', unit: 13500, qty: '3명', amount: null, note: '300바트 × 45원', manual: false }
    ],
    deposit: { amount: 150000, due: '2026-08-28까지 입금 부탁드립니다.', note: '31일 전 취소 시 전액 환불 / 1인 5만원' },
    balance: { due: '2026-11-29까지 입금 부탁드립니다.', account: '㈜준투어 농협 031-215-18722-08' },
    memo: '',
    meeting: '입국심사 후 방콕 환영객 장소 B출구 나와 4번 게이트 앞 [실버우즈 - 고객님 성함] 찾아주세요',
    local: [
      '정용상 프로 : 연락처 출발 전 안내',
      'Silver Woods Resort (TEL 084-033-1919)',
      '주소 888 Phai Hu Chang, Bang Len District, Nakhon Pathom 73130 태국'
    ].join('\n'),
    golfMode: false,
    days: [
      DAY(1, '인천\n방콕', '', [
        '인천 출발',
        '방콕 도착',
        'B출구 4번 게이트 [실버우즈 - 고객님 성함] 찾아주세요',
        '리조트 도착 · 체크인 후 휴식',
        'RESORT : SILVERWOODS RESORT'
      ].join('\n'), '중 : 기내식 불포함\n석 : 리조트 포함'),
      DAY(1, '방콕', '전 일', [
        '리조트 조식 후, 골프장 이동 — 리조트 앞 캐디·카트 대기',
        '다이너스티CC 라운드 — 티오프 시간 현지 안내',
        '석식 후 휴식 / 드라이빙레인지 · 야외수영장 이용'
      ].join('\n'), '조: 리조트\n중: 리조트\n석: 리조트'),
      DAY(1, '방콕', '전 일', [
        '리조트 조식 후, 골프장 이동 — 리조트 앞 캐디·카트 대기',
        '다이너스티CC 라운드 — 티오프 시간 현지 안내',
        '석식 후 휴식 / 드라이빙레인지 · 야외수영장 이용'
      ].join('\n'), '조: 리조트\n중: 리조트\n석: 리조트'),
      DAY(1, '방콕', '전 일', [
        '리조트 조식 후, 골프장 이동 — 리조트 앞 캐디·카트 대기',
        '다이너스티CC 라운드 — 티오프 시간 현지 안내',
        '석식 후 휴식 / 드라이빙레인지 · 야외수영장 이용'
      ].join('\n'), '조: 리조트\n중: 리조트\n석: 리조트'),
      DAY(1, '방콕', '전 일', [
        '리조트 조식 후, 골프장 이동 — 리조트 앞 캐디·카트 대기',
        '다이너스티CC 라운드 — 티오프 시간 현지 안내',
        '레이트 체크아웃 18:00 · 석식 후 공항 이동'
      ].join('\n'), '조: 리조트\n중: 리조트\n석: 리조트'),
      DAY(1, '방콕\n인천', '21:30\n04:45', '방콕 출발\n인천 도착', '')
    ]
  };

  /* 2) 후아힌 타나랏CC — 다이너스티 기본 틀에 타나랏 상품 내용을 넣은 확정본 */
  var TPL_THANARAT = {
    tpl: 'thanarat_inv',
    title: '태국 프란부리(후아힌) 타나랏CC 인보이스',
    notice: '※ 태국 입국 전 TDAC 신청해 주세요 (주소 하단 기재)',
    date: TODAY,
    attn: '○○○ 여행사 ○○○ 담당자님',
    from: '㈜준투어 신상훈 팀장',
    team: '○○○ 고객님',
    pax: 4,
    start: '2027-01-15',
    nights: 10,
    redeye: true,
    flt: {
      in: { route: 'ICN-BKK', no: 'KE651', dep: '', arr: '' },
      out: { route: 'BKK-ICN', no: 'KE652', dep: '', arr: '', next: false }
    },
    includes: [
      ' - 한국인 스텝 리조트, 골프장 내 상주',
      ' - 바쿠스 홈 리조트 2인 1실 (3성급 / 바닷가 앞 도보 1분, 편의점 5분, 노천펍 1분)',
      ' - 전 일정 식사 (조식 리조트 한식, 중식 클럽하우스 한식, 석식 리조트 한식)',
      ' - 타나랏CC 27홀 그린피 + 카트 (2인 1카트)',
      ' - 일정 내 세탁 서비스',
      ' - 매주 금·토 야시장 무료 셔틀 운영 (체류 인원에 따라 주 1~2회)',
      ' - 리조트 레이트 체크아웃 16:00'
    ].join('\n'),
    excludes: [
      ' - 캐디피·팁 (2인 1캐디 기준) 1인 18홀 350바트, 1인 27홀 550바트',
      ' - 미팅·샌딩비 1인 $60 (4인 이상 기준 / 3인 이하 시 1팀 $240)'
    ].join('\n'),
    lines: [
      { name: '입금가', unit: 1050000, qty: '4명', amount: null, note: '10.5만 × 10박 (10박↑ 10.5만 / 9박↓ 11만)', manual: false },
      { name: '싱글룸', unit: 0, qty: '10박', amount: null, note: '', manual: false }
    ],
    deposit: { amount: 400000, due: '', note: '31일 전 취소 시 전액 환불 / 1인 5만원' },
    balance: { due: '', account: '㈜준투어 농협 031-215-18722-08' },
    memo: '',
    meeting: '방콕 공항 B출구 나와 외부 3번 문 앞 환영객 장소에서 [고객님 성함] 피켓을 찾아주세요. (공항 미팅은 공항직원(태국인)이 하며, 호텔에서 한국인 직원이 안내합니다.)',
    local: [
      '숙박 유형 호텔 : BACCHUS HOME RESORT',
      '주 : PRACHUAP KHIRIKHAN / 지구 : PRANBURI DISTRICT / 하위지구 : PAK NAM PRAN / 우편번호 : 77220',
      '호텔 전화번호 : 032-510-753',
      '주소 : 478/7 Pak Nam Pran, Pran Buri District, Prachuap Khiri Khan'
    ].join('\n'),
    golfMode: false,
    days: [
      DAY(1, '인천\n방콕\n프란부리', '', [
        '인천 국제공항 출발',
        '방콕 도착 — B출구 외부 3번 문 앞 피켓 미팅 후 리조트 이동 (약 3시간)',
        '한국 스텝 미팅 · 리조트 체크인',
        'RESORT : BACCHUS HOME RESORT'
      ].join('\n'), '석 : 기내식'),
      DAY(1, '프란부리\n(후아힌)', '전 일', [
        '리조트 조식 후 골프장 이동 (15~20분)',
        '● 타나랏CC 27홀 라운드',
        '리조트 복귀 석식 후 자유일정'
      ].join('\n'), '조: 리조트\n중: 클럽하우스\n석: 리조트'),
      DAY(8, '프란부리\n(후아힌)', '전 일', [
        '리조트 조식 후 골프장 이동 (15~20분)',
        '● 타나랏CC 27홀 라운드',
        '리조트 복귀 석식 후 자유일정',
        '(매주 금·토 야시장 무료 셔틀 운행)'
      ].join('\n'), '조: 리조트\n중: 클럽하우스\n석: 리조트'),
      DAY(1, '프란부리\n방콕', '전 일', [
        '리조트 조식 후 골프장 이동 (15~20분)',
        '● 타나랏CC 27홀 라운드',
        '리조트 복귀 정비 후 공항 이동'
      ].join('\n'), '조: 리조트\n중: 클럽하우스\n석: 리조트'),
      DAY(1, '방콕\n인천', '', '방콕 출발\n인천 도착', '')
    ]
  };

  /* 3) 방콕 골프 — 골프장 · 티업시간 칸이 따로 있는 유일한 템플릿 */
  var TPL_BANGKOK = {
    tpl: 'bangkok_inv',
    title: '방콕 실속 가성비 인보이스',
    notice: '※ 태국 입국 전 TDAC 신청해 주세요 (주소 하단 기재) · 골프장 순서는 현지 사정에 따라 변동될 수 있습니다.',
    date: TODAY,
    attn: '골프여행닷컴 ○○○ 담당자님',
    from: '㈜준투어 신상훈 팀장',
    team: '○○○ 고객님',
    pax: 4,
    start: '2026-10-08',
    nights: 3,
    redeye: true,
    flt: {
      in: { route: 'PUS-BKK', no: '7C2551', dep: '20:00', arr: '23:50' },
      out: { route: 'BKK-PUS', no: '7C2552', dep: '00:50', arr: '08:30', next: false }
    },
    includes: [
      ' - 타운인타운 호텔 2인 1실 (구글평점 4성급 / 조식 포함)',
      ' - 골프장 그린피 + 카트',
      ' - 타논뷰CC 라운드 시 중식'
    ].join('\n'),
    excludes: [
      ' - 자유석식 (호텔 주변 맛집 안내)',
      ' - RSU비스타CC, 로터스밸리CC 라운드 시 중식',
      ' - 미팅·샌딩 & 교통비: 1인 $60 (4인 이상)',
      ' - 1인 18홀 캐디피 400바트 · 캐디팁 400바트~'
    ].join('\n'),
    lines: [
      { name: '입금가', unit: 390000, qty: '4명', amount: null, note: '1박 13만 × 3박', manual: false },
      { name: '싱글룸', unit: 0, qty: '3박', amount: null, note: '', manual: false }
    ],
    deposit: { amount: 0, due: '', note: '31일 전 취소 시 전액 환불 / 1인 5만원' },
    balance: { due: '', account: '㈜준투어 농협 031-215-18722-08' },
    memo: '',
    meeting: '방콕 공항 B출구 나와 외부 4번 문 앞 환영객 장소에서 [타논골프 - 고객님 성함] 피켓을 찾으세요. (공항 미팅은 공항직원(태국인)이 하며, 호텔에서 한국인 직원이 안내합니다.)',
    local: '임철호 대표 081-981-5545 / Town in Town Hotel - 300/1 Srivara Rd, Phlabphla, Wang Thonglang, Bangkok 10310',
    golfMode: true,
    days: [
      DAY(1, '부산\n방콕', '20:00\n23:50', [
        '부산(김해) 국제공항 출발',
        '방콕 도착 — B출구 외부 4번 문 앞 피켓 미팅 후 호텔 이동 (약 30분)',
        '한국 스텝 미팅 · 호텔 체크인',
        'HOTEL : Town in Town'
      ].join('\n'), '석: 불포함', ''),
      DAY(1, '방콕', '전 일', [
        '호텔 조식 후 골프장 이동',
        '타논뷰CC 36홀 라운드',
        '호텔 복귀 후 자유일정'
      ].join('\n'), '조: 호텔\n중: 불포함(타논뷰CC 포함)\n석: 불포함', '타논뷰CC 36홀\n티업 현지 안내'),
      DAY(1, '방콕', '전 일', [
        '호텔 조식 후 골프장 이동',
        'RSU비스타CC 18홀 라운드',
        '호텔 복귀 후 자유일정'
      ].join('\n'), '조: 호텔\n중: 불포함\n석: 불포함', 'RSU비스타CC 18홀\n티업 12:00'),
      DAY(1, '방콕', '전 일', [
        '호텔 조식 후 체크아웃 · 골프장 이동',
        '로터스밸리CC 18홀 라운드',
        '자유석식 후 공항 이동'
      ].join('\n'), '조: 호텔\n중: 불포함\n석: 불포함', '로터스밸리CC 18홀\n티업 11:50'),
      DAY(1, '방콕\n부산', '00:50\n08:30', '방콕 출발\n부산 도착', '', '')
    ]
  };

  var TPLS = { dynasty_inv: TPL_DYNASTY, thanarat_inv: TPL_THANARAT, bangkok_inv: TPL_BANGKOK };

  /* ---------------------------------------------------------------- 계산 */
  function daySum() {
    var n = 0;
    (state.days || []).forEach(function (d) { n += Math.max(1, parseInt(d.span, 10) || 1); });
    return n;
  }
  function dayCount() { return (state.nights || 0) + (state.redeye ? 1 : 0) + 1; }
  function startDate() { return parseDate(state.start); }
  function endDate() {
    var s = startDate();
    return s ? addDays(s, (state.nights || 0) + (state.redeye ? 1 : 0)) : null;
  }
  function periodText() { return (state.nights || 0) + '박 ' + dayCount() + '일'; }
  function rangeText() {
    var s = startDate(), e = endDate();
    return (s && e) ? ymd(s) + ' ~ ' + ymd(e) : '';
  }

  /* ---------------- 입금기한 자동 ----------------
     · 예약금 : 오늘 + 3일까지
     · 잔금   : 출발일 D-14 까지  (대표님 지시 2026-12-24 · 예: 출발 2027-01-07 → 잔금 2026-12-24)
     템플릿을 새로 열 때는 둘 다 채우고, 기간(출발일·박수)을 바꿀 때는 잔금만 D-14로 따라 움직인다.
     예약금·잔금 입금일 칸을 직접 고치거나 지우면 그 칸은 수동(dueManual)으로 보고 자동으로 덮지 않는다.
     「입금기한 채우기」 버튼을 누르면 수동 표시를 풀고 둘 다 다시 채운다.
     저장한 인보이스를 불러올 때는 저장 당시 글 그대로 둔다(예전 D-9 자동값만 D-14로 옮겨 준다). */
  var DEPOSIT_DAYS = 3;
  var BALANCE_DAYS = 14;

  function dueText(d) { return d ? iso(d) + '까지 입금 부탁드립니다.' : ''; }

  function autoDues(startish) {
    var s = parseDate(startish) || startDate();
    state.deposit = state.deposit || {};
    state.balance = state.balance || {};
    state.deposit.due = dueText(addDays(new Date(), DEPOSIT_DAYS));
    state.deposit.dueManual = false;
    state.balance.due = s ? dueText(addDays(s, -BALANCE_DAYS)) : '';
    state.balance.dueManual = false;
  }

  /* 출발일이 바뀔 때 잔금 입금기한만 D-14로 따라 움직인다 (직접 고친·지운 칸은 그대로 둔다) */
  function updateBalanceDue(startish) {
    var s = parseDate(startish) || startDate();
    state.balance = state.balance || {};
    if (!s || state.balance.dueManual) return false;
    var want = dueText(addDays(s, -BALANCE_DAYS));
    if (state.balance.due === want) return false;
    state.balance.due = want;
    return true;
  }

  function lineAmount(r) {
    if (r.manual && r.amount != null && r.amount !== '') return num(r.amount);
    if (isBlank(r.unit) && !qtyNum(r.qty)) return null;
    return num(r.unit) * qtyNum(r.qty);
  }
  function totalAmount() {
    var sum = 0;
    (state.lines || []).forEach(function (r) { var a = lineAmount(r); if (a != null) sum += a; });
    return sum;
  }
  function depositAmount() { return isBlank(state.deposit.amount) ? 0 : num(state.deposit.amount); }
  function balanceAmount() {
    var t = totalAmount();
    if (!t && !depositAmount()) return null;
    return t - depositAmount();
  }
  function amountText(r) {
    var a = lineAmount(r);
    return a == null ? '<span class="dim">－</span>' : esc(fmt(a));
  }
  function totalText() {
    var t = totalAmount();
    return t ? esc(won(t)) : '<span class="dim">－</span>';
  }
  function balanceText() {
    var b = balanceAmount();
    return b == null ? '<span class="dim">－</span>' : esc(won(b));
  }

  /* ---------------------------------------------------------------- 그리기 */
  function ed(key, html, ph) {
    return '<span' + CE + ' data-edit="field" data-k="' + key + '"' + phAttr(ph) + '>' + html + '</span>';
  }
  function eda(leg, k, html, ph) {
    return '<span' + CE + ' data-edit="flt" data-leg="' + leg + '" data-k="' + k + '"' + phAttr(ph) + '>' + html + '</span>';
  }

  /* 제목 · ※ 안내 줄 · DATE/ATTN/FROM
     왼쪽엔 제목과 빨간 ※ 안내 줄, 오른쪽엔 DATE/ATTN/FROM 을 ※ 줄과 같은 높이에 두고 표 바로 위에 붙인다
     (대표님 2026-12-17: "제목 글씨는 조금 더 크게, 제목과 빨간 줄 사이는 좁게,
      DATE/ATTN/FROM 은 오른쪽 위에서 내려 ※ 안내 줄 옆·표 바로 위에 맞춰 주세요") */
  function headHTML() {
    var d = parseDate(state.date);
    var dateTxt = d ? ymd(d) : esc(state.date || '');
    var h = '<div class="inv-head"><div class="inv-head__l">';
    h += '<h1 class="inv-title"><i>▶</i>' + ed('title', esc(state.title), '상품명 — 클릭해 입력') + '</h1>';
    h += '<p class="inv-notice">' + ed('notice', esc(state.notice), '※ 안내문 — 클릭해 입력') + '</p>';
    h += '</div><table class="inv-meta"><tbody>';
    h += '<tr><th>DATE</th><td>' + ed('date', dateTxt, 'YYYY-MM-DD') + '</td></tr>';
    h += '<tr class="inv-meta__attn"><th>ATTN</th><td>' + ed('attn', esc(state.attn), '거래처 담당자님') + '</td></tr>';
    h += '<tr><th>FROM</th><td>' + ed('from', esc(state.from), '㈜준투어 신상훈 팀장') + '</td></tr>';
    h += '</tbody></table></div>';
    return h;
  }

  function flightHTML() {
    var lg = state.flt;
    function leg(k, L) {
      var next = '';
      if (k === 'out') {
        next = '<i class="flt-next' + (L.next ? '' : ' is-off') + '" data-flt-next="out" title="도착이 다음 날(+1일) 표시">+1일</i>';
      }
      return '<tr>' +
        '<td class="tbi__k">' + (k === 'in' ? 'IN' : 'OUT') + '</td>' +
        '<td class="tbi__r">' + eda(k, 'route', esc(planeRoute(L.route)), 'ICN-BKK') + '</td>' +
        '<td class="tbi__n">' + eda(k, 'no', esc(L.no), '편명') + '</td>' +
        '<td class="tbi__t">' + eda(k, 'dep', esc(fmtTime(L.dep)), '00:00') +
        '<em class="flt-arrow' + ((L.dep || L.arr) ? '' : ' is-empty') + '">→</em>' +
        eda(k, 'arr', esc(fmtTime(L.arr)), '00:00') + next + '</td>' +
        '</tr>';
    }
    return '<table class="tbi"><tbody>' + leg('in', lg.in) + leg('out', lg.out) + '</tbody></table>';
  }

  function summaryHTML() {
    var h = '<table class="tb tb--sum"><colgroup><col style="width:96px"><col></colgroup><tbody>';
    h += '<tr><th>팀 명</th><td class="v">' + ed('team', esc(state.team), '거래처 · 대표님 성함') +
      ' <span class="dim">/</span> ' + ed('pax', state.pax ? esc(state.pax) : '', '3') + '<span class="dim">명</span></td></tr>';
    h += '<tr><th>일 정</th><td class="jump" data-pop="period" title="클릭하면 출발일·박수를 바꿉니다">' +
      '<span class="v">' + esc(rangeText()) + '</span> <span class="dim">/ ' + esc(periodText()) + '</span>' +
      '<i class="ed-hint">✎ 기간</i></td></tr>';
    h += '<tr><th>항공스케줄</th><td>' + flightHTML() + '</td></tr>';
    h += '<tr><th>포함사항</th><td' + CE + ' data-edit="field" data-k="includes"' + phAttr('포함사항을 한 줄에 하나씩 — 클릭해 입력') + '>' + br(state.includes) + '</td></tr>';
    h += '<tr><th>불포함<br>현지지불</th><td' + CE + ' data-edit="field" data-k="excludes"' + phAttr('불포함 · 현지지불 항목 — 클릭해 입력') + '>' + br(state.excludes) + '</td></tr>';
    return h + '</tbody></table>';
  }

  function moneyHTML() {
    /* 1차 세로선 96px · 2차 세로선 96+108=204px — 일정표 지역/시간 경계와 같은 위치 (대표님 2026-12-24) */
    var h = '<table class="tb tb--money"><colgroup><col style="width:96px"><col style="width:108px"><col style="width:86px"><col style="width:118px"><col></colgroup>';
    h += '<thead><tr><th>항 목</th><th>단가</th><th>인원/수량</th><th>금액</th><th>비고</th></tr></thead><tbody>';
    (state.lines || []).forEach(function (r, i) {
      h += '<tr>' +
        '<td class="m-name"' + CE + ' data-edit="line" data-i="' + i + '" data-k="name"' + phAttr('항목') + '>' + esc(r.name) + '</td>' +
        '<td class="num"' + CE + ' data-edit="line" data-i="' + i + '" data-k="unit"' + phAttr('0') + '>' + (isBlank(r.unit) ? '' : esc(fmt(r.unit))) + '</td>' +
        '<td class="ctr"' + CE + ' data-edit="line" data-i="' + i + '" data-k="qty"' + phAttr('3명') + '>' + esc(r.qty) + '</td>' +
        '<td class="num amount"' + CE + ' data-edit="line" data-i="' + i + '" data-k="amount" title="단가 × 수량 자동 (직접 고쳐도 됩니다)"' + phAttr('자동') + '>' + amountText(r) + '</td>' +
        '<td class="note"' + CE + ' data-edit="line" data-i="' + i + '" data-k="note"' + phAttr('예: 13만 × 4박') + '>' + esc(r.note) + '</td>' +
        '</tr>';
    });
    h += '<tr class="tot"><td class="tot-merged" colspan="5"><span class="tot-label">TOTAL</span> <span class="tot-amt" id="cellTotal">' + totalText() + '</span></td></tr>';
    h += '<tr class="dep"><th>예약금</th>' +
      '<td class="num"' + CE + ' data-edit="bucket" data-b="deposit" data-k="amount"' + phAttr('0') + '>' +
      (isBlank(state.deposit.amount) ? '' : esc(fmt(state.deposit.amount))) + '</td>' +
      '<td class="due" colspan="2"' + CE + ' data-edit="bucket" data-b="deposit" data-k="due"' + phAttr('YYYY-MM-DD까지') + '>' + esc(state.deposit.due) + '</td>' +
      '<td class="note"' + CE + ' data-edit="bucket" data-b="deposit" data-k="note"' + phAttr('취소·환불 규정') + '>' + esc(state.deposit.note) + '</td></tr>';
    h += '<tr class="bal"><th>잔 금</th>' +
      '<td class="num amount" id="cellBal" title="TOTAL − 예약금 자동 계산">' + balanceText() + '</td>' +
      '<td class="due" colspan="2"' + CE + ' data-edit="bucket" data-b="balance" data-k="due"' + phAttr('YYYY-MM-DD까지') + '>' + esc(state.balance.due) + '</td>' +
      '<td class="note"' + CE + ' data-edit="bucket" data-b="balance" data-k="account"' + phAttr('계좌') + '>' + esc(state.balance.account) + '</td></tr>';
    return h + '</tbody></table>';
  }

  /* ---------------- 일정표 시간 — 항공스케줄 시간을 출발·도착 줄에 붙인다 ----------------
     기본 일정표(itinerary.html)와 같은 규칙: 1일차(IN)·마지막 날(OUT)의 「출발 / 도착」 줄
     자리에 항공 시간이 나란히 오도록 시간 칸 앞을 빈 줄로 비운다.
     「전 일」처럼 직접 적어 둔 글자는 건드리지 않는다. */
  var FLIGHT_LINE = /^([가-힣A-Za-z0-9]+)\s*(출발|도착)\s*(?:[\u2014\u2013\-:~].*)?$/;
  function stripLeadTime(line) { return String(line == null ? '' : line).replace(/^\s*\d{1,2}:\d{2}\s*/, ''); }

  function flightSlots(day) {
    var lines = String((day && day.schedule) || '').split('\n');
    var vis = -1, dep = -1, arr = -1;
    for (var k = 0; k < lines.length; k++) {
      if (!lines[k].trim()) continue;      /* 화면에 그려지는 줄만 센다 */
      vis++;
      var m = FLIGHT_LINE.exec(stripLeadTime(lines[k]).trim());
      if (!m) continue;
      if (m[2] === '출발' && dep < 0) dep = vis;
      else if (m[2] === '도착' && arr < 0) arr = vis;
    }
    return { dep: dep, arr: arr };
  }

  function onlyTimes(v) {
    var a = String(v == null ? '' : v).split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    return a.length > 0 && a.every(function (s) { return /^\d{1,2}:\d{2}$/.test(s); });
  }

  function flightTimeCell(day, leg) {
    var d = String((leg && leg.dep) || '').trim(), a = String((leg && leg.arr) || '').trim();
    if (!d && !a) return '';
    var idx = flightSlots(day);
    var dp = idx.dep >= 0 ? idx.dep : 0;
    var ap = idx.arr >= 0 ? idx.arr : dp + 1;
    if (ap <= dp) ap = dp + 1;
    /* 골프장·티업 줄이 일정 맨 위에 한 줄 더 있으면 그만큼 시간도 내려준다 */
    var g = (state.golfMode && String(day.golf || '').trim()) ? String(day.golf).replace(/\s+$/, '').split('\n').length : 0;
    dp += g;
    ap += g;
    var n = (a ? ap : dp) + 1, out = [];
    for (var i = 0; i < n; i++) out.push('');
    out[dp] = d;
    if (a) out[ap] = a;
    return out.join('\n');
  }

  /* 일정표 1일차·마지막 날의 「시간」 칸만 다시 칠한다 (커서·초점을 살린다) */
  function repaintDayTimes() {
    var ds = state.days || [];
    if (!ds.length) return;
    var idx = [0];
    if (ds.length > 1) idx.push(ds.length - 1);
    idx.forEach(function (i) {
      var cell = $('sheet').querySelector('[data-edit="day"][data-i="' + i + '"][data-k="time"]');
      if (cell && cell !== document.activeElement) cell.innerHTML = br((ds[i] || {}).time || '');
    });
  }

  /* 항공 시간 칸이 바뀌었으면 true — 바뀐 것이 있을 때만 다시 그린다 */
  function syncDayTimes() {
    var ds = state.days || [];
    if (!ds.length) return false;
    var dirty = false;
    var pairs = [[0, state.flt.in]];
    if (ds.length > 1) pairs.push([ds.length - 1, state.flt.out]);
    pairs.forEach(function (p) {
      var day = ds[p[0]], leg = p[1] || {};
      if (!day) return;
      var cell = flightTimeCell(day, leg);
      var cur = String(day.time || '');
      if (cell) {
        if (cur !== cell && (!cur.trim() || onlyTimes(cur))) { day.time = cell; dirty = true; }
      } else if (onlyTimes(cur)) {
        day.time = '';
        dirty = true;
      }
    });
    return dirty;
  }

  /* 확정 일정표 — 세 템플릿 모두 같은 5열 (일자 | 지역 | 시간 | 여행일정 | 식사)
     방콕 골프의 골프장·티업시간은 여행일정 칸 맨 위에 진한 초록 한 줄로 들어간다.
     일정 줄 중 골프장 라운드 줄도 세 템플릿 모두 진한 초록으로 표시한다 (대표님 2026-12-17). */
  function isGolfLine(line) {
    var t = String(line || '');
    if (!t.trim()) return false;
    if (/\*\*[^*]+\*\*/.test(t)) return false;          /* **텍스트** 로 직접 강조한 줄은 따로 처리 */
    if (/라운드/.test(t) && /(CC|골프|그린피|홀)/i.test(t)) return true;
    if (/\d+\s*홀/.test(t)) return true;
    if (/CC/i.test(t) && /(라운드|홀)/.test(t)) return true;
    return false;
  }
  /* 일정 줄 — 골프장 라운드 줄(골프장명·티업)은 진한 초록 굵게. **텍스트** 는 그 부분만 초록 */
  function schHTML(text) {
    return String(text == null ? '' : text).split(/\r?\n/).map(function (line) {
      if (!line.trim()) return esc(line);   /* 빈 줄·공백만 있는 줄도 지우지 않는다 */
      if (/\*\*[^*]+\*\*/.test(line)) {
        var out = '', last = 0, m, re = /\*\*([^*]+)\*\*/g;
        while ((m = re.exec(line))) {
          out += esc(line.slice(last, m.index));
          out += '<span class="d-golf">' + esc(m[1]) + '</span>';
          last = re.lastIndex;
        }
        return out + esc(line.slice(last));
      }
      return isGolfLine(line) ? '<span class="d-golf">' + esc(line) + '</span>' : esc(line);
    }).join('<br>');
  }

  /* ---------------- 마지막 날 일자 — 출발일(위) · 도착일(아래) 두 줄 ----------------
     항공 OUT 에 +1일이 붙거나 출발시각이 도착시각보다 늦은(밤 비행)이면 위 줄에 전날(출발일),
     아래 줄에 도착일. 당일 도착이면 두 줄 다 같은 날로 둔다.
     두 줄 모두 클릭해 고칠 수 있고, 손으로 고친 줄(…Manual)은 자동값으로 덮지 않는다.
     (대표님 2026-12-17: 마지막 날은 출발일과 도착일이 다를 수 있으니 일자 칸을 위아래 두 줄로) */
  function toMin(v) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(v == null ? '' : v).trim());
    return m ? (+m[1]) * 60 + (+m[2]) : null;
  }
  function outNextDay() {
    var o = (state.flt && state.flt.out) || {};
    if (o.next) return true;
    var d = toMin(fmtTime(o.dep)), a = toMin(fmtTime(o.arr));
    return d != null && a != null && a < d;   /* 출발시각 > 도착시각 → 자정을 넘어 다음 날 도착 */
  }
  function lastDayBase() {
    var ds = state.days || [];
    if (!ds.length) return null;
    var i = ds.length - 1, s = startDate(), start = 0;
    for (var k = 0; k < i; k++) start += Math.max(1, parseInt(ds[k].span, 10) || 1);
    var span = Math.max(1, parseInt(ds[i].span, 10) || 1);
    return { i: i, d: ds[i], start: start, span: span, s: s, arrDate: s ? addDays(s, start + span - 1) : null };
  }
  function autoLastDates() {
    var b = lastDayBase();
    if (!b || !b.arrDate) return { dep: '', arr: '' };
    var arr = mdw(b.arrDate);
    return outNextDay() ? { dep: mdw(addDays(b.arrDate, -1)), arr: arr } : { dep: arr, arr: arr };
  }
  function lastDateValue(k) {
    var b = lastDayBase();
    if (!b) return '';
    if (b.d[k === 'depDate' ? 'depManual' : 'arrManual']) return String(b.d[k] || '');
    var a = autoLastDates();
    return k === 'depDate' ? a.dep : a.arr;
  }
  function syncDayDates() {
    var b = lastDayBase();
    if (!b) return false;
    var a = autoLastDates(), dirty = false;
    if (!b.d.depManual && String(b.d.depDate || '') !== a.dep) { b.d.depDate = a.dep; dirty = true; }
    if (!b.d.arrManual && String(b.d.arrDate || '') !== a.arr) { b.d.arrDate = a.arr; dirty = true; }
    return dirty;
  }
  function repaintDayDates() {
    var b = lastDayBase();
    if (!b) return;
    ['depDate', 'arrDate'].forEach(function (k) {
      var cell = $('sheet').querySelector('[data-edit="day"][data-i="' + b.i + '"][data-k="' + k + '"]');
      if (cell && cell !== document.activeElement) cell.textContent = lastDateValue(k);
    });
  }

  function dayHTML() {
    var golf = !!state.golfMode;
    var s = startDate();
    /* 일자 96px · 지역 108px → 지역/시간 경계 204px = 금액표 단가/인원·수량 경계와 1직선 (대표님 2026-12-24) */
    var cols = '<col style="width:96px"><col style="width:108px"><col style="width:52px"><col><col style="width:94px">';
    var head = '<tr><th>일 자</th><th>지 역</th><th>시 간</th><th>여 행 일 정</th><th>식 사</th></tr>';

    var offset = 0;
    var lastIdx = (state.days || []).length - 1;
    var body = (state.days || []).map(function (d, i) {
      var span = Math.max(1, parseInt(d.span, 10) || 1);
      var start = offset;
      offset += span;

      var dateCell, tdOpen;
      if (i === lastIdx) {
        /* 마지막 날 — 출발일(위) · 도착일(아래) 두 줄, 둘 다 클릭해 고친다. N일차는 그 아래 */
        dateCell = '<span class="d-date"' + CE + ' data-edit="day" data-i="' + i + '" data-k="depDate"' + phAttr('출발일') + '>' + esc(lastDateValue('depDate')) + '</span>' +
          '<span class="d-date"' + CE + ' data-edit="day" data-i="' + i + '" data-k="arrDate"' + phAttr('도착일') + '>' + esc(lastDateValue('arrDate')) + '</span>' +
          '<small class="jump" data-pop="period" title="클릭하면 출발일·박수를 바꿉니다">' + (start + 1) + '일차</small>';
        tdOpen = '<td class="d-day d-day--last">';
      } else {
        if (!s) {
          dateCell = '<b>' + (start + 1) + '일차</b>';
        } else if (span > 1) {
          dateCell = '<b>체류일</b><small>' + esc(mdw(addDays(s, start)) + ' ~ ' + mdw(addDays(s, start + span - 1))) + '</small>';
        } else {
          dateCell = '<b>' + esc(mdw(addDays(s, start))) + '</b><small>' + (start + 1) + '일차</small>';
        }
        tdOpen = '<td class="d-day jump" data-pop="period" title="클릭하면 출발일·박수를 바꿉니다">';
      }

      var golfTxt = String(d.golf || '').trim();
      var h = '<tr>' +
        tdOpen + dateCell + '</td>' +
        '<td class="d-reg"' + WSP + CE + ' data-edit="day" data-i="' + i + '" data-k="region"' + phAttr('지역') + '>' + br(d.region) + '</td>' +
        '<td class="d-time"' + WSP + CE + ' data-edit="day" data-i="' + i + '" data-k="time"' + phAttr('00:00') + '>' + br(d.time) + '</td>' +
        '<td class="d-sch">';
      if (golf && golfTxt) {
        h += '<span class="d-gline"' + WSP + CE + ' data-edit="day" data-i="' + i + '" data-k="golf"' + phAttr('골프장\n티업 00:00') + '>' + br(d.golf) + '</span>';
      }
      h += '<span class="d-stext"' + WSP + CE + ' data-edit="day" data-i="' + i + '" data-k="schedule"' + phAttr('여행일정 — 클릭해 입력') + '>' + schHTML(d.schedule) + '</span>' +
        '</td>' +
        '<td class="d-meal"' + WSP + CE + ' data-edit="day" data-i="' + i + '" data-k="meals"' + phAttr('조:\n중:\n석:') + '>' + br(d.meals) + '</td>' +
        '</tr>';
      return h;
    }).join('');

    return '<table class="tb tb--day"><colgroup>' + cols + '</colgroup>' +
      '<thead>' + head + '</thead><tbody>' + body + '</tbody></table>';
  }

  function infoHTML() {
    var memoBlank = !String(state.memo || '').trim();
    var h = '<table class="tb tb--info tb--after"><colgroup><col style="width:96px"><col></colgroup><tbody>';
    /* 비 고 — 기본 공란. 비어 있으면 인쇄·이미지에서는 통째로 빠지고, 화면에서는 눌러서 적을 수 있다 */
    h += '<tr class="row-memo' + (memoBlank ? ' x-empty' : '') + '"><th>비 고</th>' +
      '<td class="ph-box"' + CE + ' data-edit="field" data-k="memo"' + phAttr('비고 — 비워 두면 인쇄·이미지에서 빠집니다') + '>' + br(state.memo) + '</td></tr>';
    h += '<tr><th>방콕 공항 미팅</th><td class="ph-box"' + CE + ' data-edit="field" data-k="meeting"' + phAttr('입국심사 후 방콕 환영객 장소 B출구 나와 4번 게이트 앞 [실버우즈 - 고객님 성함] 찾아주세요') + '>' + br(state.meeting) + '</td></tr>';
    h += '<tr><th>현지 책임자<br>호텔 주소<br>출발 72시간 전<br>TDAC 필수작성</th>' +
      '<td class="ph-box"' + CE + ' data-edit="field" data-k="local"' + phAttr('현지 책임자 / 호텔 주소 / 출발 72시간 전 TDAC') + '>' + br(state.local) + '</td></tr>';
    return h + '</tbody></table>';
  }

  function footHTML() {
    return '<div class="inv-foot">' +
      '<div class="inv-foot__row"><span><b>법인명</b> : ㈜준투어</span><span><b>사업자등록번호</b> : 264-88-00432</span><span><b>업태</b> : 서비스업 · <b>종목</b> : 여행사</span></div>' +
      '<div class="inv-foot__row"><span><b>주소</b> : 경기도 수원시 영통구 매영로 85, 성일코아 208호(매탄동)</span><span><b>담당자</b> : 신상훈 031-215-1872 / 010-2997-0618 / s695374@naver.com</span></div>' +
      '</div>';
  }

  function sheetHTML() {
    return '<img class="sheet__lh" src="assets/img/letterhead-navy-slim.png?v=20261224a" alt="JOON TOUR">' +
      '<div class="sheet__pad">' + headHTML() + summaryHTML() + moneyHTML() + dayHTML() + infoHTML() + footHTML() + '</div>';
  }

  function renderSheet() {
    var scroll = document.querySelector('.inv-scroll');
    var top = scroll ? scroll.scrollTop : 0;
    $('sheet').innerHTML = sheetHTML();
    if (scroll) scroll.scrollTop = top;
    syncTplUI();
    syncOptUI();
  }

  function syncTplUI() {
    Array.prototype.forEach.call(document.querySelectorAll('.tpl[data-tpl]'), function (b) {
      var on = b.getAttribute('data-tpl') === tplKey;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var u = $('btnUndo');
    if (u) u.hidden = !undoState;
  }
  function syncOptUI() {
    var c = $('optGolf');
    if (c) c.checked = !!state.golfMode;
  }

  /* ---------------------------------------------------------------- 편집 */
  function editTarget(el) {
    var n = 0;
    while (el && el !== document.body && n++ < 14) {
      if (el.getAttribute && el.getAttribute('data-edit')) {
        var type = el.getAttribute('data-edit');
        if (type === 'field') return { type: type, k: el.getAttribute('data-k'), el: el };
        if (type === 'line') return { type: type, i: +el.getAttribute('data-i'), k: el.getAttribute('data-k'), el: el };
        if (type === 'day') return { type: type, i: +el.getAttribute('data-i'), k: el.getAttribute('data-k'), el: el };
        if (type === 'flt') return { type: type, leg: el.getAttribute('data-leg'), k: el.getAttribute('data-k'), el: el };
        if (type === 'bucket') return { type: type, b: el.getAttribute('data-b'), k: el.getAttribute('data-k'), el: el };
      }
      el = el.parentNode;
    }
    return null;
  }

  var ONE_LINE = { title: 1, notice: 1, date: 1, attn: 1, from: 1, team: 1, pax: 1 };
  /* 한 줄로만 쓰는 칸 (마지막 날 출발일·도착일 두 줄도 한 줄씩) */
  function oneLineTarget(t) {
    return (t.type === 'field' && ONE_LINE[t.k]) || t.type === 'flt' || t.type === 'line' ||
      (t.type === 'bucket' && t.k === 'amount') ||
      (t.type === 'day' && (t.k === 'depDate' || t.k === 'arrDate'));
  }

  function readText(t) {
    var raw = '';
    try { raw = t.el.innerText; } catch (e) { raw = ''; }
    if (raw == null) raw = t.el.textContent || '';
    raw = String(raw).replace(/\u00a0/g, ' ').replace(/\r\n?/g, '\n');
    var oneLine = oneLineTarget(t);
    if (oneLine) return raw.replace(/\n+/g, ' ').replace(/^\s+|\s+$/g, '');
    /* 여러 줄 칸 — 줄 끝 공백도 지우지 않고 친 그대로 둔다 (띄어쓰기·들여쓰기 유지) */
    return raw.replace(/^\n+/, '').replace(/\n+$/, '');
  }

  function applyText(t, text) {
    if (t.type === 'field') {
      if (t.k === 'pax') {
        var d = String(text).replace(/\D/g, '');
        state.pax = d ? Math.min(parseInt(d, 10), 99) : '';
      } else {
        state[t.k] = text;
      }
      return;
    }
    if (t.type === 'flt') {
      var L = state.flt[t.leg];
      if (!L) return;
      if (t.k === 'route') {
        var wasRoute = planeRoute(L.route);
        L.route = planeRoute(text);
        /* IN 노선을 완성하면 OUT 을 반대 노선으로 (예: ICN-BKK → BKK-ICN) */
        if (t.leg === 'in' && L.route !== wasRoute) flipOutRoute();
      }
      else if (t.k === 'no') L.no = String(text).toUpperCase().replace(/\s+/g, '');
      else if (t.k === 'dep' || t.k === 'arr') L[t.k] = String(text).replace(/[^\d:]/g, '').slice(0, 5);
      return;
    }
    if (t.type === 'line') {
      var r = state.lines[t.i];
      if (!r) return;
      if (t.k === 'unit') {
        r.unit = isBlank(text) ? null : num(text);
        if (r.unit !== null) r.manual = false;
      } else if (t.k === 'qty') {
        r.qty = text;
      } else if (t.k === 'amount') {
        if (isBlank(text)) { r.manual = false; r.amount = null; }
        else { r.manual = true; r.amount = num(text); }
      } else if (t.k === 'name' || t.k === 'note') {
        r[t.k] = text;
      }
      return;
    }
    if (t.type === 'day') {
      if (!state.days[t.i]) state.days[t.i] = blankDay();
      state.days[t.i][t.k] = text;
      if (t.k === 'depDate') state.days[t.i].depManual = true;
      else if (t.k === 'arrDate') state.days[t.i].arrManual = true;
      return;
    }
    if (t.type === 'bucket') {
      var B = state[t.b];
      if (!B) return;
      if (t.k === 'amount') B.amount = isBlank(text) ? null : num(text);
      else {
        B[t.k] = text;
        /* 입금일 칸을 직접 고치거나 비우면 수동으로 표시 — 자동 계산이 덮지 않는다 */
        if (t.k === 'due') B.dueManual = true;
      }
    }
  }

  /* 자동 계산 칸만 다시 칠한다 (커서가 있는 칸은 건드리지 않음) */
  function paintCalculated() {
    var sheet = $('sheet');
    (state.lines || []).forEach(function (r, i) {
      var u = sheet.querySelector('[data-edit="line"][data-i="' + i + '"][data-k="unit"]');
      if (u && u !== document.activeElement) u.innerHTML = isBlank(r.unit) ? '' : esc(fmt(r.unit));
      var cell = sheet.querySelector('[data-edit="line"][data-i="' + i + '"][data-k="amount"]');
      if (cell && cell !== document.activeElement) cell.innerHTML = amountText(r);
    });
    var t = $('cellTotal'); if (t) t.innerHTML = totalText();
    var b = $('cellBal'); if (b) b.innerHTML = balanceText();
  }

  function repaintCell(t) {
    if (t.type === 'field') {
      if (t.k === 'pax') { t.el.textContent = state.pax ? String(state.pax) : ''; return; }
      if (t.k === 'date') {
        var d = parseDate(state.date);
        if (d) state.date = iso(d);
        t.el.innerHTML = d ? esc(ymd(d)) : esc(state.date || '');
        return;
      }
      t.el.innerHTML = br(state[t.k] || '');
      return;
    }
    if (t.type === 'flt') {
      var L = state.flt[t.leg] || {};
      if (t.k === 'dep' || t.k === 'arr') {
        /* 시간은 칸을 벗어날 때 19:30 로 다듬어 둔다 */
        L[t.k] = fmtTime(L[t.k]);
        t.el.textContent = L[t.k] || '';
        return;
      }
      if (t.k === 'route') L.route = planeRoute(L.route);
      t.el.textContent = L[t.k] || '';
      return;
    }
    if (t.type === 'line') {
      var r = state.lines[t.i];
      if (!r) return;
      if (t.k === 'unit') t.el.innerHTML = isBlank(r.unit) ? '' : esc(fmt(r.unit));
      else if (t.k === 'amount') t.el.innerHTML = amountText(r);
      else t.el.innerHTML = esc(r[t.k] || '');
      return;
    }
    if (t.type === 'day') {
      if (t.k === 'depDate' || t.k === 'arrDate') { t.el.textContent = lastDateValue(t.k); return; }
      var d2 = state.days[t.i] || blankDay();
      t.el.innerHTML = (t.k === 'schedule') ? schHTML(d2[t.k]) : br(d2[t.k] || '');
      return;
    }
    if (t.type === 'bucket') {
      var B = state[t.b] || {};
      if (t.k === 'amount') t.el.innerHTML = isBlank(B.amount) ? '' : esc(fmt(B.amount));
      else t.el.innerHTML = esc(B[t.k] || '');
    }
  }

  function onInput(e) {
    var t = editTarget(e.target);
    if (!t || busy) return;
    applyText(t, readText(t));
    /* 비고란에 곱셈식을 적으면 그 줄 단가를 자동 계산 — 금액(단가×인원/수량)·TOTAL·잔금까지 연동 */
    if (t.type === 'line' && t.k === 'note') {
      var r = state.lines[t.i];
      var autoUnit = r ? parseNoteUnit(r.note) : null;
      if (autoUnit != null) { r.unit = autoUnit; r.manual = false; r.amount = null; }
    }
    /* 항공 시간 칸 — 숫자만 처도 19:30 처럼 콜론이 바로 보이게 */
    if (t.type === 'flt' && (t.k === 'dep' || t.k === 'arr')) {
      paintFltTime(t);
      /* 시간이 다쳐졌으면(19:30) 1일차·마지막 날 시간 칸도 바로 따라오게 */
      var one = String((state.flt[t.leg] || {})[t.k] || '').trim();
      if (!one || /^\d{1,2}:\d{2}$/.test(one)) { if (syncDayTimes()) repaintDayTimes(); }
      if (syncDayDates()) repaintDayDates();
    }
    paintCalculated();
    scheduleSave();
  }

  function onFocusOut(e) {
    var t = editTarget(e.target);
    if (!t) return;
    var el = t.el;
    setTimeout(function () {
      if (!document.body.contains(el)) return;
      repaintCell(t);
      paintCalculated();
      /* 항공 시간을 고쳤으면 1일차·마지막 날 시간 칸을 출발·도착 줄에 다시 붙인다
         (표를 통째로 다시 그리면 Tab 으로 넘어온 다음 칸의 초점이 날아가므로 시간 칸만 다시 칠한다) */
      if (t.type === 'flt') {
        if (syncDayTimes()) repaintDayTimes();
        if (syncDayDates()) repaintDayDates();
      }
      /* 골프장·티업 줄을 다 지우면 그 줄은 표에서 빠진다 */
      if (t.type === 'day' && t.k === 'golf' && !String((state.days[t.i] || {}).golf || '').trim()) renderSheet();
      /* 비고가 비면 인쇄·이미지에서 빠지도록 표시만 바꾼다 */
      if (t.type === 'field' && t.k === 'memo') {
        var tr = el.closest ? el.closest('tr') : null;
        if (tr) tr.classList.toggle('x-empty', !String(state.memo || '').trim());
      }
      save();
    }, 0);
  }

  function onPaste(e) {
    var t = editTarget(e.target);
    if (!t) return;
    var cd = e.clipboardData || window.clipboardData;
    if (!cd) return;
    var text = cd.getData('text/plain');
    if (text == null) return;
    e.preventDefault();
    text = String(text).replace(/\r\n?/g, '\n');
    if (oneLineTarget(t)) {
      text = text.replace(/\n+/g, ' ');
    }
    try { document.execCommand('insertText', false, text); } catch (err) { }
  }

  function onKey(e) {
    var t = editTarget(e.target);
    if (!t) return;
    if (e.key === 'Escape') { e.target.blur(); return; }
    var oneLine = oneLineTarget(t);
    if (e.key === 'Enter' && oneLine) { e.preventDefault(); e.target.blur(); }
  }

  function onSheetClick(e) {
    var chip = e.target.closest ? e.target.closest('[data-flt-next]') : null;
    if (chip) {
      e.preventDefault();
      state.flt.out.next = !state.flt.out.next;
      syncDayDates();
      save();
      renderSheet();
      toast(state.flt.out.next ? 'OUT 도착을 다음 날(+1일)로 표시합니다.' : '+1일 표시를 껐습니다.', 'ok');
      return;
    }
    var el = e.target, n = 0;
    while (el && el !== document.body && n++ < 14) {
      if (el.hasAttribute && el.hasAttribute('data-edit')) return;
      if (el.hasAttribute && el.hasAttribute('data-pop')) {
        e.preventDefault();
        openPeriod(el);
        return;
      }
      el = el.parentNode;
    }
  }

  /* ---------------------------------------------------------------- Tab·키보드로 들어온 칸은 내용을 통째로 선택
     · 19:30 이 있는 칸에 Tab 으로 들어가 1930 을 치면 그대로 덮어써진다 (itinerary.html 과 같은 손맛)
     · 마우스로 누른 칸은 누른 자리에 커서를 그대로 두어 그 자리만 고칠 수 있다 */
  var KB_SELECT = '#sheet [data-edit="flt"]';
  var kbFocusPending = false;

  function bindSelectOnTab() {
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Tab') kbFocusPending = true;
    }, true);
    ['mousedown', 'touchstart', 'pointerdown'].forEach(function (ev) {
      document.addEventListener(ev, function () { kbFocusPending = false; }, true);
    });
    document.addEventListener('focus', function (e) {
      if (!kbFocusPending) return;
      var el = e.target;
      if (!el || !el.matches || !el.matches(KB_SELECT)) return;
      kbFocusPending = false;
      try {
        var s = window.getSelection();
        var r = document.createRange();
        r.selectNodeContents(el);
        s.removeAllRanges();
        s.addRange(r);
      } catch (err) { /* 무시 */ }
    }, true);
  }

  function bindSheet() {
    var sheet = $('sheet');
    sheet.addEventListener('input', onInput);
    sheet.addEventListener('focusout', onFocusOut);
    sheet.addEventListener('paste', onPaste);
    sheet.addEventListener('keydown', onKey);
    sheet.addEventListener('click', onSheetClick);
  }

  function blurActive() {
    var a = document.activeElement;
    if (a && a !== document.body && a.blur) { try { a.blur(); } catch (e) { } }
  }

  /* ---------------------------------------------------------------- 기간 팝오버 */
  var popOpenEl = null;

  function positionPop(el, rect) {
    var w = el.offsetWidth, h = el.offsetHeight;
    var vw = window.innerWidth, vh = window.innerHeight;
    var left = Math.max(8, Math.min(rect.left, vw - w - 8));
    var top = rect.bottom + 8;
    if (top + h > vh - 8) top = rect.top - h - 8;
    var minTop = (h + 70 < vh) ? 62 : 8;
    if (top < minTop) top = minTop;
    el.style.left = Math.round(left) + 'px';
    el.style.top = Math.round(top) + 'px';
  }

  function openPeriod(anchor) {
    var r = (anchor && anchor.getBoundingClientRect) ? anchor.getBoundingClientRect()
      : { left: 120, top: 160, bottom: 190, width: 90, height: 30 };
    fillPeriodForm();
    var el = $('popPeriod');
    el.hidden = false;
    popOpenEl = el;
    positionPop(el, { left: r.left, top: r.top, bottom: r.bottom });
    setTimeout(function () { try { $('fStart').focus(); } catch (e) { } }, 0);
  }

  function closePop() {
    if (popOpenEl) { popOpenEl.hidden = true; popOpenEl = null; }
  }

  function fillPeriodForm() {
    $('fStart').value = state.start || '';
    $('fNights').value = state.nights || '';
    $('fRedeem').checked = !!state.redeye;
    syncPeriodOut();
  }

  function syncPeriodOut() {
    var s = parseDate($('fStart').value);
    var n = parseInt($('fNights').value, 10);
    n = (n > 0) ? Math.min(n, 40) : 0;
    var redeem = $('fRedeem').checked;
    $('oEnd').textContent = s ? ymd(addDays(s, n + (redeem ? 1 : 0))) : '—';
    $('oPeriod').textContent = n ? (n + '박 ' + (n + (redeem ? 1 : 0) + 1) + '일') : '—';
  }

  /* ---------------- 체류일 묶음형(후아힌 등) 일정 행 정리 ----------------
     대표님 확인 2026-12-24 (최규택 14박 16일 vs 김철중 6박 7일):
     중간 줄이 [1,1,3,1,1] 인 상태에서 14박으로 다시 계산하면 예전 비율 배분(1:3:1)이
     [1,3,8,3,1] 처럼 span>1 줄을 3개 만들어 '체류일' 칸이 3줄 생겼다.
     체류일 묶음형은 언제나 「1일차 · 2일차 · 체류일 한 줄 · (마지막 전날) · 마지막 날」 5줄로 맞춘다. */
  function stayMultiCount(days) {
    var mids = days.slice(1, -1);
    return mids.filter(function (d) { return (Math.max(1, parseInt(d.span, 10) || 1)) > 1; }).length;
  }
  function canonicalStayDays(rows, total) {
    var first = rows[0], last = rows[rows.length - 1];
    var mids = rows.slice(1, rows.length - 1);
    first.span = 1; last.span = 1;
    var cap = total - 2;
    if (cap <= 2) {
      var out = mids.slice(0, Math.max(1, cap));
      while (out.length < Math.max(1, cap)) out.push(blankDay());
      out.forEach(function (d) { d.span = 1; });
      return [first].concat(out, [last]);
    }
    if (!mids.length) mids = [blankDay()];
    /* span이 가장 큰 줄(같으면 가운데에 가까운 줄)을 체류일 본문으로 삼고, 나머지 앞·뒤 줄을 2일차·마지막 전날로 쓴다 */
    var bi = 0, best = -1;
    mids.forEach(function (d, i) {
      var sp = Math.max(1, parseInt(d.span, 10) || 1);
      if (sp > best || (sp === best && i > bi)) { best = sp; bi = i; }
    });
    var body = mids[bi];
    var rest = mids.filter(function (_, i) { return i !== bi; });
    var day2 = rest.shift() || blankDay();
    var prev = rest.pop() || clone(body);   /* 4일치(두 줄)에서 다시 늘릴 때는 체류일 줄을 마지막 전날로도 쓴다 */
    day2.span = 1;
    prev.span = 1;
    body.span = Math.max(1, total - 4);
    return [first, day2, body, prev, last];
  }

  /* 일자 묶음(체류일)을 유지한 채 날짜 칸 수를 다시 맞춘다 */
  function reflowDays(total) {
    total = Math.max(1, total | 0);
    var rows = (state.days || []).filter(Boolean);
    if (!rows.length) rows = [blankDay()];
    if (rows.length === 1) { rows[0].span = total; state.days = rows; return; }
    if (total <= 2) {
      var keep = rows.length >= 2 ? [rows[0], rows[rows.length - 1]] : [rows[0]];
      keep.forEach(function (d) { d.span = 1; });
      state.days = keep.slice(0, total);
      return;
    }
    var first = rows[0], last = rows[rows.length - 1];
    var mids = rows.slice(1, rows.length - 1);
    var cap = total - 2;
    var spans = mids.map(function (d) { return Math.max(1, parseInt(d.span, 10) || 1); });
    /* 체류일 묶음형(span>1 줄이 있는 템플릿·또는 체류일 방식으로 한 번 쓰인 인보이스)은
       비율로 나누지 않고 언제나 체류일 한 줄짜리 5줄 구조로 되돌린다 */
    var hasSpan = spans.some(function (v) { return v > 1; }) || !!state.stayDays;
    if (hasSpan) {
      state.stayDays = true;
      state.days = canonicalStayDays(rows, total);
      return;
    }
    while (mids.length > cap) mids.pop();
    if (!mids.length) mids.push(blankDay());
    while (mids.length < cap) mids.push(blankDay());
    mids.forEach(function (d) { d.span = 1; });
    first.span = 1; last.span = 1;
    state.days = [first].concat(mids, [last]);
  }

  function applyPeriod() {
    var s = parseDate($('fStart').value);
    var n = parseInt($('fNights').value, 10);
    if (!s) { toast('출발일을 YYYY-MM-DD 로 적어 주세요.', 'warn'); return; }
    if (!(n > 0)) { toast('박수를 1 이상으로 적어 주세요.', 'warn'); return; }
    state.start = iso(s);
    state.nights = Math.min(n, 40);
    state.redeye = $('fRedeem').checked;
    reflowDays(dayCount());
    /* 출발일이 바뀌면 잔금 입금기한을 D-14로 자동 갱신 — 예약금·직접 고친 칸은 건드리지 않는다 */
    updateBalanceDue(state.start);
    syncDayTimes();
    /* 기간이 바뀌면 마지막 날 출발일·도착일도 새 날짜로 다시 계산한다 (손으로 고친 값은 풀고) */
    var lastD = (state.days || [])[(state.days || []).length - 1];
    if (lastD) { delete lastD.depManual; delete lastD.arrManual; }
    syncDayDates();
    save();
    closePop();
    renderSheet();
    refreshAutoTitle(false);
    toast('기간을 적용했습니다 — ' + periodText() + ' · 잔금 ' + iso(addDays(s, -BALANCE_DAYS)).replace(/-/g, '.') + ' (D-' + BALANCE_DAYS + ')', 'ok');
  }

  function fillDueFromStart() {
    var s = parseDate($('fStart').value) || startDate();
    if (!s) { toast('출발일을 먼저 적어 주세요.', 'warn'); return; }
    autoDues(s);
    save();
    renderSheet();
    fillPeriodForm();
    toast('입금기한을 채웠습니다 — 예약금 오늘+' + DEPOSIT_DAYS + '일 · 잔금 출발 D-' + BALANCE_DAYS, 'ok');
  }

  function bindPop() {
    $('popPeriod').addEventListener('click', function (e) {
      var c = e.target.closest ? e.target.closest('[data-pop-close]') : null;
      if (c) { closePop(); return; }
      e.stopPropagation();
    });
    $('fStart').addEventListener('input', syncPeriodOut);
    $('fNights').addEventListener('input', syncPeriodOut);
    $('fRedeem').addEventListener('change', syncPeriodOut);
    $('btnPeriodApply').addEventListener('click', applyPeriod);
    $('btnDueAuto').addEventListener('click', fillDueFromStart);
    $('btnPeriod').addEventListener('click', function (e) {
      e.stopPropagation();
      var r = this.getBoundingClientRect();
      openPeriod({ getBoundingClientRect: function () { return r; } });
    });
    document.addEventListener('click', function (e) {
      if (!popOpenEl) return;
      if (popOpenEl.contains(e.target)) return;
      if (e.target.closest && e.target.closest('[data-pop="period"]')) return;
      if (e.target.id === 'btnPeriod') return;
      closePop();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePop(); });
    $('fStartCal').addEventListener('click', function () {
      var pick = $('fStartPick');
      if (pick.showPicker) { try { pick.showPicker(); return; } catch (e) { } }
      pick.classList.add('is-live');
      pick.click();
    });
    $('fStartPick').addEventListener('change', function () {
      if (this.value) { $('fStart').value = this.value; syncPeriodOut(); }
      this.classList.remove('is-live');
    });
  }

  /* ---------------------------------------------------------------- 템플릿 · 옵션 */
  function tplName(k) {
    if (k === 'thanarat_inv') return '후아힌 타나랏CC';
    if (k === 'bangkok_inv') return '방콕 골프';
    return '다이너스티 골프리조트';
  }

  function loadTpl(k) {
    var T = TPLS[k];
    if (!T) return;
    var fresh = clone(T);
    if (fresh.date === TODAY) fresh.date = iso(new Date());
    undoState = state ? clone(state) : null;
    tplKey = k;
    state = normalizeTpl(fresh);
    autoDues(state.start);
    syncDayTimes();
    syncDayDates();
    /* 템플릿을 새로 고르면 새 인보이스로 본다 — 저장해 둔 인보이스와의 연결을 끊고 제목도 새로 추천 */
    if (savedCurId) { savedCurId = null; savedCurTitle = ''; }
    savedTitleDirty = false;
    save();
    renderSheet();
    refreshAutoTitle(false);
    toast('「' + tplName(k) + '」 인보이스를 불러왔습니다.', 'ok');
  }

  function undoLoad() {
    if (!undoState) return;
    state = undoState;
    undoState = null;
    tplKey = state.tpl || 'dynasty_inv';
    syncDayDates();
    save();
    renderSheet();
    toast('방금 전 인보이스로 되돌렸습니다.', 'ok');
  }

  function bindTpl() {
    Array.prototype.forEach.call(document.querySelectorAll('.tpl[data-tpl]'), function (b) {
      b.addEventListener('click', function () { loadTpl(b.getAttribute('data-tpl')); });
    });
    $('optGolf').addEventListener('change', function () {
      state.golfMode = this.checked;
      save();
      renderSheet();
    });
    $('btnUndo').addEventListener('click', undoLoad);
    $('btnAddLine').addEventListener('click', function () {
      state.lines.push({ name: '', unit: null, qty: '', amount: null, note: '', manual: false });
      save();
      renderSheet();
      toast('항목 한 줄을 추가했습니다. 항목·단가·수량을 적어 주세요.', 'ok');
    });
    $('btnDelLine').addEventListener('click', function () {
      if (state.lines.length <= 1) { toast('항목은 최소 한 줄은 남아 있어야 합니다.', 'warn'); return; }
      state.lines.pop();
      save();
      renderSheet();
      toast('마지막 항목을 지웠습니다.', 'ok');
    });
  }

  /* ---------------------------------------------------------------- 저장 */
  var LEGACY_TITLE = {
    '태국 다이너스티CC+실버우즈골프리조트': '태국 다이너스티CC+실버우즈골프리조트 인보이스',
    '태국 프란부리(후아힌) 타나랏CC 골프 인보이스': '태국 프란부리(후아힌) 타나랏CC 인보이스',
    '방콕 실속 가성비 골프 확정서 및 인보이스': '방콕 실속 가성비 인보이스'
  };
  function normalizeTpl(o) {
    var base = clone(TPL_DYNASTY);
    if (!o || typeof o !== 'object') return base;
    var out = {};
    Object.keys(base).forEach(function (k) { out[k] = (o[k] === undefined ? base[k] : o[k]); });
    out.tpl = o.tpl || 'dynasty_inv';
    out.flt = out.flt || clone(base.flt);
    out.flt.in = out.flt.in || clone(base.flt.in);
    out.flt.out = out.flt.out || clone(base.flt.out);
    out.deposit = out.deposit || clone(base.deposit);
    out.balance = out.balance || clone(base.balance);
    /* 예전 저장본(수동 표시 없음) 정리 —
       · 잔금 입금일이 옛 자동값(D-9)이면 새 자동값(D-14)으로 옮긴다
       · 그 밖에 직접 쓴 값·빈 칸은 수동(dueManual)으로 표시해 자동이 덮지 않게 한다 */
    var sdNorm = parseDate(out.start);
    if (out.balance.dueManual === undefined) {
      var autoNew = sdNorm ? dueText(addDays(sdNorm, -BALANCE_DAYS)) : '';
      var autoOld = sdNorm ? dueText(addDays(sdNorm, -9)) : '';
      if (out.balance.due && out.balance.due === autoOld && autoOld !== autoNew) {
        out.balance.due = autoNew;
        out.balance.dueManual = false;
      } else if (out.balance.due === autoNew && autoNew) {
        out.balance.dueManual = false;
      } else {
        out.balance.dueManual = true;
      }
    }
    if (out.deposit.dueManual === undefined) out.deposit.dueManual = false;
    out.lines = (Array.isArray(out.lines) && out.lines.length) ? out.lines : clone(base.lines);
    out.lines.forEach(function (r) {
      if (r.manual === undefined) r.manual = false;
      if (r.amount === undefined) r.amount = null;
    });
    out.days = (Array.isArray(out.days) && out.days.length) ? out.days : clone(base.days);
    out.days.forEach(function (d) {
      ['region', 'golf', 'time', 'schedule', 'meals'].forEach(function (k) {
        if (d[k] === undefined || d[k] === null) d[k] = '';
      });
      if (!(parseInt(d.span, 10) > 0)) d.span = 1;
    });
    /* 체류일 묶음형 저장본에 span>1 행이 여러 개(예: [1,3,8,3,1])면 비율 계산으로 부풀려진 것 →
       첫째 날 · 둘째 날 · 체류일 한 줄 · 마지막 전날 · 마지막 날 구조로 되돌린다 */
    if (out.days.length >= 3 && stayMultiCount(out.days) > 1) {
      var tt = 0;
      out.days.forEach(function (d) { tt += Math.max(1, parseInt(d.span, 10) || 1); });
      out.days = canonicalStayDays(out.days, tt);
    }
    /* 체류일 방식 표시 — 3박처럼 짧게 줄여 모든 span이 1이 돼도 다시 늘릴 때 체류일 한 줄로 돌아오게 */
    if (out.stayDays === undefined) out.stayDays = out.days.some(function (d) { return (parseInt(d.span, 10) || 1) > 1; });
    else out.stayDays = !!out.stayDays || out.days.some(function (d) { return (parseInt(d.span, 10) || 1) > 1; });
    out.nights = parseInt(out.nights, 10) || base.nights;
    out.golfMode = !!out.golfMode;
    /* 예전 기본 제목(…골프 인보이스)은 새 기본 제목(…인보이스)으로 — 직접 고친 제목은 그대로 둔다 */
    if (LEGACY_TITLE[out.title]) out.title = LEGACY_TITLE[out.title];
    /* 예전에 콜른 없이 적어 둔 시간(1930)도 19:30 으로 — 항공스케줄과 일정표 시간 칸 둘 다 */
    ['in', 'out'].forEach(function (k) {
      var leg = out.flt[k];
      if (!leg) return;
      leg.dep = fmtTime(leg.dep);
      leg.arr = fmtTime(leg.arr);
    });
    out.days.forEach(function (d) { d.time = normalizeTimeCell(d.time); });
    /* DATE가 '@today'로 남아 있으면 오늘 날짜로 확정 — 저장할 때는 항상 실제 날짜(YYYY-MM-DD)로 저장된다 */
    if (out.date === TODAY) out.date = iso(new Date());
    return out;
  }

  /* 일정표 시간 칸 — 숫자만 적힌 줄(1930 · 930)은 19:30 · 09:30 으로. 「전 일」같은 글자는 그대로 */
  function normalizeTimeCell(v) {
    return String(v == null ? '' : v).split('\n').map(function (line) {
      var t = line.trim();
      return /^\d{3,4}$/.test(t) ? fmtTime(t) : line;
    }).join('\n');
  }

  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 320);
  }

  function save() {
    try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) { }
    var el = $('autosave');
    if (el) {
      el.textContent = '작업 내용은 이 브라우저에 자동 저장됩니다. (' +
        new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) + ' 저장)';
    }
  }

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(LS); } catch (e) { raw = null; }
    if (!raw) return null;
    try { return normalizeTpl(JSON.parse(raw)); } catch (e) { return null; }
  }

  /* ================================================================
     💾 내 저장 인보이스 — 관리자 DB (Supabase public.invoices)
     · admin.html·itinerary.html·settlement.html 과 같은 로그인 세션을 그대로 씀
       (같은 사이트·같은 Supabase 프로젝트라 localStorage 세션이 공유됨)
     · RLS: public.is_admin() 만 select/insert/update/delete
     · DATE 규칙: 새 템플릿은 오늘 날짜, 불러온 인보이스는 저장 당시 DATE 그대로
     ================================================================ */
  var SB_URL = 'https://lexomgfpawzxqoqbzrfp.supabase.co';
  var SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxleG9tZ2ZwYXd6eHFvcWJ6cmZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMzk0NzYsImV4cCI6MjExMTcxNTQ3Nn0.bL-TJprbdzyIMvLMdZytcjaNebX-q2AG_EHWj4T-m6c';

  var sb = null;
  var sbUser = null;
  var sbAdmin = false;
  var savedRows = [];
  var savedCurId = null;
  var savedCurTitle = '';
  var savedTitleDirty = false;
  var savedBusy = false;
  var savedSnap = '';

  function savedMsg(text, ok) {
    var el = $('savedLoginMsg');
    if (!el) return;
    el.hidden = !text;
    el.textContent = text || '';
    el.className = 'tiny saved__msg' + (ok ? ' saved__msg--ok' : '');
  }

  function yymmdd(d) { return String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate()); }

  /* ---------------- 저장 제목 자동 추천 (대표님 확정 규칙 2026-12-15) ----------------
     YYMMDD [여행사명] [대표자명] [N명] [N박M일] [지역/상품]
       예) 261213 하나로투어 김흥중 3명 4박6일 다이너스티
           261008 골프여행닷컴 4명 3박5일 방콕
           270115 ○○○ 4명 10박12일 프란부리
     여행사명·대표자명은 ATTN과 팀 명에서 뽑고, '대표님·담당자님' 같은 호칭은 뗀다.
     지역/상품은 템플릿으로 정한다 — dynasty_inv 다이너스티 / thanarat_inv 프란부리 / bangkok_inv 방콕 */
  var HONOR_RE = /(대표님|담당자님|고객님|실장님|사장님|팀장님|과장님|부장님|대리님|대표|담당자|실장|사장|팀장|과장|부장|대리|님)/g;
  var ROLE_WORD = { '여행사': 1, '투어': 1, '트래블': 1, '관광': 1, '여행': 1, '닷컴': 1 };
  var AGENCY_TAIL = /(여행사|투어|트래블|관광|닷컴|여행)$/;

  /* ○○○ 같은 빈칸 표시인가 */
  function isPH(w) { return /^[○◦⭕0OoXx\-.·*]+$/.test(String(w || '')); }

  function tokensOf(s) {
    return String(s || '').replace(/[()[\]{}]/g, ' ').replace(HONOR_RE, ' ')
      .replace(/[\/·,|+]/g, ' ').replace(/\s+/g, ' ').trim()
      .split(' ').filter(Boolean);
  }

  /* 여행사명 — ATTN 먼저, 없으면 팀 명. '여행사'·'투어'만 있는 껍데기 단어는 건너뛴다 */
  function agencyOf() {
    var srcs = [tokensOf(state.attn), tokensOf(state.team)];
    for (var s = 0; s < srcs.length; s++) {
      var toks = srcs[s];
      for (var i = 0; i < toks.length; i++) {
        var w = toks[i];
        if (isPH(w) || w.length < 4 || ROLE_WORD[w]) continue;
        if (AGENCY_TAIL.test(w)) return { name: w, toks: toks, idx: i };
      }
    }
    return null;
  }

  /* 대표자명 — 여행사명 바로 뒤 토큰을 우선. 없으면 ○○○를 그대로 둔다 */
  function nameOf(ag) {
    function pick(toks, from) {
      for (var i = from; i < toks.length; i++) {
        var w = toks[i];
        if (isPH(w) || ROLE_WORD[w] || w.length < 2 || AGENCY_TAIL.test(w)) continue;
        return w;
      }
      return '';
    }
    if (ag) {
      /* 여행사명이 있으면 대표자명 칸은 없으면 그냥 비운다 — 261008 골프여행닷컴 4명 3박5일 방콕 */
      return pick(ag.toks, ag.idx + 1) || pick(ag.toks, 0);
    }
    var a = tokensOf(state.attn), b = tokensOf(state.team);
    var n2 = pick(a, 0) || pick(b, 0);
    if (n2) return n2;
    var all = a.concat(b);
    for (var i = 0; i < all.length; i++) if (isPH(all[i])) return '○○○';
    return '';
  }

  /* DB 목록·검색용 거래처 이름 — '하나로투어 김흥중' */
  function attrOf() {
    var ag = agencyOf();
    var parts = [];
    if (ag) parts.push(ag.name);
    var nm = nameOf(ag);
    if (nm) parts.push(nm);
    return parts.join(' ').slice(0, 80);
  }

  var REGION_BY_TPL = { dynasty_inv: '다이너스티', thanarat_inv: '프란부리', bangkok_inv: '방콕' };
  function regionOf() {
    return REGION_BY_TPL[tplKey] || REGION_BY_TPL[state.tpl] || tplName(tplKey).replace(/\s*골프$/, '');
  }

  function suggestTitle() {
    var d = parseDate(state.start) || parseDate(state.date) || new Date();
    var parts = [yymmdd(d)];
    var ag = agencyOf();
    if (ag) parts.push(ag.name);
    var nm = nameOf(ag);
    if (nm) parts.push(nm);
    var pax = String(state.pax == null ? '' : state.pax).replace(/\D/g, '');
    if (pax && pax !== '0') parts.push(pax + '명');
    if (state.nights) parts.push(state.nights + '박' + dayCount() + '일');
    var reg = regionOf();
    if (reg) parts.push(reg);
    return parts.join(' ').slice(0, 160);
  }

  function refreshAutoTitle(force) {
    var el = $('savedTitle');
    if (!el) return;
    if (savedTitleDirty && !force) return;
    savedTitleDirty = false;
    el.value = suggestTitle();
  }

  function dateWords(d) {
    if (!d) return '';
    var a = iso(d), b = ymd(d), c = yymmdd(d);
    return [c, a, b, c.slice(0, 2) + '.' + c.slice(2, 4) + '.' + c.slice(4, 6)].join(' ');
  }

  function buildSearchText(title) {
    var hay = [title, attrOf(), state.title, state.attn, state.team, state.notice, tplName(tplKey)];
    hay.push(dateWords(parseDate(state.start)));
    hay.push(dateWords(parseDate(state.date)));
    hay.push(state.meeting, state.local);
    (state.lines || []).forEach(function (r) { hay.push(r.name, r.qty, r.note); });
    (state.days || []).forEach(function (d) { hay.push(d.region, d.golf, d.schedule, d.meals); });
    return hay.join(' ').replace(/\s+/g, ' ').trim().slice(0, 7800);
  }

  function startIso() {
    var d = parseDate(state.start);
    return d ? iso(d) : null;
  }

  function payloadFor(title) {
    return {
      title: title,
      template_id: tplKey || state.tpl || '',
      customer_name: attrOf(),
      start_date: startIso(),
      search_text: buildSearchText(title),
      data: state
    };
  }

  function savedSnapNow() { savedSnap = JSON.stringify(state); }
  function savedDirty() { try { return !!savedSnap && JSON.stringify(state) !== savedSnap; } catch (e) { return false; } }

  function savedShowGate(msg) {
    $('savedGate').hidden = false;
    $('savedBody').hidden = true;
    $('savedLogout').hidden = true;
    $('savedWho').textContent = '관리자 전용';
    savedMsg(msg || '');
  }

  function savedSyncUI() {
    var editing = !!savedCurId;
    $('btnSaveDb').textContent = editing ? '수정 저장 (덮어쓰기)' : '새로 저장';
    $('btnSaveAs').hidden = !editing;
    $('savedCur').hidden = !editing;
    if (editing) $('savedCurTitle').textContent = savedCurTitle;
  }

  function fmtShortDate(v) {
    if (!v) return '';
    var p = String(v).split('-');
    return p.length === 3 ? p[0].slice(2) + '.' + p[1] + '.' + p[2] : v;
  }
  function fmtStamp(v) {
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d.getTime())) return '';
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function savedDateWords(v) {
    if (!v) return '';
    var p = String(v).split('-');
    if (p.length !== 3) return v;
    var y = p[0], m = p[1], d = p[2];
    return [y.slice(2) + m + d, y + '-' + m + '-' + d, y + '.' + m + '.' + d, y.slice(2) + '.' + m + '.' + d].join(' ');
  }

  /* 거래처·팀명·상품명 검색 — 띄어쓰기한 말은 모두 들어 있어야 함 (날짜 6자리도 알아서) */
  function savedMatch(row, q) {
    if (!q) return true;
    var hay = [row.title, row.customer_name, row.search_text, savedDateWords(row.start_date)].join(' ').toLowerCase();
    var hayNS = hay.replace(/\s+/g, '');
    return q.toLowerCase().split(/\s+/).filter(Boolean).every(function (t) {
      var cands = [t];
      if (/^\d{6}$/.test(t)) {
        cands.push(t.slice(0, 2) + '.' + t.slice(2, 4) + '.' + t.slice(4, 6),
          '20' + t.slice(0, 2) + '-' + t.slice(2, 4) + '-' + t.slice(4, 6),
          '20' + t.slice(0, 2) + '.' + t.slice(2, 4) + '.' + t.slice(4, 6));
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(t)) cands.push(t.slice(2).replace(/-/g, ''));
      if (/^\d{2}\.\d{2}\.\d{2}$/.test(t)) { var s = t.replace(/\./g, ''); cands.push(s, '20' + s); }
      return cands.some(function (c) {
        c = String(c).toLowerCase();
        return hay.indexOf(c) >= 0 || hayNS.indexOf(c.replace(/\s+/g, '')) >= 0;
      });
    });
  }

  function savedRenderList() {
    var box = $('savedList');
    if (!box) return;
    var q = ($('savedSearch').value || '').trim();
    var rows = savedRows.filter(function (r) { return savedMatch(r, q); });
    if (!rows.length) {
      box.innerHTML = '<div class="saved__empty">' + (savedRows.length
        ? '검색 결과가 없습니다.<br>다른 말(거래처·팀명·상품명)로 찾아보세요.'
        : '아직 저장한 인보이스가 없습니다.<br>위 제목을 확인하고 「새로 저장」을 눌러 주세요.') + '</div>';
    } else {
      box.innerHTML = rows.map(function (r) {
        var meta = [];
        var tn = tplName(r.template_id);
        if (tn) meta.push(tn);
        if (r.start_date) meta.push('출발 ' + fmtShortDate(r.start_date));
        if (r.updated_at) meta.push('수정 ' + fmtStamp(r.updated_at));
        return '<div class="srow' + (r.id === savedCurId ? ' is-cur' : '') + '">' +
          '<div class="srow__main" data-load="' + esc(r.id) + '" role="button" tabindex="0">' +
          '<b class="srow__title">' + esc(r.title) + '</b>' +
          '<span class="srow__meta">' + esc(meta.join(' · ')) + '</span>' +
          '</div>' +
          '<div class="srow__acts">' +
          '<button class="srow__b srow__b--load" type="button" data-load="' + esc(r.id) + '">불러오기</button>' +
          '<button class="srow__b srow__b--del" type="button" data-del="' + esc(r.id) + '">삭제</button>' +
          '</div></div>';
      }).join('');
    }
    var info = '저장 ' + savedRows.length + '건';
    if (q) info += ' · 검색 ' + rows.length + '건';
    $('savedInfo').textContent = info;
  }

  async function savedReload() {
    if (!sb || !sbAdmin) return;
    $('savedInfo').textContent = '불러오는 중…';
    var res = await sb.from('invoices')
      .select('id,title,template_id,customer_name,start_date,search_text,updated_at')
      .order('updated_at', { ascending: false })
      .limit(500);
    if (res.error) {
      savedRows = [];
      savedRenderList();
      $('savedInfo').textContent = '저장된 인보이스를 불러오지 못했습니다. ' + (res.error.message || '');
      return;
    }
    savedRows = res.data || [];
    savedRenderList();
  }

  async function savedEnter(user) {
    sbUser = user || null;
    var admin = false;
    try {
      var r = await sb.rpc('is_admin');
      if (!r.error) admin = r.data === true;
    } catch (e) { /* 네트워크 오류 */ }
    sbAdmin = admin;
    if (!admin) {
      savedShowGate(sbUser && sbUser.email ? sbUser.email + ' 계정은 관리자로 등록되어 있지 않습니다.' : '관리자 계정으로 로그인해 주세요.');
      $('savedWho').textContent = '권한 없음';
      return;
    }
    $('savedGate').hidden = true;
    $('savedBody').hidden = false;
    $('savedLogout').hidden = false;
    $('savedWho').textContent = sbUser && sbUser.email ? sbUser.email.split('@')[0] : '관리자';
    savedSyncUI();
    savedSnapNow();
    if (!$('savedTitle').value) refreshAutoTitle(true);
    await savedReload();
  }

  async function savedLogin(e) {
    if (e) e.preventDefault();
    if (!sb) { savedMsg('데이터 연결 모듈을 불러오지 못했습니다. 새로고침해 주세요.'); return; }
    var email = ($('savedEmail').value || '').trim();
    var pw = $('savedPw').value;
    if (!email || !pw) { savedMsg('이메일과 비밀번호를 넣어 주세요.'); return; }
    var btn = $('savedLoginBtn');
    btn.disabled = true;
    btn.textContent = '로그인 중…';
    savedMsg('');
    var res = await sb.auth.signInWithPassword({ email: email, password: pw });
    btn.disabled = false;
    btn.textContent = '로그인';
    if (res.error) {
      var m = String((res.error && res.error.message) || '');
      savedMsg(/invalid login/i.test(m) ? '이메일 또는 비밀번호가 맞지 않습니다.' : (m || '로그인하지 못했습니다.'));
      return;
    }
    $('savedPw').value = '';
    await savedEnter(res.data && res.data.session ? res.data.session.user : null);
  }

  async function savedLogout() {
    try { if (sb) await sb.auth.signOut(); } catch (e) { }
    sbUser = null;
    sbAdmin = false;
    savedRows = [];
    savedCurId = null;
    savedCurTitle = '';
    savedShowGate('로그아웃했습니다.');
    $('savedList').innerHTML = '';
    $('savedInfo').textContent = '';
    $('savedTitle').value = '';
    savedTitleDirty = false;
    savedSyncUI();
  }

  async function savedSave(mode) {
    if (!sbAdmin) { savedShowGate('관리자로 로그인해 주세요.'); return; }
    if (savedBusy) return;
    var title = ($('savedTitle').value || '').trim();
    if (!title) {
      title = suggestTitle();
      $('savedTitle').value = title;
      savedTitleDirty = false;
    }
    if (!title) { toast('저장 제목을 넣어 주세요.', 'warn'); return; }
    if (title.length > 160) title = title.slice(0, 160);

    var dup = null;
    if (mode === 'insert') {
      dup = savedRows.filter(function (r) { return String(r.title || '').toLowerCase() === title.toLowerCase(); })[0] || null;
      if (dup && !confirm('「' + title + '」 으로 저장된 인보이스가 이미 있습니다.\n지금 내용으로 덮어쓸까요?')) return;
    }

    savedBusy = true;
    var btn = $('btnSaveDb');
    var label = btn.textContent;
    btn.disabled = true;
    $('btnSaveAs').disabled = true;
    btn.textContent = '저장 중…';

    var payload = payloadFor(title);
    var res;
    if (mode === 'update' && savedCurId) {
      res = await sb.from('invoices').update(payload).eq('id', savedCurId).select('id,title').single();
    } else if (dup) {
      res = await sb.from('invoices').update(payload).eq('id', dup.id).select('id,title').single();
    } else {
      res = await sb.from('invoices').insert(payload).select('id,title').single();
    }

    savedBusy = false;
    btn.disabled = false;
    $('btnSaveAs').disabled = false;
    btn.textContent = label;

    if (res.error || !res.data) {
      toast('저장하지 못했습니다. ' + ((res.error && res.error.message) || ''), 'warn');
      return;
    }
    savedCurId = res.data.id;
    savedCurTitle = res.data.title;
    $('savedTitle').value = savedCurTitle;
    savedTitleDirty = true;
    savedSyncUI();
    savedSnapNow();
    await savedReload();
    toast('저장했습니다 — 「' + savedCurTitle + '」', 'ok');
  }

  async function savedSaveAs() {
    if (!sbAdmin) { savedShowGate('관리자로 로그인해 주세요.'); return; }
    if (savedBusy) return;
    var cur = ($('savedTitle').value || '').trim() || savedCurTitle || suggestTitle();
    var t = prompt('다른 이름으로 저장할 제목을 적어 주세요.', cur + ' (사본)');
    if (t === null) return;
    t = String(t).trim().slice(0, 160);
    if (!t) { toast('제목을 넣어 주세요.', 'warn'); return; }
    $('savedTitle').value = t;
    savedTitleDirty = true;
    var prevId = savedCurId;
    savedCurId = null;          /* 새 행으로 INSERT */
    await savedSave('insert');
    if (savedCurId === null) savedCurId = prevId;   /* 사용자가 취소하면 원래 인보이스로 되돌린다 */
    savedSyncUI();
  }

  async function savedLoad(id) {
    if (!sbAdmin || savedBusy) return;
    if (savedDirty() && !confirm('아직 저장하지 않은 수정 내용이 있습니다.\n불러오면 지금 화면이 바뀝니다. 계속할까요?')) return;
    savedBusy = true;
    var res = await sb.from('invoices').select('id,title,data').eq('id', id).single();
    savedBusy = false;
    if (res.error || !res.data) {
      toast('불러오지 못했습니다. ' + ((res.error && res.error.message) || ''), 'warn');
      return;
    }
    var s = normalizeTpl(res.data.data);
    if (!s) { toast('저장된 내용을 읽지 못했습니다.', 'warn'); return; }
    undoState = state ? clone(state) : null;
    state = s;
    tplKey = TPLS[state.tpl] ? state.tpl : 'dynasty_inv';
    state.tpl = tplKey;
    savedCurId = res.data.id;
    savedCurTitle = res.data.title;
    $('savedTitle').value = savedCurTitle;
    savedTitleDirty = true;
    closePop();
    syncDayTimes();
    syncDayDates();
    renderSheet();
    save();
    savedSnapNow();
    savedSyncUI();
    savedRenderList();
    toast('「' + savedCurTitle + '」 을 불러왔습니다. DATE ' + (state.date || '') + ' 그대로.', 'ok');
  }

  async function savedDelete(id) {
    if (!sbAdmin || savedBusy) return;
    var row = savedRows.filter(function (r) { return r.id === id; })[0];
    if (!confirm('「' + (row ? row.title : '이 인보이스') + '」 을(를) 삭제할까요?\n삭제하면 되돌릴 수 없습니다.')) return;
    savedBusy = true;
    var res = await sb.from('invoices').delete().eq('id', id);
    savedBusy = false;
    if (res.error) { toast('삭제하지 못했습니다. ' + res.error.message, 'warn'); return; }
    if (savedCurId === id) {
      /* 열어 둔 인보이스를 지웠으면 제목도 지금 내용 기준 자동 추천으로 되돌린다 */
      savedCurId = null;
      savedCurTitle = '';
      refreshAutoTitle(true);
      savedSyncUI();
    }
    await savedReload();
    toast('삭제했습니다.', 'ok');
  }

  function initSaved() {
    if (!window.supabase || !window.supabase.createClient) {
      savedShowGate('데이터 연결 모듈을 불러오지 못했습니다. 새로고침해 주세요.');
      return;
    }
    sb = window.supabase.createClient(SB_URL, SB_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });

    $('savedLoginForm').addEventListener('submit', savedLogin);
    $('savedLogout').addEventListener('click', savedLogout);
    $('savedTitle').addEventListener('input', function () { savedTitleDirty = true; });
    $('savedTitleAuto').addEventListener('click', function () { refreshAutoTitle(true); });
    $('btnSaveDb').addEventListener('click', function () { savedSave(savedCurId ? 'update' : 'insert'); });
    $('btnSaveAs').addEventListener('click', savedSaveAs);
    $('savedDetach').addEventListener('click', function () {
      savedCurId = null;
      savedCurTitle = '';
      savedTitleDirty = false;
      refreshAutoTitle(true);
      savedSyncUI();
      savedRenderList();
      toast('이제 「새로 저장」을 누르면 별도 인보이스로 저장됩니다.', 'ok');
    });
    $('savedSearch').addEventListener('input', savedRenderList);
    $('savedList').addEventListener('click', function (e) {
      var del = e.target.closest('[data-del]');
      if (del) { savedDelete(del.getAttribute('data-del')); return; }
      var ld = e.target.closest('[data-load]');
      if (ld) savedLoad(ld.getAttribute('data-load'));
    });
    $('savedList').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var ld = e.target.closest('[data-load]');
      if (ld) { e.preventDefault(); savedLoad(ld.getAttribute('data-load')); }
    });

    savedShowGate('');
    savedSyncUI();

    sb.auth.onAuthStateChange(function (ev) {
      if (ev === 'SIGNED_OUT') {
        sbAdmin = false;
        sbUser = null;
        savedShowGate('');
        savedRows = [];
        $('savedList').innerHTML = '';
        $('savedInfo').textContent = '';
      }
    });

    sb.auth.getSession().then(function (r) {
      var sess = r && r.data && r.data.session;
      if (sess && sess.user) return savedEnter(sess.user);
      savedShowGate('');
    }, function () { savedShowGate('로그인 상태를 확인하지 못했습니다. 새로고침해 주세요.'); });
  }

  /* ---------------------------------------------------------------- 캡처 */
  function ensureLib() {
    if (window.html2canvas) return Promise.resolve(window.html2canvas);
    if (ensureLib.p) return ensureLib.p;
    ensureLib.p = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = 'https://unpkg.com/html2canvas@1.4.1/dist/html2canvas.min.js';
      s.onload = function () { window.html2canvas ? res(window.html2canvas) : rej(new Error('lib')); };
      s.onerror = function () { rej(new Error('lib')); };
      document.head.appendChild(s);
    });
    return ensureLib.p;
  }

  function waitImages() {
    var imgs = Array.prototype.slice.call(document.querySelectorAll('#sheet img'));
    return Promise.all(imgs.map(function (im) {
      if (im.complete && im.naturalWidth) return Promise.resolve();
      return new Promise(function (r) { im.onload = r; im.onerror = r; });
    }));
  }
  function nextFrame() {
    return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); });
  }

  /* 이미지 캡처(html2canvas)는 칸 안의 여러 칸 공백·들여쓰기를 접어 버린다.
     캡처하는 동안에만 두 칸 이상의 공백을 같은 너비의 en space(U+2002, 노토 산스 6px = 공백 2칸)로 바꿔
     미리보기와 똑같은 띄어쓰기로 이미지를 만든다 (캡처가 끝나면 renderSheet()로 되돌림). */
  function hardenSpaces(sheet) {
    var cells = sheet.querySelectorAll('.d-reg,.d-time,.d-gline,.d-stext,.d-meal');
    Array.prototype.forEach.call(cells, function (cell) {
      var w = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT, null), nodes = [], n;
      while ((n = w.nextNode())) nodes.push(n);
      nodes.forEach(function (t) {
        var s = t.nodeValue;
        if (!s || s.indexOf('  ') < 0) return;
        var out = s.replace(/ {2,}/g, function (run) {
          /* 일반 공백 1칸 + en space(6px = 두 칸) — html2canvas 가 이 조합만 그대로 그린다 */
          var k = Math.max(1, Math.floor(run.length / 2)), e = ' ';
          for (var i = 0; i < k; i++) e += '\u2002';
          return e;
        });
        if (out !== s) t.nodeValue = out;
      });
    });
  }

  function makeCanvas() {
    return ensureLib().then(function () {
      blurActive();
      closePop();
      var fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready.catch(function () { }) : Promise.resolve();
      return Promise.all([fontsReady, waitImages(), nextFrame()]);
    }).then(function () {
      var el = $('sheet');
      document.documentElement.classList.add('capturing');
      hardenSpaces(el);
      return nextFrame().then(function () {
        return window.html2canvas(el, {
          scale: 2,
          backgroundColor: '#ffffff',
          useCORS: true,
          logging: false,
          width: el.offsetWidth,
          height: el.offsetHeight,
          windowWidth: Math.max(document.documentElement.clientWidth, 900)
        });
      }).then(function (canvas) {
        document.documentElement.classList.remove('capturing');
        renderSheet();
        return canvas;
      }, function (err) {
        document.documentElement.classList.remove('capturing');
        renderSheet();
        throw err;
      });
    });
  }

  function fileBase() {
    var d = (state.date || state.start || '').replace(/[^\d]/g, '');
    var who = String(state.team || '').replace(/[\\/:*?"<>|\s]/g, '');
    return '준투어 인보이스 ' + d + (who ? ' ' + who : '');
  }

  function downloadCanvas(canvas, type) {
    var url = (type === 'image/jpeg') ? canvas.toDataURL('image/jpeg', 0.95) : canvas.toDataURL('image/png');
    var a = document.createElement('a');
    a.href = url;
    a.download = fileBase() + (type === 'image/jpeg' ? '.jpg' : '.png');
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function withBusy(fn) {
    return function () {
      if (busy) return;
      busy = true;
      var buttons = document.querySelectorAll('.act .btn');
      Array.prototype.forEach.call(buttons, function (b) { b.disabled = true; });
      var done = function () {
        busy = false;
        Array.prototype.forEach.call(buttons, function (b) { b.disabled = false; });
      };
      Promise.resolve().then(fn).then(done, function () {
        done();
        toast('이미지를 만드는 데 실패했습니다. 잠시 뒤 다시 눌러 주세요.', 'warn');
      });
    };
  }

  function copyImage() {
    return makeCanvas().then(function (canvas) {
      return new Promise(function (res, rej) {
        canvas.toBlob(function (blob) {
          if (!blob) return rej(new Error('blob'));
          if (!navigator.clipboard || !window.ClipboardItem) {
            downloadBlob(blob, fileBase() + '.png');
            return res('fallback');
          }
          var item;
          try { item = new ClipboardItem({ 'image/png': blob }); } catch (e) { item = null; }
          if (!item) {
            downloadBlob(blob, fileBase() + '.png');
            return res('fallback');
          }
          navigator.clipboard.write([item]).then(function () { res('ok'); }, function () {
            downloadBlob(blob, fileBase() + '.png');
            res('fallback');
          });
        }, 'image/png');
      });
    }).then(function (result) {
      if (result === 'ok') toast('인보이스 이미지가 복사됐습니다. 카카오톡 대화창에서 Ctrl+V 하세요.', 'ok');
      else toast('이 브라우저는 이미지 복사를 막습니다. PNG로 내려받았으니 카톡에 사진첨부(또는 끌어다 놓기) 해 주세요.', 'warn');
    });
  }

  function saveJpg() {
    return makeCanvas().then(function (c) { downloadCanvas(c, 'image/jpeg'); toast('JPG로 저장했습니다.', 'ok'); });
  }
  function savePng() {
    return makeCanvas().then(function (c) { downloadCanvas(c, 'image/png'); toast('PNG로 저장했습니다.', 'ok'); });
  }

  /* ---------------------------------------------------------------- 텍스트 복사 */
  function buildText() {
    var L = [];
    var d = parseDate(state.date);
    if ((state.title || '').trim()) L.push('▶ ' + state.title.trim());
    if ((state.notice || '').trim()) L.push(state.notice.trim());
    L.push('');
    if (d) L.push('DATE : ' + ymd(d));
    if ((state.attn || '').trim()) L.push('ATTN : ' + state.attn.trim());
    if ((state.from || '').trim()) L.push('FROM : ' + state.from.trim());
    L.push('');
    if ((state.team || '').trim()) L.push('팀 명 : ' + state.team.trim() + (state.pax ? ' / ' + state.pax + '명' : ''));
    L.push('일 정 : ' + rangeText() + ' / ' + periodText());
    var i = state.flt.in, o = state.flt.out;
    var a = ['IN', planeRoute(i.route), i.no, (fmtTime(i.dep) || '') + (i.arr ? ' → ' + fmtTime(i.arr) : '')].filter(Boolean).join(' ');
    var b = ['OUT', planeRoute(o.route), o.no, (fmtTime(o.dep) || '') + (o.arr ? ' → ' + fmtTime(o.arr) : '')].filter(Boolean).join(' ') + (o.next ? ' (+1일)' : '');
    L.push('항공 : ' + a + ' / ' + b);
    if ((state.includes || '').trim()) { L.push(''); L.push('[포함사항]'); L.push(state.includes.trim()); }
    if ((state.excludes || '').trim()) { L.push(''); L.push('[불포함 · 현지지불]'); L.push(state.excludes.trim()); }

    L.push('');
    L.push('[입금가 정산]');
    state.lines.forEach(function (r) {
      var amt = lineAmount(r);
      var row = (r.name || '항목') + '  ' + (isBlank(r.unit) ? '-' : fmt(r.unit)) + ' × ' + (r.qty || '-') + ' = ' + (amt == null ? '-' : fmt(amt));
      if ((r.note || '').trim()) row += '   (' + r.note.trim() + ')';
      L.push(row);
    });
    L.push('TOTAL : ' + (totalAmount() ? won(totalAmount()) : '-'));
    var dep = state.deposit, bal = state.balance;
    L.push('예약금 : ' + (isBlank(dep.amount) ? '-' : fmt(dep.amount)) + (dep.due ? ' / ' + dep.due : '') + (dep.note ? ' / ' + dep.note : ''));
    L.push('잔금 : ' + (balanceAmount() == null ? '-' : fmt(balanceAmount())) + (bal.due ? ' / ' + bal.due : '') + (bal.account ? ' / ' + bal.account : ''));

    L.push('');
    L.push('[확정 일정표]');
    var s = startDate();
    var offset = 0;
    state.days.forEach(function (dd, di) {
      var span = Math.max(1, parseInt(dd.span, 10) || 1);
      var head;
      if (!s) head = (offset + 1) + '일차';
      else if (span > 1) head = '체류일 ' + mdw(addDays(s, offset)) + ' ~ ' + mdw(addDays(s, offset + span - 1));
      else head = mdw(addDays(s, offset));
      offset += span;
      /* 마지막 날은 출발일과 도착일이 다르면 「출발일 → 도착일」로 적는다 */
      if (s && di === state.days.length - 1 && span === 1) {
        var dv = lastDateValue('depDate'), av = lastDateValue('arrDate');
        if (dv && av && dv !== av) head = dv + ' → ' + av;
        else if (av) head = av;
      }
      if ((dd.region || '').trim()) head += ' · ' + dd.region.split('\n').join(' / ');
      if ((dd.time || '').trim()) head += ' · ' + dd.time.split('\n').filter(Boolean).join(' / ');
      if (state.golfMode && (dd.golf || '').trim()) head += ' · ' + dd.golf.split('\n').join(' / ');
      L.push(head);
      String(dd.schedule || '').split('\n').forEach(function (ln) { if (ln.trim()) L.push('  ' + ln.trim()); });
      if ((dd.meals || '').trim()) L.push('  식사 · ' + dd.meals.split('\n').map(function (x) { return x.trim(); }).filter(Boolean).join(' / '));
    });

    if ((state.memo || '').trim()) { L.push(''); L.push('[비 고]'); L.push(state.memo.trim()); }
    if ((state.meeting || '').trim()) { L.push(''); L.push('[방콕 공항 미팅]'); L.push(state.meeting.trim()); }
    if ((state.local || '').trim()) { L.push(''); L.push('[현지 책임자 / 호텔 주소 / 출발 72시간 전 TDAC 필수작성]'); L.push(state.local.trim()); }

    L.push('');
    L.push('법인명 : ㈜준투어 | 사업자등록번호 : 264-88-00432');
    L.push('주소 : 경기도 수원시 영통구 매영로 85, 성일코아 208호(매탄동) | 업태 : 서비스업 · 종목 : 여행사');
    L.push('담당자 : 신상훈 031-215-1872 / 010-2997-0618 / s695374@naver.com');
    return L.join('\n').replace(/\n{3,}/g, '\n\n');
  }

  function copyText() {
    var text = buildText();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast('인보이스 텍스트를 복사했습니다. 카톡·메일·문자에 붙여넣기 하세요.', 'ok');
      }, fallback);
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      toast(ok ? '인보이스 텍스트를 복사했습니다.' : '복사가 막혔습니다. 브라우저 주소창이 https인지 확인해 주세요.', ok ? 'ok' : 'warn');
    }
  }

  /* ---------------------------------------------------------------- 토스트 */
  var toastTimer = null;
  function toast(msg, kind) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast on' + (kind ? ' toast--' + kind : '');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast' + (kind ? ' toast--' + kind : ''); }, 5200);
  }

  /* ---------------------------------------------------------------- 시작 */
  function bindActions() {
    $('btnCopyImage').addEventListener('click', withBusy(copyImage));
    $('btnJpg').addEventListener('click', withBusy(saveJpg));
    $('btnPng').addEventListener('click', withBusy(savePng));
    $('btnCopyText').addEventListener('click', copyText);
    $('btnPrint').addEventListener('click', function () {
      blurActive();
      closePop();
      setTimeout(function () { window.print(); }, 60);
    });
  }

  function init() {
    var saved = load();
    state = saved || normalizeTpl(clone(TPL_DYNASTY));
    tplKey = state.tpl || 'dynasty_inv';
    if (!TPLS[tplKey]) tplKey = 'dynasty_inv';
    /* 처음 여는 인보이스는 입금기한도 오늘·출발일 기준으로 바로 채워 둔다 */
    if (!saved) autoDues(state.start);
    syncDayTimes();
    syncDayDates();
    bindActions();
    bindTpl();
    bindSheet();
    bindSelectOnTab();
    bindPop();
    renderSheet();
    initSaved();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  /* 검증용 — 콘솔에서 joontourInvoice.state / .calc() / .loadTpl('bangkok_inv') */
  window.joontourInvoice = {
    get state() { return state; },
    calc: function () {
      return {
        lines: state.lines.map(lineAmount),
        total: totalAmount(),
        deposit: depositAmount(),
        balance: balanceAmount(),
        days: daySum()
      };
    },
    loadTpl: loadTpl,
    /* 저장 보관함 검증용 */
    saved: function () {
      return {
        admin: sbAdmin, user: sbUser && sbUser.email, current: savedCurId, currentTitle: savedCurTitle,
        rows: savedRows.map(function (r) { return { id: r.id, title: r.title, template_id: r.template_id, start_date: r.start_date }; })
      };
    },
    suggestTitle: suggestTitle
  };
})();
