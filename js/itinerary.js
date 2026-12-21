/* ===================================================================
   준투어 일정표 제작기 — itinerary.js
   · 템플릿(다이너스티 / 시라차) 불러오기
   · 출발일·박수 → 기간 / 일자별 날짜·요일 자동 계산
   · 1930 → 19:30 시간 자동 포맷
   · html2canvas → 클립보드 이미지 복사 / JPG·PNG 저장 / 텍스트 복사
   =================================================================== */
(function () {
  'use strict';

  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  var LS_KEY = 'joontour.itinerary.v1';
  /* 자동 임시 저장 — 저장 버튼을 누르기 전 작업 내용을 브라우저에 통째로 남기는 열쇠 */
  var AS_KEY = 'joontour_itinerary_autosave_v1';
  var CUSTOM = '기타(직접입력)';
  var AIRLINES = [
    '제주항공', '진에어', '티웨이항공', '에어서울', '에어부산', '이스타항공',
    '대한항공', '아시아나항공', '타이항공', '타이에어아시아', '에어프레미아', '하문항공', CUSTOM
  ];

  /* ----------------------------------------------------------------
     템플릿
     ---------------------------------------------------------------- */
  /* 예약안내 기본값 — 대표님 확정 문구·순서 (2026-12-14) */
  var BOOKING_DEFAULT = [
    '여권사본을 보내주세요. (혹은 여권상 영문·한글 성함, 생년월일 카톡으로 주시면 됩니다)',
    '예약금 + 항공요금 1인 ○○만원 입금 부탁드립니다.',
    '잔금은 여행 출발 15일 전까지 입금 부탁드립니다.',
    '국민은행 279802-04-072058 신상훈',
    '농협 031-215-18722-08 ㈜준투어'
  ].join('\n');

  /* 시라차 — 항공권 고객 직접 구입이라 2번째 줄만 '예약금 1인 10만원' */
  var BOOKING_SIRARCHA = [
    '여권사본을 보내주세요. (혹은 여권상 영문·한글 성함, 생년월일 카톡으로 주시면 됩니다)',
    '예약금 1인 10만원 입금 부탁드립니다.',
    '잔금은 여행 출발 15일 전까지 입금 부탁드립니다.',
    '국민은행 279802-04-072058 신상훈',
    '농협 031-215-18722-08 ㈜준투어'
  ].join('\n');

  /* 기타큐슈 — 항공요금+예약금 1인 50만원 (원본 HWP 기준) */
  var BOOKING_KKJ = [
    '여권사본을 보내주세요. (혹은 여권상 영문·한글 성함, 생년월일 카톡으로 주시면 됩니다)',
    '항공요금 + 예약금 1인 50만원 입금 부탁드립니다.',
    '잔금은 여행 출발 15일 전까지 입금 부탁드립니다.',
    '국민은행 279802-04-072058 신상훈',
    '농협 031-215-18722-08 ㈜준투어'
  ].join('\n');

  /* ----------------------------------------------------------------
     안내문 날짜 — 제목 아래 빨간 「※ … 기준」은 템플릿을 불러올 때마다 오늘 날짜로
     · 기본 템플릿(PRESETS): notice 문자열에 todayMd() 로 오늘 날짜를 넣는다
     · DB 기본 템플릿(itinerary_presets): 저장 당시 날짜 패턴을 적용할 때 오늘로 치환한다
     · 「내 저장 일정표」(itineraries)에는 쓰지 않는다 — 저장 당시 날짜를 그대로 둔다
     ---------------------------------------------------------------- */
  function todayMd(d) {
    var t = d || new Date();
    return (t.getMonth() + 1) + '월 ' + t.getDate() + '일';
  }
  var NOTICE_DATE_RE = /(?:\d{2,4}년\s*)?\d{1,2}월\s*\d{1,2}일/;

  /* 템플릿 state 의 안내문 날짜를 오늘로 맞춘다 — 템플릿을 불러올 때마다 호출 */
  function applyTodayNotice(st) {
    if (!st || typeof st.notice !== 'string') return st;
    var md = todayMd();
    var txt = st.notice.trim();
    if (!txt) {
      /* 안내문이 비어 있으면 오늘 날짜 기준 기본 안내문 */
      st.notice = (st.noFlight
        ? '※ ' + md + ' 기준 일정표이며, 항공권은 별도(고객님 직접 구매)입니다.'
        : '※ ' + md + ' 기준 실시간 항공요금 적용 일정표입니다.');
    } else if (NOTICE_DATE_RE.test(txt)) {
      /* 「12월 7일」·「26년 11월 4일」 같은 날짜 패턴 → 오늘 「M월 D일」 (첫 기준 날짜만) */
      st.notice = st.notice.replace(NOTICE_DATE_RE, md);
    } else {
      /* 날짜가 없으면 맨 앞에 오늘 날짜 기준을 붙인다 */
      st.notice = '※ ' + md + ' 기준 ' + txt.replace(/^\s*※\s*/, '');
    }
    return st;
  }

  var PRESETS = {
    dynasty: {
      country: 'thailand',
      title: '태국 다이너스티 골프리조트',
      notice: '※ ' + todayMd() + ' 실시간 항공요금으로 바로 발권 기준입니다. 항공요금은 변경될 수 있습니다.',
      recipient: '김○○ 고객님',
      sender: '',
      pax: 2,
      price: '1인 163만원 / 현금 기준',
      start: '2027-01-10',
      nights: 5,
      redeye: true,
      noFlight: false,
      fltIn: { airline: '제주항공', route: 'ICN-BKK', dep: '19:30', arr: '23:30', no: '', next: false },
      fltOut: { airline: '제주항공', route: 'BKK-ICN', dep: '01:00', arr: '08:25', no: '', next: false },
      includes: [
        '· 제주항공 왕복 항공권 · 수하물 1인 15KG',
        '· 여행자보험',
        '· 실버우즈리조트 2인1실',
        '· 주중 36홀, 주말 및 현지공휴일 18홀 그린피',
        '· 하루 아침·점심·저녁 식사',
        '· 레이트 체크아웃 18시까지'
      ].join('\n'),
      excludes: [
        '· 미센딩&교통비 1인 $100 (2인 이동 시, 4인 이상 기준 1인 $50)',
        '· 1인 18홀 캐디피 400바트 · 카트 700바트 · 캐디팁 300바트~'
      ].join('\n'),
      booking: BOOKING_DEFAULT,
      features: [
        '· 레이트 체크아웃 18:00 까지 포함',
        '· NCRCC 외부라운드 무료 / 4인 이상 현지 날짜 조율',
        '· 리조트 지하 1층 태국 전통맛사지 1인 90분 700바트 (팁 100바트 별도)',
        '· 리조트 1층 야외수영장 이용 가능'
      ].join('\n'),
      meeting: [
        '방콕 공항 B출구 나와 외부 4번 문 앞 환영객 장소에서 [고객님 성함] 피켓을 찾으세요.',
        '공항 미팅은 공항직원(태국인)이 하며, 호텔에서 한국인 직원이 안내합니다.'
      ].join('\n'),
      hotel: 'Silver Woods Resort · 888 Phai Hu Chang, Bang Len District, Nakhon Pathom 73130 태국',
      footnote: '',
      days: [
        {
          region: '인천\n방콕\n나콘파톰', time: '', group: false,
          schedule: ['인천 출발', '방콕 도착',
            '기사 미팅 후 호텔로 이동 (약 80분 소요)',
            '리조트 체크인 후 휴식', 'RESORT : SILVERWOODS RESORT'].join('\n'),
          meals: ''
        },
        {
          region: '나콘파톰', time: '전 일', group: false,
          schedule: ['리조트 조식 후, 골프장 이동 — 캐디·카트 리조트 대기 (이동거리 1분)',
            '다이너스티CC 라운드 주중 36홀 / 주말 및 공휴일 18홀',
            '석식 후 휴식, 자유시간'].join('\n'),
          meals: ['조: 리조트', '중: 리조트 한식', '석: 리조트 한식'].join('\n')
        },
        {
          region: '나콘파톰', time: '전 일', group: true,
          schedule: ['리조트 조식 후, 골프장 이동 — 캐디·카트 리조트 대기 (이동거리 1분)',
            '다이너스티CC 라운드 주중 36홀 / 주말 및 공휴일 18홀',
            '* NCRCC 외부라운드 무료 — 현지 조율, 3박 이내 일정 중 1회',
            '석식 후 휴식, 자유시간'].join('\n'),
          meals: ['조: 리조트', '중: 리조트 한식', '석: 리조트 한식'].join('\n')
        },
        { region: '나콘파톰', time: '전 일', group: true, schedule: '', meals: '' },
        { region: '나콘파톰', time: '전 일', group: true, schedule: '', meals: '' },
        {
          region: '나콘파톰', time: '전 일', group: false,
          schedule: ['리조트 조식 후, 골프장 이동 — 캐디·카트 리조트 대기 (이동거리 1분)',
            '다이너스티CC 라운드 주중 36홀 / 주말 및 공휴일 18홀',
            '레이트 체크아웃 18:00 / 석식 후 공항 이동'].join('\n'),
          meals: ['조: 리조트', '중: 리조트 한식', '석: 리조트 한식'].join('\n')
        },
        {
          region: '나콘파톰\n방콕\n인천', time: '', group: false,
          schedule: ['방콕 출발', '인천 도착'].join('\n'), meals: ''
        }
      ]
    },

    /* 태국 NCR 골프리조트 4박 6일 — 항공권 고객 직접 구매 (항공스케줄 숨김)
       원본: [이진성]261004 4박 6일 HWP — «킬리안» 표기를 «NCR»로 정리해 넣음 (2026-12-18) */
    ncr: {
      country: 'thailand',
      title: '태국 NCR 골프리조트',
      notice: '※ ' + todayMd() + ' 기준 일정표이며, 항공권은 별도(고객님 직접 구매)입니다.',
      recipient: '이○○ 고객님',
      sender: '',
      pax: 2,
      price: '1인 29만원 / 현금기준',
      start: '2026-10-04',
      nights: 4,
      redeye: true,
      noFlight: true,
      fltIn: { airline: '제주항공', route: '', dep: '', arr: '', no: '', next: false },
      fltOut: { airline: '제주항공', route: '', dep: '', arr: '', no: '', next: false },
      includes: [
        '· NCR 골프리조트 2인1실',
        '· 1인 36홀 그린피 + 카트 (2인 1카트)',
        '· 식사 — 조·중·석식 (리조트식)',
        '· 2부 라운드 시 노캐디 플레이 가능'
      ].join('\n'),
      excludes: [
        '· 미팅센딩비용 — [왕복] 공항-호텔 이동교통비 $50 / 1인 (4인 이상 동일 이동 기준, 2인 이동 시 1인 $100)',
        '· 1인 18홀 [2인 1캐디 기준] 캐디피 200바트 · 캐디팁 200바트',
        '· 2부 노캐디 라운드 시 1인 코스관리비 100바트'
      ].join('\n'),
      booking: BOOKING_SIRARCHA,
      features: '',
      meeting: '방콕 공항 B출구 나와 환영객 장소에서 [고객님 성함] 피켓을 찾으세요. (공항 도우미 미팅)',
      hotel: 'NCR 골프리조트 (태국 나콘파톰 · 방콕 공항에서 약 1시간 30분)',
      footnote: '',
      days: [
        {
          region: '인천\n방콕\n나콘파톰', time: '', group: false,
          schedule: ['인천 출발',
            '방콕 도착 / NCR골프리조트 이동 (이동거리 약 1시간 30분)',
            '리조트 도착 후 휴식 | RESORT : NCR골프리조트'].join('\n'),
          meals: ''
        },
        {
          region: '나콘파톰', time: '전 일', group: false,
          schedule: ['리조트 조식 후',
            'NCR 36홀 라운드',
            '석식 자유시간 | RESORT : NCR골프리조트'].join('\n'),
          meals: ['조: 리조트', '중: 리조트', '석: 리조트'].join('\n')
        },
        {
          region: '나콘파톰', time: '전 일', group: true,
          schedule: ['리조트 조식 후',
            'NCR 36홀 라운드',
            '석식 자유시간 | RESORT : NCR골프리조트'].join('\n'),
          meals: ['조: 리조트', '중: 리조트', '석: 리조트'].join('\n')
        },
        { region: '나콘파톰', time: '전 일', group: true, schedule: '', meals: '' },
        {
          region: '나콘파톰\n방콕', time: '전 일', group: false,
          schedule: ['리조트 조식 후',
            'NCR 36홀 라운드',
            '석식 후 공항 이동'].join('\n'),
          meals: ['조: 리조트', '중: 리조트', '석: 리조트'].join('\n')
        },
        {
          region: '방콕\n인천', time: '', group: false,
          schedule: ['방콕 출발', '인천 도착'].join('\n'), meals: ''
        }
      ]
    },

    /* 태국 롭부리13 + 나라이힐 3박 5일 — 롭부리 시내 대디 리조트
       대표님이 2026-12-18 15:43에 「내 저장 일정표」에 저장한 본(270118 ○○○ 4명 3박5일 롭부리13)을 그대로 기본 템플릿으로 옮김 */
    lobburi_narai: {
      country: 'thailand',
      title: '태국 롭부리13 + 나라이힐 최고가성비  골프 일정표',
      notice: '※ ' + todayMd() + ' 기준 일정표이며, 항공권은 별도(고객님 직접 구매)입니다. 나라이힐CC 36홀 라운드는 주중 기준입니다.',
      recipient: '○○○ 고객님',
      sender: '',
      pax: 4,
      price: '1인 10만원 / 1박 (현금 기준)',
      start: '2027-01-18',
      nights: 3,
      redeye: true,
      noFlight: true,
      fltIn: { airline: '제주항공', route: '', dep: '', arr: '', no: '', next: false },
      fltOut: { airline: '제주항공', route: '', dep: '', arr: '', no: '', next: false },
      includes: [
        '· 대디 리조트(DadD Resort) 2인 1실 — 롭부리 시내 3성급, 후기 가장좋은 곳',
        '· 롭부리 13CC 1일 18홀 그린피 + 카트비',
        '· 나라이힐CC 1일 36홀 그린피',
        '· 식사 대디 리조트 조식 중식 클럽하우스 또는 주변 식당 석식 현지식 로컬 맛집 · 쇼핑몰 내 씨푸드 (쏨땀, 팟타이 등)',
        '· 나라이힐CC 방문 시 중식·석식 클럽하우스 한식 뷔페 포함',
        '· 일정 내 차량비 (리조트-골프장 이동 )'
      ].join('\n'),
      excludes: [
        '· 1인 18홀 캐디피 + 캐디팁 500바트 롭부리 13CC',
        '· 롭부리 13CC 추가 9홀 500바트 / 18홀 1,000바트 (그린피+캐디피+카트 포함)',
        '· 나라이힐CC 1인 18홀 캐디피 350바트, 캐디팁 150바트 카트 500바트 (  2인1캐디, 2인1카트 기준 )',
        '· 미팅·샌딩비 1인 $60 (4인 이상 기준 )'
      ].join('\n'),
      booking: [
        '여권사본을 보내주세요. (혹은 여권상 영문·한글 성함, 생년월일 카톡으로 주시면 됩니다)',
        '예약금 1인 10만원 입금 부탁드립니다.',
        '잔금은 여행 출발 15일 전까지 입금 부탁드립니다.',
        '국민은행 279802-04-072058 신상훈',
        '농협 031-215-18722-08 ㈜준투어'
      ].join('\n'),
      features: [
        '·  롭부리 13CC — 넓고 평탄한 18홀(파72 · 6,780야드), 초보·시니어·부부 라운드에 편함',
        '· 태국 골프 전설 통차이 자이디가 캐디로 일하며 프로로 성장한 코스',
        '· 롭부리 시내 대디 리조트 — 골프장 6km(차로 10분), Z-ONE 야시장 1km(차로 3분·도보 가능), 로터스 1km, 대로변이라 밤에도 안전',
        '· 나라이힐CC 외부라운드 추가비용 없음 — 27홀 중상급 코스 하루 36홀, 2인 1카트 · 2인 1캐디, 페어웨이 카트 진입, 한국어 소통 캐디',
        '· 골프장은 롭부리 13 2일 + 나라아힐CC 1일 비율로 하며, 나라이힐CC는 주중으로 현지에서 배정됩니다.'
      ].join('\n'),
      meeting: '방콕 수완나품 공항 도착 출구에서 [고객님 성함] 피켓 미팅 후 롭부리 대디 리조트 이동 (차로 약 2시간)',
      hotel: '대디 리조트 (DadD Resort by Lopburi Inn Resort) — 144 Prahoyotin Rd, Tha Sala, Mueang Lopburi, Lopburi 15000 태국',
      footnote: '',
      days: [
        {
          region: '인천\n방콕\n롭부리', time: '', group: false,
          schedule: [
            '인천 출발',
            '방콕 도착',
            '기사 미팅 후 롭부리 이동 (차로 약 2시간)',
            '리조트 체크인 후 휴식',
            'RESORT : 대디 리조트 (DADD RESORT)'
          ].join('\n'),
          meals: ''
        },
        {
          region: '롭부리', time: '전 일', group: false,
          schedule: [
            '리조트 조식 후 골프장 이동 (차로 10분 · 6km)',
            '● 롭부리 13CC 18홀 라운드 (그린피+카트 포함)',
            '클럽하우스 또는 주변 식당 중식',
            '오후 자유시간 · 롭부리 시내 석식',
            'RESORT : 대디 리조트 (2인 1실)'
          ].join('\n'),
          meals: ['조: 대디 리조트', '중: 클럽하우스/주변식당', '석: 현지식·씨푸드'].join('\n')
        },
        {
          region: '롭부리', time: '전 일', group: false,
          schedule: [
            '리조트 조식 후 골프장 이동 (차로 10분 · 6km)',
            '● 롭부리 13CC 18홀 라운드 (그린피+카트 포함)',
            '클럽하우스 또는 주변 식당 중식',
            '오후 자유시간 · 롭부리 시내 석식',
            'RESORT : 대디 리조트 (2인 1실)'
          ].join('\n'),
          meals: ['조: 대디 리조트', '중: 클럽하우스/주변식당', '석: 현지식·씨푸드'].join('\n')
        },
        {
          region: '롭부리\n나라이힐\n방콕', time: '전 일', group: false,
          schedule: [
            '리조트 조식 후 체크아웃 · 나라이힐CC 이동 (차로 40~50분)',
            '● 나라이힐CC 36홀 라운드 (주중 · 2인 1카트 · 2인 1캐디)',
            '클럽하우스 한식 뷔페 중식·석식',
            '석식 후 방콕 공항 이동 (약 2시간 10분)'
          ].join('\n'),
          meals: ['조: 대디 리조트', '중: 한식 뷔페', '석: 한식 뷔페'].join('\n')
        },
        {
          region: '방콕\n인천', time: '', group: false,
          schedule: [
            '방콕 출발',
            '인천 도착'
          ].join('\n'),
          meals: ''
        }
      ]
    },

    /* 일본 기타큐슈(벳부) 3박 4일 — 당일 귀국
       원본: [이현직]261210 기타큐슈 진에어 석석 뱃부 3박4일 HWP */
    kkj: {
      country: 'japan',
      title: '일본 뱃부 골프 안내 — 기타큐슈 공항이용',
      notice: '※ ' + todayMd() + ' 기준 실시간 항공권 기준입니다.',
      recipient: '이○○ 고객님',
      sender: '',
      pax: 8,
      price: '1인 159만원 / 현금기준',
      start: '2026-12-10',
      nights: 3,
      redeye: false,
      noFlight: false,
      fltIn: { airline: '진에어', route: 'ICN-KKJ', dep: '16:05', arr: '17:30', no: '', next: false },
      fltOut: { airline: '진에어', route: 'KKJ-ICN', dep: '18:30', arr: '20:05', no: '', next: false },
      includes: [
        '· 진에어 왕복 항공권 - 수하물 1인 15KG',
        '· 여행자보험',
        '· 호텔 – 카메노이 2인1실 / 시내 위치',
        '· 그린피+카트 – 18홀X3일 / 뱃부(36홀코스) or 뱃부노모리 or 써니힐 or 오기야마CC 18홀',
        '· 식사 - 리조트 조식',
        '· 공항-호텔 간 차량비',
        '· 호텔-골프장 간 차량비',
        '· 뱃부노모리, 써니힐CC 라운드 시 중식비용 1인 1000엔 포함'
      ].join('\n'),
      excludes: [
        '· 중식(클럽하우스), 석식 - 시내 중심가 위치 시내 자유 석식',
        '· 코스 내 페어웨이 진입 비용'
      ].join('\n'),
      booking: BOOKING_KKJ,
      features: '',
      meeting: '기타큐슈 공항 출구 기사 미팅',
      hotel: '카메노이 호텔 (벳부 시내 위치)',
      footnote: '',
      days: [
        {
          region: '인천\n기타큐슈\n뱃부', time: '', group: false,
          schedule: ['인천 출발', '기타큐슈 도착',
            '기사 미팅 뱃부 호텔 이동 1시간 20~30분 이동',
            '* 자유석식',
            'HOTEL : 카메노이 호텔 2인1실'].join('\n'),
          meals: ''
        },
        {
          region: '뱃부', time: '전 일', group: false,
          schedule: ['조식 후 골프장 이동',
            '뱃부 or 뱃부노모리 or 써니힐 or 오기야마CC 18홀 라운드',
            '호텔이동 후 휴식',
            'HOTEL : 카메노이 호텔 2인1실'].join('\n'),
          meals: ['조: 호텔식', '중: 클럽하우스', '석: 자유석식'].join('\n')
        },
        {
          region: '뱃부', time: '전 일', group: false,
          schedule: ['조식 후 골프장 이동',
            '뱃부 or 뱃부노모리 or 써니힐 or 오기야마CC 18홀 라운드',
            '호텔이동 후 휴식',
            'HOTEL : 카메노이 호텔 2인1실'].join('\n'),
          meals: ['조: 호텔식', '중: 클럽하우스', '석: 자유석식'].join('\n')
        },
        {
          region: '뱃부\n기타큐슈\n인천', time: '', group: false,
          schedule: ['조식 후 체크아웃 골프장 이동',
            '뱃부 or 뱃부노모리 or 써니힐 or 오기야마CC 18홀 라운드',
            '라운드 후 공항이동',
            '기타큐슈 출발',
            '인천 도착',
            '* 이동거리: 호텔-뱃부CC 25분, 써니힐CC 30분, 오기야마CC 20분'].join('\n'),
          meals: ['조: 호텔식', '중: 클럽하우스'].join('\n')
        }
      ]
    },

    sirarcha: {
      country: 'thailand',
      title: '시라차 골프 / 매일 다른 골프장 / 한국인직원',
      notice: '※ ' + todayMd() + ' 드리는 견적이며, 항공권은 고객님 직접 구입입니다.',
      recipient: '심○○ 고객님',
      sender: '',
      pax: 2,
      price: '1인 150만원 / 현금기준',
      start: '2027-01-22',
      nights: 10,
      redeye: true,
      noFlight: true,
      fltIn: { airline: '제주항공', route: '', dep: '', arr: '', no: '', next: false },
      fltOut: { airline: '제주항공', route: '', dep: '', arr: '', no: '', next: false },
      includes: [
        '· 여행자보험',
        '· 케이프라차 호텔 2인1실 (4성급 수준)',
        '· 하루 18~27홀 그린피',
        '  - 주중 방프라·로얄레이크사이드 18홀 + 맛사지',
        '  - 그린우드·프레젠트벨리·파타비아·트레저힐·까오끼오(주중) 27홀',
        '· 식사 — 조(호텔식), 클럽하우스 중식'
      ].join('\n'),
      excludes: [
        '· 석식',
        '· 미팅센딩비용 — [왕복] 공항-호텔 이동교통비 $100 / 1인 (2인 이동 기준)',
        '· 1인 18홀 전동카트 600바트 (트레져힐·그린우드 700바트, 까오끼오 800바트, 로얄레이크사이드 850바트)',
        '· 1인 18홀 캐디피 400바트 (로얄레이크사이드 500바트), 캐디팁 400바트~ / 1인 18홀'
      ].join('\n'),
      booking: BOOKING_SIRARCHA,
      features: '',
      meeting: '',
      hotel: '',
      footnote: '※ 골프장 이동거리는 20~50분 정도 소요됩니다.',
      days: [
        {
          region: '인천 / 방콕', time: '', group: false,
          schedule: ['인천 출발 — 인천공항 개별 수속입니다.',
            '방콕 도착 / 시라차 이동 (이동거리 약 1시간 20분)',
            '호텔 도착 후 휴식 | 호텔 : 시라차 케이프라차'].join('\n'),
          meals: ''
        },
        {
          region: '시라차', time: '전 일', group: true,
          schedule: ['호텔 조식 후 골프장 이동',
            '주중 로얄레이크사이드 or 방프라 18홀 or 까오끼오 27홀',
            '그린우드 · 트레져힐 · 파타비아 · 프레젠트벨리 CC 27홀',
            '석식 자유시간 | 호텔 : 시라차 케이프라차'].join('\n'),
          meals: '조: 호텔식\n중: 클럽하우스'
        },
        { region: '시라차', time: '전 일', group: true, schedule: '', meals: '' },
        { region: '시라차', time: '전 일', group: true, schedule: '', meals: '' },
        { region: '시라차', time: '전 일', group: true, schedule: '', meals: '' },
        { region: '시라차', time: '전 일', group: true, schedule: '', meals: '' },
        { region: '시라차', time: '전 일', group: true, schedule: '', meals: '' },
        { region: '시라차', time: '전 일', group: true, schedule: '', meals: '' },
        { region: '시라차', time: '전 일', group: true, schedule: '', meals: '' },
        { region: '시라차', time: '전 일', group: true, schedule: '', meals: '' },
        {
          region: '시라차 / 방콕', time: '전 일', group: false,
          schedule: ['호텔 조식 후 체크아웃',
            '주중 로얄레이크사이드 or 방프라 18홀 or 까오끼오 27홀',
            '그린우드 · 트레져힐 · 파타비아 · 프레젠트벨리 CC 27홀',
            '석식 후 공항으로 이동'].join('\n'),
          meals: '조: 호텔식\n중: 클럽하우스'
        },
        {
          region: '방콕 / 인천', time: '', group: false,
          schedule: ['방콕 출발', '인천 도착'].join('\n'), meals: ''
        }
      ]
    },

    /* 태국 방콕 골프마켓 3박 5일 — 가성비 8색 (2026-12-15 사용자 엑셀 기준) */
    bangkok_market: {
      country: 'thailand',
      title: '방콕 가성비 골프여행 골프마켓',
      notice: '※ ' + todayMd() + ' 기준 일정표이며, 항공권은 별도(고객님 직접 구매)입니다. 골프장 순서는 현지 사정에 따라 변동될 수 있습니다.',
      recipient: '○○○ 고객님',
      sender: '',
      pax: 4,
      price: '1인 ○○만원 / 항공 별도',
      start: '2027-01-19',
      nights: 3,
      redeye: true,
      noFlight: false,
      fltIn: { airline: '제주항공', route: 'ICN-BKK', dep: '', arr: '', no: '', next: false },
      fltOut: { airline: '제주항공', route: 'BKK-ICN', dep: '', arr: '', no: '', next: false },
      includes: [
        '· 한국 스텝 상주 안내',
        '· 타운인타운 호텔 or SC 파크 호텔 2인 1실 (4성급 / 조식 포함)',
        '· 매일 18홀 그린피 + 캐디피 + 카트 (1인 1카트)',
        '  - 레이크우드(27홀), 실버레이크, 로터스밸리, 탄야(27홀), 노턴낭싯, 더파인, 수파브룩(카트 진입 불가), 방파콩리버사이드CC',
        '★ 일정 내 36홀 원하시면 타논뷰CC 선택 시 저렴한 추가비용으로 가능'
      ].join('\n'),
      excludes: [
        '· 중식, 석식',
        '· 캐디팁 1인 18홀 400바트',
        '· 미팅·샌딩비 1인 $60 (4인 이상 기준 / 3인 이하 시 1팀 $240)',
        '· [타논뷰 선택 시] 18홀 이후 추가 라운드: 9홀 1,200바트 / 18홀 1,600바트 (캐디팁 별도)'
      ].join('\n'),
      booking: BOOKING_DEFAULT,
      features: [
        '· 현지 한국 스텝 상주 (도착일 호텔 미팅 및 차량·골프장 안내)',
        '· 노옵션 · 노쇼핑 · 노가이드 상품 (주변 맛집·야시장 안내는 지원)',
        '· 호텔-골프장 이동 차량은 타 팀과 조인될 수 있음 (주중 조식 후 06:30~07:00 출발)'
      ].join('\n'),
      meeting: '방콕 공항 B출구 외부 4번 문 앞 환영객 장소에서 [방콕골프마켓 - 고객님 성함] 피켓 미팅 (태국인 공항직원 미팅 후, 호텔에서 한국인 직원 안내)',
      hotel: '타운인타운 호텔 (Town in Town Hotel) - 300/1 Srivara Rd, Phlabphla, Wang Thonglang, Bangkok 10310',
      footnote: '',
      days: [
        {
          region: '인천\n방콕', time: '', group: false,
          schedule: ['인천 출발', '방콕 도착',
            'B출구 외부 4번 문 앞 — 고객님 성함 피켓 미팅 후 호텔 이동 (약 30분)',
            '한국 스텝 미팅 · 호텔 체크인 후 휴식',
            'HOTEL : 타운인타운 호텔 또는 SC 파크 호텔 (2인 1실)'].join('\n'),
          meals: '석: 기내식'
        },
        {
          region: '방콕', time: '전 일', group: false,
          schedule: ['호텔 조식 후 골프장 이동',
            '레이크우드·실버레이크·로터스밸리·탄야·노턴낭싯·더파인·수파브룩·방파콩리버사이드 중 18홀 라운드',
            '호텔 복귀 후 자유일정',
            'HOTEL : 타운인타운 호텔 또는 SC 파크 호텔 (2인 1실)'].join('\n'),
          meals: ['조: 호텔식', '중: 불포함', '석: 불포함'].join('\n')
        },
        {
          region: '방콕', time: '전 일', group: false,
          schedule: ['호텔 조식 후 골프장 이동',
            '레이크우드·실버레이크·로터스밸리·탄야·노턴낭싯·더파인·수파브룩·방파콩리버사이드 중 18홀 라운드',
            '호텔 복귀 후 자유일정',
            'HOTEL : 타운인타운 호텔 또는 SC 파크 호텔 (2인 1실)'].join('\n'),
          meals: ['조: 호텔식', '중: 불포함', '석: 불포함'].join('\n')
        },
        {
          region: '방콕', time: '전 일', group: false,
          schedule: ['호텔 조식 후 체크아웃 · 골프장 이동',
            '방콕 시내 골프장 18홀 라운드',
            '라운드 후 공항 이동'].join('\n'),
          meals: ['조: 호텔식', '중: 불포함', '석: 불포함'].join('\n')
        },
        {
          region: '방콕\n인천', time: '', group: false,
          schedule: ['방콕 출발', '인천 도착'].join('\n'), meals: ''
        }
      ]
    },

    /* 중국 푸저우 3색 3박 4일 — 시산온천호텔 + 해협·신동양·온천CC (2026-12-15 대표님 엑셀 기준) */
    fuzhou_3color: {
      country: 'china',
      title: '푸저우 골프여행 시산온천호텔 + 3군데 골프장',
      notice: '※ ' + todayMd() + ' 기준 실시간 항공요금 적용 일정표입니다. 하문항공 스케줄 및 현지 사정에 따라 변동될 수 있습니다.',
      recipient: '○○○ 고객님',
      sender: '',
      pax: 4,
      price: '1인 146만원 / 현금 기준',
      start: '2027-01-27',
      nights: 3,
      redeye: false,
      noFlight: false,
      fltIn: { airline: '하문항공', route: 'ICN-FOC', dep: '13:20', arr: '15:20', no: 'MF850', next: false },
      fltOut: { airline: '하문항공', route: 'FOC-ICN', dep: '08:40', arr: '12:20', no: 'MF849', next: false },
      includes: [
        '· 하문항공 왕복 항공요금 (1인 수하물 23kg 1개 + 골프백 1개)',
        '· 여행자보험',
        '· 시산온천호텔 2인 1실 (5성급 / 자쿠지룸 또는 일반룸)',
        '  - 야외 대형 온천테마파크 입장료 일정 중 1회 포함 (운영: 14시~22시)',
        '· 식사: 조식, 중식 (클럽하우스)',
        '· 골프: 그린피 18홀 × 3일 (해협CC, 신동양CC, 온천CC)',
        '· 18홀 캐디피 + 카트비 총 3일 전액 포함',
        '· 호텔 - 골프장 간 이동 차량비',
        '· 미팅·샌딩비 1인 400위안 (일정 중 1회)',
        '· 2일차 반나절(4시간) 시내 관광 포함 (싼방치샹, 상샤항, 옌타이산 등)'
      ].join('\n'),
      excludes: [
        '· 석식 (호텔 내 석식 또는 인근 번화가 / 차량비 4인 이상 1인 50위안 왕복)',
        '· 1인 18홀 캐디팁 (온천CC·신동양CC 1인 150위안, 해협CC 130위안 / 2인 1캐디 기준)',
        '· 2일차 관광 가이드팁 (1팀 300위안)',
        '· 싱글룸 이용 시 1인 15만원 추가'
      ].join('\n'),
      booking: BOOKING_DEFAULT,
      features: [
        '· 5성급 시산온천호텔 숙박 + 야외 대형 온천 테마파크 1회 이용 포함',
        '· 해협CC 나이트플레이 + 신동양CC + 온천CC 3색 라운드',
        '· 골프 라운드 후 푸저우 핵심 역사문화 명소 4시간 관광 포함'
      ].join('\n'),
      meeting: '푸저우 창러 국제공항 도착 출구에서 피켓 미팅 후 해협CC 이동',
      hotel: '푸저우 시산 온천호텔 (Fuzhou Xishan Hot Spring Hotel)',
      footnote: '',
      days: [
        {
          region: '인천\n푸저우', time: '13:20\n15:20', group: false,
          schedule: ['인천 국제공항 출발',
            '푸저우 국제공항 도착 후 가이드 미팅 · 해협CC 이동',
            '17:00 해협CC 나이트 플레이 9홀 X 2회 (18홀 라운드)',
            '호텔 이동 · 체크인 및 휴식',
            'HOTEL : 시산 온천호텔(5성급) 또는 동급'].join('\n'),
          meals: '석: 간편식'
        },
        {
          region: '푸저우', time: '전 일', group: false,
          schedule: ['호텔 조식 후 골프장 이동 (약 50분)',
            '신동양CC 18홀 라운드',
            '라운드 후 푸저우 시내 관광(4시간) · 시내 석식 후 호텔 이동',
            'HOTEL : 시산 온천호텔(5성급) 또는 동급'].join('\n'),
          meals: ['조: 호텔식', '중: 클럽하우스', '석: 불포함'].join('\n')
        },
        {
          region: '푸저우', time: '전 일', group: false,
          schedule: ['호텔 조식 후 골프장 이동 (약 10분)',
            '온천CC 18홀 라운드',
            '라운드 후 석식 및 온천 테마파크 휴식',
            'HOTEL : 시산 온천호텔(5성급) 또는 동급'].join('\n'),
          meals: ['조: 호텔식', '중: 클럽하우스', '석: 불포함'].join('\n')
        },
        {
          region: '푸저우\n인천', time: '08:40\n12:20', group: false,
          schedule: ['호텔 체크아웃 후 공항 이동',
            '푸저우 국제공항 출발',
            '인천 국제공항 도착'].join('\n'),
          meals: '조: 간편식'
        }
      ]
    },

    /* 중국 하문(샤먼) 3색 3박 4일 — IHG 화이호텔 5성급 + 천주·남태무·동방CC */
    xiamen_3color: {
      country: 'china',
      title: '하문(샤먼) 골프여행 5성급 호텔 + 3군데 골프장',
      notice: '※ ' + todayMd() + ' 기준 실시간 항공요금 적용 일정표입니다. 석식 2회 포함, 5성급 호텔과 상급 골프장 업그레이드 상품입니다.',
      recipient: '○○○ 고객님',
      sender: '',
      pax: 4,
      price: '1인 152만원 / 현금 기준',
      start: '2027-01-27',
      nights: 3,
      redeye: false,
      noFlight: false,
      fltIn: { airline: '하문항공', route: 'ICN-XMN', dep: '20:35', arr: '22:50', no: 'MF826', next: false },
      fltOut: { airline: '하문항공', route: 'XMN-ICN', dep: '15:15', arr: '19:00', no: 'MF825', next: false },
      includes: [
        '· 하문항공 왕복 항공요금 (1인 수하물 23kg 1개 + 골프백 1개)',
        '· 여행자보험',
        '· IHG 화이호텔 2인 1실 (5성급)',
        '· 식사: 조식, 중식 (클럽하우스 1인 80위안 상당), 석식 (특식 2회: 샤브샤브 무제한 & 양꼬치 무제한)',
        '· 골프: 그린피 + 캐디피 + 카트 18홀 × 3일 (천주CC, 남태무CC, 동방CC)',
        '· 호텔 - 골프장 간 이동 차량비',
        '· 미팅·샌딩비 1인 400위안 (일정 중 1회)',
        '· 유네스코 구랑위 반나절 관광 1회 (차량 + 페리/입장권 + 일광암 + 피아노박물관 + 가이드)'
      ].join('\n'),
      excludes: [
        '· 1인 18홀 캐디팁 150위안 (2인 1캐디 기준 1인 지불)',
        '· 3인 플레이 시 싱글카트비 100위안, 싱글캐디비 200위안 발생',
        '· 싱글룸 이용 시 1인 15만원 추가',
        '· 4일차 중식 불포함'
      ].join('\n'),
      booking: BOOKING_DEFAULT,
      features: [
        '· 인터컨티넨탈(IHG) 그룹 5성급 화이호텔 3박 연박',
        '· 천주CC + 남태무CC + 명문 동방CC 3색 라운드',
        '· 특식 2회 포함 (샤브샤브 무제한, 양꼬치 무제한)',
        '· 유네스코 세계문화유산 구랑위 섬 반나절 명소 투어 포함'
      ].join('\n'),
      meeting: '샤먼 가오치 국제공항 도착 출구에서 피켓 미팅 후 호텔 이동',
      hotel: '샤먼 IHG 화이호텔 (Xiamen Hualuxe / Crowne Plaza Hotel - IHG)',
      footnote: '',
      days: [
        {
          region: '인천\n샤먼', time: '20:35\n22:50', group: false,
          schedule: ['인천 국제공항 출발',
            '샤먼 국제공항 도착 후 가이드 미팅 · 호텔 이동 (약 20분)',
            '호텔 체크인 및 휴식',
            'HOTEL : IHG 화이호텔 (5성급, 2인 1실)'].join('\n'),
          meals: '석: 기내식'
        },
        {
          region: '샤먼', time: '전 일', group: false,
          schedule: ['호텔 조식 후 골프장 이동 (약 60분)',
            '천주CC 18홀 라운드',
            '라운드 후 시내 관광(4시간) 및 특식 석식(양꼬치 무제한) 후 호텔 이동',
            'HOTEL : IHG 화이호텔 (5성급, 2인 1실)'].join('\n'),
          meals: ['조: 호텔식', '중: 클럽하우스', '석: 양꼬치 무제한'].join('\n')
        },
        {
          region: '샤먼', time: '전 일', group: false,
          schedule: ['호텔 조식 후 골프장 이동 (약 40분)',
            '남태무CC 18홀 라운드',
            '라운드 후 특식 석식(샤브샤브 무제한) 후 호텔 투숙 및 휴식',
            'HOTEL : IHG 화이호텔 (5성급, 2인 1실)'].join('\n'),
          meals: ['조: 호텔식', '중: 클럽하우스', '석: 샤브샤브 무제한'].join('\n')
        },
        {
          region: '샤먼\n인천', time: '15:15\n19:00', group: false,
          schedule: ['호텔 조식 후 체크아웃 · 골프장 이동 (약 10분)',
            '동방CC 18홀 라운드 (이른 티오프 상급 코스)',
            '라운드 후 공항 이동',
            '샤먼 국제공항 출발',
            '인천 국제공항 도착'].join('\n'),
          meals: ['조: 호텔식', '중: 불포함'].join('\n')
        }
      ]
    },

    /* 중국 광저우 홀리데이 3박 4일 — 아시아 100대 코스 54홀 + 미림호 글로디아호텔 */
    guangzhou_holiday: {
      country: 'china',
      title: '광저우 홀리데이CC + 미림호 글로디아호텔',
      notice: '※ ' + todayMd() + ' 기준 실시간 항공요금 적용 일정표입니다. 항공 좌석에 따라 요금이 변경될 수 있습니다.',
      recipient: '○○○ 고객님',
      sender: '',
      pax: 4,
      price: '1인 139만원 / 현금 기준 (비즈니스석 208만원)',
      start: '2027-01-18',
      nights: 3,
      redeye: false,
      noFlight: false,
      fltIn: { airline: '대한항공', route: 'ICN-CAN', dep: '07:55', arr: '11:10', no: 'KE865', next: false },
      fltOut: { airline: '대한항공', route: 'CAN-ICN', dep: '12:20', arr: '16:35', no: 'KE866', next: false },
      includes: [
        '· 대한항공 왕복 항공요금 (1인 수하물 골프백 포함 2개 합산 23kg 이내)',
        '· 여행자보험',
        '· 미림호 글로디아호텔 2인 1실 (5성급)',
        '· 식사: 조식, 석식 (현지식 또는 한식)',
        '· 골프: 홀리데이CC 그린피 18홀 × 3일 (총 54홀)',
        '· 호텔 - 골프장 간 이동 차량비 (차량 10분 소요)'
      ].join('\n'),
      excludes: [
        '· 중식 (클럽하우스)',
        '· 미팅·샌딩비: 1인 350위안',
        '· 1인 18홀 캐디피+카트비 300위안 / 캐디팁 150위안 (2인 1캐디 기준)',
        '· 홀수 인원 3인 플레이 시 싱글카트비 110위안 추가, 1인 1캐디 배정 시 캐디팁 18홀 200위안',
        '· 싱글룸 이용 시 1인 1박당 7만원 (총 21만원)'
      ].join('\n'),
      booking: BOOKING_DEFAULT,
      features: [
        '· 아시아 100대 명문 코스 광저우 홀리데이CC 54홀 라운드',
        '· 첫날 14:30 이전 티오프 시 일몰 후 라이트비 무료 제공',
        '· 호텔-골프장 차량 10분 거리의 뛰어난 접근성 (5성급 글로디아호텔)',
        '· 명문 사자호CC 외부 라운드 사전 추가 가능 (첫날/마지막날 1인 8만원, 주중/주말 10만원)'
      ].join('\n'),
      meeting: '광저우 바이윈 국제공항 출구에서 [홀리데이CC] 피켓 가이드 미팅 후 골프장 이동 (약 30분 소요)',
      hotel: '광저우 미림호 글로디아 호텔 (Gloria Resort Qingyuan)',
      footnote: '',
      days: [
        {
          region: '인천\n광저우', time: '07:55\n11:10', group: false,
          schedule: ['인천 국제공항 출발',
            '광저우 바이윈 국제공항 도착 후 가이드 미팅 [피켓명: 홀리데이CC] · 골프장 이동 (약 30분)',
            '● 홀리데이CC 18홀 라운드 (14:30 이전 티오프 시 라이트 무료)',
            '석식 후 호텔 투숙 및 휴식',
            'HOTEL : 미림호 글로디아호텔 (2인 1실)'].join('\n'),
          meals: ['조: 기내식', '중: 불포함', '석: 현지식 or 한식'].join('\n')
        },
        {
          region: '광저우', time: '전 일', group: false,
          schedule: ['호텔 조식 후 골프장 이동 (약 10분)',
            '● 홀리데이CC 18홀 라운드',
            '석식 후 호텔 투숙 및 휴식',
            'HOTEL : 미림호 글로디아호텔 (2인 1실)'].join('\n'),
          meals: ['조: 호텔식', '중: 불포함', '석: 현지식 or 한식'].join('\n')
        },
        {
          region: '광저우', time: '전 일', group: false,
          schedule: ['호텔 조식 후 골프장 이동 (약 10분)',
            '● 홀리데이CC 18홀 라운드',
            '석식 후 호텔 투숙 및 휴식',
            'HOTEL : 미림호 글로디아호텔 (2인 1실)'].join('\n'),
          meals: ['조: 호텔식', '중: 불포함', '석: 현지식 or 한식'].join('\n')
        },
        {
          region: '광저우\n인천', time: '12:20\n16:35', group: false,
          schedule: ['호텔 조식 후 체크아웃 · 광저우 국제공항 이동 (약 30분)',
            '광저우 국제공항 출발',
            '인천 국제공항 도착'].join('\n'),
          meals: ['조: 호텔식', '중: 기내식'].join('\n')
        }
      ]
    },

    /* 태국 후아힌(프란부리) 타나랏 10박 12일 — 장기체류형 27홀 매일 라운드 */
    thanarat: {
      country: 'thailand',
      title: '태국 프란부리(후아힌) 타나랏CC 골프 일정표',
      notice: '※ ' + todayMd() + ' 기준 일정표이며, 항공권은 별도(고객님 직접 구매)입니다. 해변 바닷바람과 산자락 바람이 시원한 장기체류형 태국 골프여행 상품입니다.',
      recipient: '○○○ 고객님',
      sender: '',
      pax: 4,
      price: '1박 12만원 / 항공 별도 (현금 기준)',
      start: '2027-01-15',
      nights: 10,
      redeye: true,
      noFlight: false,
      fltIn: { airline: '대한항공', route: 'ICN-BKK', dep: '17:00', arr: '21:10', no: 'KE651', next: false },
      fltOut: { airline: '대한항공', route: 'BKK-ICN', dep: '22:40', arr: '06:10', no: 'KE652', next: false },
      includes: [
        '· 한국인 스텝 리조트 및 골프장 내 상주 안내',
        '· 바쿠스 홈 리조트 2인 1실 (3성급 / 바닷가 앞 도보 1분, 편의점 5분, 노천펍 1분)',
        '· 전 일정 식사 (조식 리조트 한식, 중식 클럽하우스 한식, 석식 리조트 한식)',
        '· 타나랏CC 27홀 그린피 + 카트비 (2인 1카트)',
        '· 일정 내 세탁 서비스 무료 제공',
        '· 매주 금·토 야시장 무료 셔틀 운영 (체류 인원에 따라 주 1~2회)',
        '· 리조트 레이트 체크아웃 16:00 제공'
      ].join('\n'),
      excludes: [
        '· 캐디피+캐디팁 (2인 1캐디 기준): 1인 18홀 350바트, 27홀 550바트, 36홀 700바트',
        '· 미팅·샌딩비: 1인 $60 (4인 이상 기준 / 3인 이하 시 1팀 $240)',
        '· [선택] 9홀 추가 (기본 27홀 → 36홀): 현지지불 1인 500바트 (그린피+카트)'
      ].join('\n'),
      booking: BOOKING_DEFAULT,
      features: [
        '· 시원한 해안 휴양도시 프란부리 위치 (바닷바람과 산바람으로 쾌적한 기후)',
        '· 3식 전 일정 푸짐하고 정갈한 한식 식단 (장박 어르신 만족도 최고)',
        '· 리조트 바로 앞 해변 산책로 및 도보 거리 편의점·노천펍·야시장',
        '· 태국 군 골프장 타나랏CC 매일 27홀 여유롭고 편안한 라운드 보장'
      ].join('\n'),
      meeting: '방콕 수완나품 공항 B출구 외부 3번 문 앞 환영객 장소에서 [고객님 성함] 피켓 미팅 (태국인 공항직원 미팅 후, 리조트에서 한국인 스텝 안내)',
      hotel: '바쿠스 홈 리조트 (Bacchus Home Resort) - 478/7 Pak Nam Pran, Pran Buri District, Prachuap Khiri Khan 77220 (Tel: 032-510-753)',
      footnote: '',
      days: [
        {
          region: '인천\n방콕\n프란부리', time: '17:00\n21:10', group: false,
          schedule: ['인천 국제공항 출발',
            '방콕 수완나품 공항 도착 후 B출구 외부 3번 문 앞 피켓 가이드 미팅 · 리조트 이동 (약 3시간)',
            '한국 스텝 미팅 · 리조트 체크인 후 휴식',
            'RESORT : 바쿠스 홈 리조트 (BACCHUS HOME RESORT)'].join('\n'),
          meals: '석: 기내식'
        },
        {
          region: '프란부리\n(후아힌)', time: '전 일', group: false,
          schedule: ['리조트 조식 후 골프장 이동 (15~20분)',
            '● 타나랏CC 27홀 라운드',
            '리조트 복귀 석식(한식) 후 자유일정',
            'RESORT : 바쿠스 홈 리조트 (2인 1실)'].join('\n'),
          meals: ['조: 리조트한식', '중: 클럽하우스한식', '석: 리조트한식'].join('\n')
        },
        {
          region: '프란부리\n(후아힌)', time: '전 일', group: true,
          schedule: ['리조트 조식 후 골프장 이동 (15~20분)',
            '● 타나랏CC 27홀 라운드',
            '리조트 복귀 석식(한식) 후 자유일정',
            '* 매주 금·토 야시장 무료 셔틀 운행',
            'RESORT : 바쿠스 홈 리조트 (2인 1실)'].join('\n'),
          meals: ['조: 리조트한식', '중: 클럽하우스한식', '석: 리조트한식'].join('\n')
        },
        { region: '프란부리\n(후아힌)', time: '전 일', group: true, schedule: '', meals: '' },
        { region: '프란부리\n(후아힌)', time: '전 일', group: true, schedule: '', meals: '' },
        { region: '프란부리\n(후아힌)', time: '전 일', group: true, schedule: '', meals: '' },
        { region: '프란부리\n(후아힌)', time: '전 일', group: true, schedule: '', meals: '' },
        { region: '프란부리\n(후아힌)', time: '전 일', group: true, schedule: '', meals: '' },
        { region: '프란부리\n(후아힌)', time: '전 일', group: true, schedule: '', meals: '' },
        { region: '프란부리\n(후아힌)', time: '전 일', group: true, schedule: '', meals: '' },
        {
          region: '프란부리\n방콕', time: '전 일', group: false,
          schedule: ['리조트 조식 후 골프장 이동 (15~20분)',
            '● 타나랏CC 27홀 라운드',
            '리조트 복귀 레이트 체크아웃(16:00) · 정비 후 방콕 공항 이동'].join('\n'),
          meals: ['조: 리조트한식', '중: 클럽하우스한식', '석: 리조트한식'].join('\n')
        },
        {
          region: '방콕\n인천', time: '22:40\n06:10', group: false,
          schedule: ['방콕 수완나품 공항 출발',
            '인천 국제공항 도착'].join('\n'),
          meals: '조: 기내식'
        }
      ]
    },

    /* 말레이시아 코타키나발루 넥서스 4박 6일 — 5성급 리조트 + 가남부나이CC 매일 27홀 */
    kota_nexus: {
      country: 'malaysia',
      title: '말레이시아 코타키나발루 넥서스리조트 가남부나이CC',
      notice: '※ ' + todayMd() + ' 기준 실시간 항공요금 적용 일정표입니다. 실시간 항공 좌석 및 환율 변동에 따라 여행요금이 변경될 수 있습니다.',
      recipient: '○○○ 고객님',
      sender: '',
      pax: 2,
      price: '1인 145만원 / 현금 기준 (오션파노라마 프리미어)',
      start: '2027-02-09',
      nights: 4,
      redeye: true,
      noFlight: false,
      fltIn: { airline: '제주항공', route: 'ICN-BKI', dep: '19:50', arr: '00:30', no: '', next: true },
      fltOut: { airline: '제주항공', route: 'BKI-ICN', dep: '01:30', arr: '07:40', no: '', next: false },
      includes: [
        '· 제주항공 왕복 항공요금 (1인 위탁 수하물 15kg)',
        '· 여행자보험',
        '· 넥서스 리조트 가남부나이 (5성급) 2인 1실 — 오션파노라마 프리미어 업그레이드 객실',
        '  (일반 오션디럭스 선택 시 3박 8만원 / 4박 10.7만원 할인)',
        '· 그린피 + 전동카트 매일 27홀 × 4일',
        '· 리조트 조식, 리조트 석식',
        '· 말레이시아 관광세 포함'
      ].join('\n'),
      excludes: [
        '· 공항 미팅·샌딩 비용: 1인 $50',
        '· 일정 내 클럽하우스 중식'
      ].join('\n'),
      booking: BOOKING_DEFAULT,
      features: [
        '· 5성급 넥서스 리조트 오션파노라마 프리미어 객실 무료 업그레이드 기준',
        '· 가남부나이CC 매일 27홀 여유로운 노캐디(카트) 라운드',
        '· 마지막 날 체크아웃 후 KK스타라운지 무료 이용 (짐 보관, 컵라면·스낵·음료 제공)'
      ].join('\n'),
      meeting: '코타키나발루 국제공항 도착 출구 피켓 미팅 후 리조트 이동 (약 40분 소요)',
      hotel: '넥서스 리조트 & 스파 가람부나이 (Nexus Resort & Spa Karambunai, Kota Kinabalu)',
      footnote: '',
      days: [
        {
          region: '인천\n코타키나발루', time: '19:50\n00:30', group: false,
          schedule: ['인천 출발 (개별 수속)',
            '코타키나발루 도착 후 기사 미팅 · 리조트 이동 (약 40분)',
            '체크인 및 휴식',
            'HOTEL : 넥서스 리조트 (5성급)'].join('\n'),
          meals: ''
        },
        {
          region: '코타키나발루', time: '전 일', group: false,
          schedule: ['리조트 조식 후',
            '가남부나이CC 27홀 라운드',
            '라운드 후 자유시간 · 리조트 석식',
            'HOTEL : 넥서스 리조트 (5성급)'].join('\n'),
          meals: ['조: 리조트식', '중: 불포함', '석: 리조트식'].join('\n')
        },
        {
          region: '코타키나발루', time: '전 일', group: true,
          schedule: ['리조트 조식 후',
            '가남부나이CC 27홀 라운드',
            '라운드 후 자유시간 · 리조트 석식',
            'HOTEL : 넥서스 리조트 (5성급)'].join('\n'),
          meals: ['조: 리조트식', '중: 불포함', '석: 리조트식'].join('\n')
        },
        { region: '코타키나발루', time: '전 일', group: true, schedule: '', meals: '' },
        {
          region: '코타키나발루', time: '전 일', group: false,
          schedule: ['리조트 조식 후 체크아웃 (12:00)',
            '가남부나이CC 27홀 라운드',
            '체크아웃 후 시내 KK스타라운지 이동 (짐 보관 · 스낵·음료 무료)',
            '시내 자유시간 후 공항 이동'].join('\n'),
          meals: ['조: 리조트식', '중: 불포함', '석: 불포함'].join('\n')
        },
        {
          region: '코타키나발루\n인천', time: '01:30\n07:40', group: false,
          schedule: ['코타키나발루 국제공항 출발',
            '인천 국제공항 도착'].join('\n'),
          meals: ''
        }
      ]
    },

    /* 태국 아유타야 5색 3박 5일 — 항공 제외, 매일 36홀 */
    ayutthaya: {
      country: 'thailand',
      title: '태국 아유타야 5색 골프 일정표',
      notice: '※ ' + todayMd() + ' 기준 일정표이며, 항공권은 별도(고객님 직접 구매)입니다. 주말·태국 공휴일 라운드 시 1박당 4만원 추가됩니다.',
      recipient: '○○○ 고객님',
      sender: '',
      pax: 4,
      price: '1인 51만원 / 주중·항공 별도 (현금 기준)',
      start: '2027-01-19',
      nights: 3,
      redeye: true,
      noFlight: true,
      fltIn: { airline: '제주항공', route: 'ICN-BKK', dep: '', arr: '', no: '', next: false },
      fltOut: { airline: '제주항공', route: 'BKK-ICN', dep: '', arr: '', no: '', next: false },
      includes: [
        '· 여행자보험',
        '· 칸타리 호텔 아유타야 (4성급) 2인 1실',
        '· 그린피 매일 36홀 (아유타야·노턴랑싯·방사이·왕노이·라차캄CC 중 라운드)',
        '· 전 일정 식사 (조식 호텔식, 중식 클럽하우스, 석식 시내 한식당)',
        '· 호텔 - 골프장 간 이동 차량비'
      ].join('\n'),
      excludes: [
        '· 왕복 항공권 (별도)',
        '· 공항 미팅·샌딩 비용: 1인 $50 (4인 이상 이동 기준)',
        '· 1인 18홀 캐디피 400바트 / 캐디팁 400바트~',
        '· 전동카트 (18홀): 아유타야·노턴랑싯 600바트 / 방사이 700바트 / 라차캄 800바트 / 왕노이 900바트'
      ].join('\n'),
      booking: BOOKING_DEFAULT,
      features: [
        '· 방콕 공항 - 아유타야 이동거리 약 1시간으로 빠른 접근성',
        '· 유네스코 세계문화유산 도시 아유타야의 다채로운 5색 골프장 (이동거리 20~40분)',
        '· 4성급 칸타리 호텔 숙박 — 석식 한식당 도보 10~15분(셔틀 21시까지 운행)',
        '· 노옵션 · 노쇼핑 상품으로 자유롭고 편안한 저녁 시간'
      ].join('\n'),
      meeting: '방콕 수완나품 공항 도착 출구 피켓 가이드 미팅 후 아유타야 호텔 이동 (약 1시간 10분 소요)',
      hotel: '칸타리 호텔 아유타야 (Kantary Hotel Ayutthaya) — 168 Moo 1, Rojana Rd, Thanu, Uthai, Phra Nakhon Si Ayutthaya 13000',
      footnote: '',
      days: [
        {
          region: '인천\n방콕\n아유타야', time: '', group: false,
          schedule: ['인천 국제공항 출발 (개별 수속)',
            '방콕 수완나품 공항 도착 후 피켓 미팅 · 아유타야 이동 (약 1시간 10분)',
            '석식 후 호텔 체크인 및 휴식',
            'HOTEL : 칸타리 호텔 아유타야 (4성급)'].join('\n'),
          meals: '석: 한식'
        },
        {
          region: '아유타야', time: '전 일', group: false,
          schedule: ['호텔 조식 후 골프장 이동',
            '● 아유타야·노턴랑싯·방사이·왕노이·라차캄CC 중 36홀 라운드',
            '시내 한식당 석식 후 호텔 복귀 휴식',
            'HOTEL : 칸타리 호텔 아유타야 (4성급)'].join('\n'),
          meals: ['조: 호텔식', '중: 클럽하우스', '석: 한식'].join('\n')
        },
        {
          region: '아유타야', time: '전 일', group: false,
          schedule: ['호텔 조식 후 골프장 이동',
            '● 아유타야·노턴랑싯·방사이·왕노이·라차캄CC 중 36홀 라운드',
            '시내 한식당 석식 후 호텔 복귀 휴식',
            'HOTEL : 칸타리 호텔 아유타야 (4성급)'].join('\n'),
          meals: ['조: 호텔식', '중: 클럽하우스', '석: 한식'].join('\n')
        },
        {
          region: '아유타야\n방콕', time: '전 일', group: false,
          schedule: ['호텔 조식 후 체크아웃 · 골프장 이동',
            '● 아유타야·노턴랑싯·방사이·왕노이·라차캄CC 중 36홀 라운드',
            '석식 후 방콕 공항 이동'].join('\n'),
          meals: ['조: 호텔식', '중: 클럽하우스', '석: 한식'].join('\n')
        },
        {
          region: '방콕\n인천', time: '', group: false,
          schedule: ['방콕 수완나품 공항 출발',
            '인천 국제공항 도착'].join('\n'),
          meals: ''
        }
      ]
    },

    /* 태국 파타야 실속 5박 7일 — 항공 별도 / 4성급 에이원 호텔 / 7색 순환 (2026-12-15) */
    pattaya_value: {
      country: 'thailand',
      title: '태국 파타야 실속 골프 일정표 (에이원뉴윙)',
      notice: '※ ' + todayMd() + ' 기준 일정표이며, 항공권은 별도(고객님 직접 구매)입니다. 주중·주말에 따라 배정 골프장이 달라질 수 있습니다.',
      recipient: '○○○ 고객님',
      sender: '',
      pax: 4,
      price: '1인 80만원 / 항공 별도 (현금 기준, 싱글룸 5박 25만원 추가)',
      start: '2026-12-10',
      nights: 5,
      redeye: true,
      noFlight: false,
      fltIn: { airline: '', route: 'TAE-BKK', dep: '21:25', arr: '01:30', no: '', next: true },
      fltOut: { airline: '', route: 'BKK-TAE', dep: '02:30', arr: '09:40', no: '', next: false },
      includes: [
        '· 한국인 직원 호텔 상주 안내',
        '· 여행자보험',
        '· 에이원 뉴윙(블루캐빈) 또는 동급 2인 1실 (4성급 수준)',
        '· 1일 18홀 그린피 × 5일 (방프라·그린우드·피닉스·파타야·이스턴스타·카오키여우·부라파CC 중)',
        '· 식사: 조식 (호텔식)'
      ].join('\n'),
      excludes: [
        '· 클럽하우스 중식, 자유석식',
        '· 미팅·샌딩 비용: 1인 $60 (4인 이상 동일 이동 기준)',
        '· 1인 18홀 캐디피 400~500바트 · 캐디팁 400바트 · 카트 600~900바트',
        '· [선택 추가] 치찬·시암(올드 제외) 1회 12만원 / 시암 올드 15만원 / 람차방 8만원'
      ].join('\n'),
      booking: BOOKING_DEFAULT,
      features: [
        '· 파타야 시내 접근성 좋은 4성급 에이원 호텔 숙박',
        '· 실속 있는 7개 인기 골프장 순환 라운드 (원하는 명문 코스 추가 선택 가능)',
        '· 한국인 직원 상주 안내로 편안한 자유 일정'
      ].join('\n'),
      meeting: '방콕 수완나품 공항 도착 출구 피켓 가이드 미팅 후 파타야 호텔 이동 (약 90분 소요)',
      hotel: '파타야 에이원 뉴윙(블루캐빈) 호텔 (A-One New Wing Hotel Pattaya)',
      footnote: '',
      days: [
        {
          region: '대구\n방콕\n파타야', time: '21:25\n01:30', group: false,
          schedule: ['대구 출발',
            '방콕 도착 후 피켓 미팅 · 파타야 호텔 이동 (약 90분)',
            '호텔 체크인 및 휴식',
            'HOTEL : 에이원 뉴윙(블루캐빈) 또는 동급 (4성급)'].join('\n'),
          meals: ''
        },
        {
          region: '파타야', time: '전 일', group: false,
          schedule: ['호텔 조식 후 골프장 이동',
            '● 방프라·그린우드·피닉스·파타야·이스턴스타·카오키여우·부라파CC 중 18홀',
            '자유 석식 및 자유시간',
            'HOTEL : 에이원 뉴윙(블루캐빈) 또는 동급 (4성급)'].join('\n'),
          meals: ['조: 호텔식', '중: 불포함', '석: 불포함'].join('\n')
        },
        {
          region: '파타야', time: '전 일', group: true,
          schedule: ['호텔 조식 후 골프장 이동',
            '● 방프라·그린우드·피닉스·파타야·이스턴스타·카오키여우·부라파CC 중 18홀',
            '자유 석식 및 자유시간',
            'HOTEL : 에이원 뉴윙(블루캐빈) 또는 동급 (4성급)'].join('\n'),
          meals: ['조: 호텔식', '중: 불포함', '석: 불포함'].join('\n')
        },
        { region: '파타야', time: '전 일', group: true, schedule: '', meals: '' },
        { region: '파타야', time: '전 일', group: true, schedule: '', meals: '' },
        {
          region: '파타야\n방콕', time: '전 일', group: false,
          schedule: ['호텔 조식 후 체크아웃 · 골프장 이동',
            '● 방프라·그린우드·피닉스·파타야·이스턴스타·카오키여우·부라파CC 중 18홀',
            '석식 후 방콕 공항 이동'].join('\n'),
          meals: ['조: 호텔식', '중: 불포함', '석: 불포함'].join('\n')
        },
        {
          region: '방콕\n대구', time: '02:30\n09:40', group: false,
          schedule: ['방콕 출발',
            '대구 도착'].join('\n'),
          meals: ''
        }
      ]
    },

    /* 태국 파타야 품격 4박 5일 — 타이항공 발권 / 5성급 미트비치 / 명문 3색 (2026-12-15) */
    pattaya_prestige: {
      country: 'thailand',
      title: '태국 파타야 품격 골프 일정표 (미트비치 5성급)',
      notice: '※ ' + todayMd() + ' 기준 실시간 항공요금 적용 일정표입니다. 최저가 항공(바로 발권) 기준이며, 항공 좌석에 따라 요금이 변동될 수 있습니다.',
      recipient: '○○○ 고객님',
      sender: '',
      pax: 4,
      price: '1인 179만원 / 카드 기준 (현금 별도 문의)',
      start: '2027-02-09',
      nights: 4,
      redeye: false,
      noFlight: false,
      fltIn: { airline: '타이항공', route: 'ICN-BKK', dep: '17:00', arr: '20:55', no: '', next: false },
      fltOut: { airline: '타이항공', route: 'BKK-ICN', dep: '08:00', arr: '15:25', no: '', next: false },
      includes: [
        '· TG 타이항공 왕복 (수하물 골프백 포함 23kg 이내 + 기내 7kg)',
        '· 한국인 직원 호텔 상주 안내 · 여행자보험',
        '· 미트비치 호텔 또는 동급 2인 1실 (5성급 수준)',
        '· 1일 18홀 그린피 + 카트 × 3일 (시암(올드 제외), 치찬, 람차방CC)',
        '· 식사: 조식 (호텔식), 석식 3회 포함'
      ].join('\n'),
      excludes: [
        '· 클럽하우스 중식, 자유석식(1회)',
        '· 미팅·샌딩 비용: 1인 $60 (4인 이상 동일 이동 기준)',
        '· 1인 18홀 캐디피 500바트 · 캐디팁 500바트'
      ].join('\n'),
      booking: BOOKING_DEFAULT,
      features: [
        '· 파타야 5성급 미트비치 호텔 품격 숙박 및 석식 3회 포함',
        '· 파타야 최고 명문 3색 골프장 (치찬·시암·람차방CC) 카트 포함 라운드',
        '· 타이항공 23kg 넉넉한 골프백 무료 수하물'
      ].join('\n'),
      meeting: '방콕 수완나품 공항 도착 출구 피켓 가이드 미팅 후 파타야 호텔 이동 (약 90분 소요)',
      hotel: '파타야 미트비치 호텔 (Mytt Beach Hotel Pattaya)',
      footnote: '',
      days: [
        {
          region: '인천\n방콕\n파타야', time: '17:00\n20:55', group: false,
          schedule: ['인천 출발',
            '방콕 도착 후 피켓 미팅 · 파타야 호텔 이동 (약 90분)',
            '호텔 체크인 및 휴식',
            'HOTEL : 미트비치 호텔 또는 동급 (5성급)'].join('\n'),
          meals: '석: 기내식'
        },
        {
          region: '파타야', time: '전 일', group: false,
          schedule: ['호텔 조식 후 골프장 이동',
            '● 치찬 · 시암 · 람차방CC 중 18홀 (카트 포함)',
            '석식 후 자유시간',
            'HOTEL : 미트비치 호텔 또는 동급 (5성급)'].join('\n'),
          meals: ['조: 호텔식', '중: 불포함', '석: 포함'].join('\n')
        },
        {
          region: '파타야', time: '전 일', group: false,
          schedule: ['호텔 조식 후 골프장 이동',
            '● 치찬 · 시암 · 람차방CC 중 18홀 (카트 포함)',
            '석식 후 자유시간',
            'HOTEL : 미트비치 호텔 또는 동급 (5성급)'].join('\n'),
          meals: ['조: 호텔식', '중: 불포함', '석: 포함'].join('\n')
        },
        {
          region: '파타야\n방콕', time: '전 일', group: false,
          schedule: ['호텔 조식 후 골프장 이동',
            '● 치찬 · 시암 · 람차방CC 중 18홀 (카트 포함)',
            '석식 후 자유시간 및 정비',
            'HOTEL : 미트비치 호텔 또는 동급 (5성급)'].join('\n'),
          meals: ['조: 호텔식', '중: 불포함', '석: 포함'].join('\n')
        },
        {
          region: '방콕\n인천', time: '08:00\n15:25', group: false,
          schedule: ['이른 체크아웃 후 방콕 공항 이동 (04:00~04:30)',
            '방콕 출발',
            '인천 도착'].join('\n'),
          meals: ['조: 불포함', '중: 기내식'].join('\n')
        }
      ]
    }
  };

  /* ----------------------------------------------------------------
     상태
     ---------------------------------------------------------------- */
  var state = null;
  var openSet = {};
  var renderTimer = null;
  var saveTimer = null;
  var busy = false;

  function $(id) { return document.getElementById(id); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function blankDay() { return { region: '', time: '', group: false, schedule: '', meals: '' }; }

  function blankState() {
    var today = new Date();
    return {
      title: '', notice: '', recipient: '', sender: '', pax: 2, price: '',
      start: iso(addDays(today, 21)), nights: 4, redeye: true, noFlight: false,
      fltIn: { airline: '제주항공', route: '', dep: '', arr: '', no: '', next: false },
      fltOut: { airline: '제주항공', route: '', dep: '', arr: '', no: '', next: false },
      includes: '', excludes: '', booking: BOOKING_DEFAULT, features: '', meeting: '', hotel: '', footnote: '',
      days: [blankDay(), blankDay(), blankDay(), blankDay(), blankDay()]
    };
  }

  /* ----------------------------------------------------------------
     날짜 유틸
     ---------------------------------------------------------------- */
  function parseDate(v) {
    if (!v) return new Date();
    var p = String(v).split('-');
    var y = +p[0], m = +p[1], d = +p[2];
    if (!(y >= 1990 && y <= 2100) || !(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return new Date();
    return new Date(y, m - 1, d);
  }
  function addDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }

  /* 사용자가 아무렇게나 쳐도 날짜로 읽는다 — 2027-01-20 / 20270120 / 2027.01.20 / 2027/1/20 / 270120 / 27.1.20 */
  function looseDate(v) {
    var s = String(v == null ? '' : v).replace(/\s+/g, '');
    if (!s) return '';
    var y, m, d, p;
    p = s.match(/^(\d{2,4})[-.\/년](\d{1,2})[-.\/월](\d{1,2})일?$/);
    if (p) {
      y = +p[1]; m = +p[2]; d = +p[3];
      if (y < 100) y += 2000;
    } else if (/^\d{8}$/.test(s)) {
      y = +s.slice(0, 4); m = +s.slice(4, 6); d = +s.slice(6, 8);
    } else if (/^\d{6}$/.test(s)) {
      y = 2000 + (+s.slice(0, 2)); m = +s.slice(2, 4); d = +s.slice(4, 6);
    } else {
      return '';
    }
    if (!(y >= 1990 && y <= 2100) || !(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return '';
    var dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return '';
    return iso(dt);
  }
  function iso(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()); }
  function md(d) { return (d.getMonth() + 1) + '/' + d.getDate(); }
  function mdw(d) { return md(d) + '(' + WD[d.getDay()] + ')'; }
  /* 항공스케줄용 — 01/10(일) 처럼 두 자리로 */
  function mdwP(d) { return pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + '(' + WD[d.getDay()] + ')'; }
  function diffDays(a, b) {
    var ms = new Date(b.getFullYear(), b.getMonth(), b.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate());
    return Math.round(ms / 86400000);
  }
  function endDate() { return addDays(parseDate(state.start), state.nights + (state.redeye ? 1 : 0)); }
  function dayCount() { return state.nights + (state.redeye ? 1 : 0) + 1; }
  function periodText() { return state.nights + '박 ' + dayCount() + '일'; }  function rangeText() {
    var a = parseDate(state.start), b = endDate();
    var left = ymd(a) + '(' + WD[a.getDay()] + ')';
    var right = (a.getFullYear() === b.getFullYear() ? pad(b.getMonth() + 1) + '.' + pad(b.getDate()) : ymd(b)) + '(' + WD[b.getDay()] + ')';
    return left + ' ~ ' + right;
  }

  /* ----------------------------------------------------------------
     귀국 방식 — 당일 귀국 / 밤비행 귀국
     · 당일 귀국(redeye=false): 3박 → 4일, 귀국일 = 출발일 + 3일 (일본·중국)
     · 밤비행 귀국(redeye=true): 3박 → 5일, 귀국일 = 출발일 + 4일 (동남아)
     ---------------------------------------------------------------- */
  function syncReturnModeUI() {
    var same = !state.redeye;
    var a = $('fRmodeSame'), n = $('fRmodeNight'), hint = $('rmodeHint');
    if (!a || !n || !hint) return;
    a.checked = same;
    n.checked = !same;
    Array.prototype.forEach.call(document.querySelectorAll('#fReturnMode .rmode__b'), function (b) {
      var on = (b.getAttribute('data-mode') === 'same') === same;
      b.classList.toggle('is-on', on);
    });
    var s = parseDate(state.start), e = endDate();
    hint.innerHTML = '지금 <b>' + periodText() + '</b> · ' + ymd(s) + '(' + WD[s.getDay()] + ') → ' +
      mdw(e) + ' 귀국 — 박수는 그대로 두고 위 버튼만 바꾸면 기간이 하루 달라집니다.';
  }

  function setReturnMode(night) {
    night = !!night;
    if (!!state.redeye === night) { syncReturnModeUI(); return; }
    state.redeye = night;
    $('fEnd').value = iso(endDate());
    fitDays();
    applyFlightTimes();
    renderDayList();
    renderSheet();
    save();
    toast((night ? '밤비행 귀국' : '당일 귀국') + ' — ' + periodText() + ' 기준으로 계산했습니다.', 'ok');
  }

  /* ----------------------------------------------------------------
     HTML 유틸
     ---------------------------------------------------------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function br(s) { return esc(s).replace(/\r?\n/g, '<br>'); }
  function fmtTime(v) {
    var t = String(v || '').trim();
    if (!t) return '';
    var d = t.replace(/\D/g, '');
    if (t.indexOf(':') > -1) return t;
    if (d.length === 4) return d.slice(0, 2) + ':' + d.slice(2);
    if (d.length === 3) return '0' + d.charAt(0) + ':' + d.slice(1);
    return t;
  }

  /* 지역 — 「인천 / 방콕 / 나콘파톰」 또는 줄바꿈 모두 여러 줄로 */
  function regionHTML(v) {
    return String(v == null ? '' : v).split(/[\/\n]/).map(function (t) { return esc(t.trim()); })
      .filter(Boolean).join('<br>');
  }
  /* 지역값을 한 줄로 — 카톡 텍스트·제목·미리보기 요약용 */
  function regionLine(v) {
    return String(v == null ? '' : v).split(/[\/\n]/).map(function (t) { return t.trim(); })
      .filter(Boolean).join(' / ');
  }

  /* ----------------------------------------------------------------
     오른쪽 미리보기 직접 편집 — 공통
     ---------------------------------------------------------------- */
  var ED = ' contenteditable="true" spellcheck="false"';
  var SINGLE_LINE = { title: 1, notice: 1, recipient: 1, sender: 1, price: 1, pax: 1, hotel: 1 };
  var FIELD_INPUT = {
    title: 'fTitle', notice: 'fNotice', recipient: 'fRecipient', sender: 'fSender',
    price: 'fPrice', pax: 'fPax', includes: 'fIncludes', excludes: 'fExcludes', booking: 'fBooking',
    features: 'fFeatures', meeting: 'fMeeting', hotel: 'fHotel', footnote: 'fFoot'
  };

  function phAttr(ph) { return ph ? ' data-ph="' + esc(ph) + '"' : ''; }
  function edSpan(key, html, cls, ph) {
    return '<span class="ed' + (cls ? ' ' + cls : '') + '" data-edit="' + key + '"' + phAttr(ph) + ED + '>' + html + '</span>';
  }
  function tdEdit(key, html, cls, ph) {
    return '<td class="' + cls + '" data-edit="' + key + '"' + phAttr(ph) + ED + '>' + html + '</td>';
  }
  function dayEd(i, k, html, cls) {
    return '<td class="' + cls + '" data-edit="day" data-i="' + i + '" data-k="' + k + '"' + ED + '>' + html + '</td>';
  }
  /* 항공스케줄 칸 안에서 바로 고치는 조각 — 노선·항공사·편명·출발·도착 */
  function fltSpan(legName, k, html, cls, ph) {
    return '<span class="ed' + (cls ? ' ' + cls : '') + '" data-edit="flt" data-leg="' + legName +
      '" data-k="' + k + '"' + phAttr(ph) + ED + '>' + html + '</span>';
  }
  function legOf(legName) { return legName === 'out' ? state.fltOut : state.fltIn; }

  /* 노선 정리 — ICN-BKK 처럼 세 글자-세 글자 (치는 중인 값도 받는다) */
  function planeRoute(v) {
    var s = String(v == null ? '' : v).toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 9);
    return s;
  }
  function routeParts(v) {
    var m = /^([A-Z]{3})-([A-Z]{3})$/.exec(planeRoute(v));
    return m ? { from: m[1], to: m[2] } : null;
  }
  /* IN 노선을 고쳤을 때 — 완성된 「AAA-BBB」면 OUT을 「BBB-AAA」으로 뒤집어 넣는다.
     OUT은 사용자가 직접 고칠 수 있고, IN을 다시 고치기 전에는OUT을 건드리지 않는다. */
  function flipOutRoute() {
    var p = routeParts(state.fltIn && state.fltIn.route);
    if (!p) return false;
    var want = p.to + '-' + p.from;
    if (state.fltOut.route === want) return false;
    state.fltOut.route = want;
    var el = document.querySelector('#sheet [data-edit="flt"][data-leg="out"][data-k="route"]');
    if (el && document.activeElement !== el) el.textContent = want;
    var inp = $('fOutRoute');
    if (inp) inp.value = want;
    return true;
  }

  /* IN 항공사를 고쳤을 때 — OUT 항공사가 아직 IN을 따라오는 상태(비었거나 같은 값)면 같이 바뀐다.
     사용자가 OUT을 다른 항공사로 직접 골랐으면 그대로 둔다 (노선 뒤집기와 같은 규칙). */
  function followOutAirline(prevIn) {
    var now = String((state.fltIn && state.fltIn.airline) || '').replace(/\s+/g, ' ').trim();
    var out = String((state.fltOut && state.fltOut.airline) || '').replace(/\s+/g, ' ').trim();
    var prev = String(prevIn == null ? '' : prevIn).replace(/\s+/g, ' ').trim();
    if (out === now) return false;
    if (out && out !== prev) return false;   /* OUT을 직접 지정한 상태 — 건드리지 않는다 */
    state.fltOut.airline = now;
    var el = document.querySelector('#sheet [data-edit="flt"][data-leg="out"][data-k="airline"]');
    if (el && document.activeElement !== el) el.textContent = now;
    syncAirlineUI();
    return true;
  }

  /* ----------------------------------------------------------------
     출발지 연동 — 항공 노선 3레터 코드(ICN ↔ PUS …)나 1일차 지역 첫 줄을 바꾸면
     일정표 전체의 출발·귀국 도시(1일차 지역·일정, 마지막 날 지역·일정)와 항공 노선이
     함께 바뀐다. 예: ICN-CAN → PUS-CAN 이면 OUT 은 CAN-PUS, 첫날 「부산 출발」,
     마지막 날 「부산 도착」 으로 자동 전환.
     ---------------------------------------------------------------- */
  var ORIGIN_AIRPORTS = [
    { code: 'ICN', city: '인천', roots: ['인천'], aliases: ['인천', '인천공항', '인천국제공항'] },
    { code: 'PUS', city: '부산', roots: ['부산', '김해'], aliases: ['부산', '부산공항', '부산국제공항', '김해', '김해공항', '김해국제공항'] },
    { code: 'GMP', city: '김포', roots: ['김포'], aliases: ['김포', '김포공항', '김포국제공항'] },
    { code: 'TAE', city: '대구', roots: ['대구'], aliases: ['대구', '대구공항', '대구국제공항'] },
    { code: 'CJJ', city: '청주', roots: ['청주'], aliases: ['청주', '청주공항', '청주국제공항'] },
    { code: 'MWX', city: '무안', roots: ['무안'], aliases: ['무안', '무안공항', '무안국제공항'] },
    { code: 'CJU', city: '제주', roots: ['제주'], aliases: ['제주', '제주공항', '제주국제공항'] }
  ];

  function originByCode(code) {
    var c = String(code || '').toUpperCase();
    for (var i = 0; i < ORIGIN_AIRPORTS.length; i++) if (ORIGIN_AIRPORTS[i].code === c) return ORIGIN_AIRPORTS[i];
    return null;
  }
  function originByText(text) {
    var s = String(text == null ? '' : text).replace(/\s+/g, '');
    if (!s) return null;
    for (var i = 0; i < ORIGIN_AIRPORTS.length; i++) {
      var ap = ORIGIN_AIRPORTS[i];
      if (ap.city === s || ap.aliases.indexOf(s) >= 0) return ap;
    }
    return null;
  }
  /* 지역 칸은 「인천\n방콕」 줄바꿈과 「인천 / 방콕」 슬래시를 모두 쓴다 */
  function originFromRegion(v, which) {
    var parts = String(v == null ? '' : v).split(/(\r?\n|\/)/);
    var idxs = [];
    for (var i = 0; i < parts.length; i += 2) if (parts[i] && parts[i].trim()) idxs.push(i);
    if (!idxs.length) return null;
    var idx = which === 'last' ? idxs[idxs.length - 1] : idxs[0];
    return originByText(parts[idx].trim());
  }
  /* 노선 IN 은 앞 코드가 출발지, OUT 은 뒤 코드가 귀국(출발지) */
  function originFromRoute(legName, route) {
    var p = routeParts(route);
    if (!p) return null;
    var a = originByCode(p.from), b = originByCode(p.to);
    if (legName === 'in') return a || b;
    return b || a;
  }
  function originFromSchedule(schedule) {
    var lines = String(schedule == null ? '' : schedule).split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var m = /^([가-힣]+)\s*(?:국제공항|공항)?\s*(?:출발|도착)/.exec(stripLeadTime(stripLeadNo(lines[i])).trim());
      if (!m) continue;
      var ap = originByText(m[1]);
      if (ap) return ap;
    }
    return null;
  }
  /* 지금 일정표의 출발지 — 1일차 지역 첫 줄을 먼저 보고, 없으면 도착 쪽에서 찾는다 */
  function detectOrigin(st) {
    if (!st || !st.days || !st.days.length) return null;
    var a = originFromRegion(st.days[0].region, 'first');
    if (a) return a;
    return detectOriginFromArrival(st);
  }
  /* 바뀌기 전 출발지 — 마지막 날 지역 끝 줄·도착 줄, 항공 노선의 국내 공항 코드 순 */
  function detectOriginFromArrival(st) {
    if (!st) return null;
    var days = st.days || [], a = null;
    if (days.length > 1) {
      var last = days[days.length - 1];
      a = originFromRegion(last.region, 'last');
      if (a) return a;
      a = originFromSchedule(last.schedule);
      if (a) return a;
    }
    a = originFromRoute('in', st.fltIn && st.fltIn.route);
    if (a) return a;
    a = originFromRoute('out', st.fltOut && st.fltOut.route);
    return a;
  }

  /* 출발도시 이름 치환 — 「인천국제공항」·「인천 공항」·「인천 출발」·「인천 도착」처럼
     출발지로 쓰인 말만 바꾸고 「제주항공」 같은 다른 낱말은 건드리지 않는다 */
  function swapOriginText(text, oldAp, newAp) {
    var s = String(text == null ? '' : text);
    if (!s || !oldAp || !newAp || oldAp.code === newAp.code) return s;
    var roots = oldAp.roots.slice().sort(function (a, b) { return b.length - a.length; });
    var re = new RegExp('(^|[^가-힣])(' + roots.join('|') + ')(?=[ \t]*(?:국제공항|공항|출발|도착)|[^가-힣]|$)', 'g');
    return s.replace(re, function (m, p1) { return p1 + newAp.city; });
  }
  function swapRegionOriginLine(v, which, oldAp, newAp) {
    var raw = String(v == null ? '' : v);
    if (!raw) return raw;
    var parts = raw.split(/(\r?\n|\/)/);
    var idxs = [];
    for (var i = 0; i < parts.length; i += 2) if (parts[i] && parts[i].trim()) idxs.push(i);
    if (!idxs.length) return raw;
    var idx = which === 'last' ? idxs[idxs.length - 1] : idxs[0];
    var token = parts[idx].trim();
    var ap = originByText(token);
    if (ap && ap.code === oldAp.code) parts[idx] = parts[idx].replace(token, newAp.city);
    else parts[idx] = swapOriginText(parts[idx], oldAp, newAp);
    return parts.join('');
  }
  function swapRouteCode(route, oldCode, newCode) {
    var s = String(route == null ? '' : route);
    if (!s) return s;
    return s.split('-').map(function (seg) { return seg === oldCode ? newCode : seg; }).join('-');
  }

  function switchOrigin(oldAp, newAp) {
    if (!state || !oldAp || !newAp || oldAp.code === newAp.code) return false;
    var changed = false;
    ['fltIn', 'fltOut'].forEach(function (k) {
      var lg = state[k];
      if (!lg) return;
      var r = swapRouteCode(lg.route, oldAp.code, newAp.code);
      if (r !== lg.route) { lg.route = r; changed = true; }
    });
    var days = state.days || [];
    if (days.length) {
      var first = days[0], last = days[days.length - 1];
      var r1 = swapRegionOriginLine(first.region, 'first', oldAp, newAp);
      if (r1 !== first.region) { first.region = r1; changed = true; }
      var r2 = swapRegionOriginLine(last.region, 'last', oldAp, newAp);
      if (r2 !== last.region) { last.region = r2; changed = true; }
      days.forEach(function (d) {
        var sc = swapOriginText(d.schedule, oldAp, newAp);
        if (sc !== d.schedule) { d.schedule = sc; changed = true; }
      });
    }
    /* 회의·특징·포함사항·제목 등 다른 글 칸에도 출발 공항 표현이 있으면 함께 바꾼다 */
    ['title', 'notice', 'includes', 'excludes', 'features', 'booking', 'hotel', 'footnote', 'meeting'].forEach(function (k) {
      if (typeof state[k] !== 'string') return;
      var v = swapOriginText(state[k], oldAp, newAp);
      if (v !== state[k]) { state[k] = v; changed = true; }
    });
    if (changed) toast('출발지 ' + oldAp.city + ' → ' + newAp.city + ' 자동 변경 (일정·항공 노선 반영)', 'ok');
    return changed;
  }

  /* 1일차 지역 첫 줄이 알려진 출발 도시로 바뀌었을 때 — 도착 쪽에 남아 있는 이전 도시와 비교 */
  function maybeSwitchOriginFromRegion() {
    if (!state || !state.days || !state.days.length) return false;
    var newAp = originFromRegion(state.days[0].region, 'first');
    if (!newAp) return false;
    var oldAp = detectOriginFromArrival(state);
    if (!oldAp || oldAp.code === newAp.code) return false;
    return switchOrigin(oldAp, newAp);
  }

  /* 출발지가 바뀐 뒤 왼쪽 입력칸·오른쪽 미리보기를 함께 맞춘다.
     sheetMode: 'keep'=미리보기 초점 유지 재그림 / 'full'=전체 재그림 / 'left'=왼쪽 입력 중(미리보기 예약 재그림) */
  function refreshOriginUI(sheetMode) {
    if (!state) return;
    var fi = $('fInRoute');
    if (fi && document.activeElement !== fi) fi.value = (state.fltIn && state.fltIn.route) || '';
    var fo = $('fOutRoute');
    if (fo && document.activeElement !== fo) fo.value = (state.fltOut && state.fltOut.route) || '';
    (state.days || []).forEach(function (d, i) {
      ['region', 'schedule'].forEach(function (k) {
        var ta = document.querySelector('#dayList textarea[data-k="' + k + '"][data-i="' + i + '"]');
        if (ta && document.activeElement !== ta) ta.value = d[k] || '';
      });
      var card = document.querySelector('#dayList .day[data-i="' + i + '"]');
      if (card) {
        var snip = card.querySelector('.day__snip');
        if (snip) snip.textContent = snippetOf(d);
      }
    });
    if (sheetMode === 'keep') rerenderKeepFocus();
    else if (sheetMode === 'full') renderSheet();
    else scheduleRender();
    scheduleSave();
  }

  /* ----------------------------------------------------------------
     1일차·마지막 날 「출발 / 도착」 줄에 항공 시간 연동
     ---------------------------------------------------------------- */
  /* 「인천 출발」 · 「방콕 도착」 · 「인천 출발 — 개별 수속」 같은 줄만 잡는다.
     「호텔 도착 후 휴식」처럼 뒤에 말이 더 붙은 줄은 잡지 않는다. */
  var FLIGHT_LINE = /^([가-힣A-Za-z0-9]+)\s*(출발|도착)\s*(?:[\u2014\u2013\-:~].*)?$/;

  function stripLeadTime(line) {
    return String(line == null ? '' : line).replace(/^\s*\d{1,2}:\d{2}\s*/, '');
  }

  /* 편명 정리 — 항공편명은 영문·숫자만 쓴다.
     한글 자판이 켜진 채로 «C»를 누르면 «ㅊ»이 들어오므로(7ㅊ2203),
     그 자리의 두벌식 자판 글자로 되돌린다(ㅊ→c). 7ㅊ2203 → 7C2203 */
  var HANGUL_KEY = {
    /* 초성 */
    '\u1100': 'r', '\u1101': 'r', '\u1102': 's', '\u1103': 'e', '\u1104': 'e', '\u1105': 'f',
    '\u1106': 'a', '\u1107': 'q', '\u1108': 'q', '\u1109': 't', '\u110a': 't', '\u110b': 'd',
    '\u110c': 'w', '\u110d': 'w', '\u110e': 'c', '\u110f': 'z', '\u1110': 'x', '\u1111': 'v', '\u1112': 'g',
    /* 중성 */
    '\u1161': 'k', '\u1162': 'o', '\u1163': 'i', '\u1164': 'o', '\u1165': 'j', '\u1166': 'p',
    '\u1167': 'u', '\u1168': 'p', '\u1169': 'h', '\u116a': 'hk', '\u116b': 'ho', '\u116c': 'hl',
    '\u116d': 'y', '\u116e': 'n', '\u116f': 'nj', '\u1170': 'np', '\u1171': 'nl', '\u1172': 'b',
    '\u1173': 'm', '\u1174': 'ml', '\u1175': 'l',
    /* 종성 */
    '\u11a8': 'r', '\u11a9': 'r', '\u11aa': 'r', '\u11ab': 's', '\u11ae': 'e', '\u11af': 'f',
    '\u11b7': 'a', '\u11b8': 'q', '\u11ba': 't', '\u11bb': 't', '\u11bc': 'd', '\u11bd': 'w',
    '\u11be': 'w', '\u11bf': 'z', '\u11c0': 'x', '\u11c1': 'v', '\u11c2': 'g'
  };
  function planeCode(v) {
    var s = String(v == null ? '' : v);
    try { s = s.normalize('NFKD'); } catch (e) { /* 옛 브라우저 — 자모 그대로 둔다 */ }
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (/[A-Za-z0-9]/.test(c)) out += c;
      else if (HANGUL_KEY[c]) out += HANGUL_KEY[c];
    }
    return out.toUpperCase().slice(0, 10);
  }

  /* 줄 끝의 편명「(7C2203)」 꼬리를 떼어낸다.
     · 괄호 안이 편명처럼 생겼을 때만 — 영문·숫자·한글 자모, 16자 이내
     · 「(약 80분 소요)」처럼 한글 낱말이 든 주석은 건드리지 않는다
     · 직접 고쳐서 여러 개 붙어 있어도 모두 떼어낸다 */
  var TAIL_PAREN = /\s*\(([^()]{1,16})\)\s*$/;
  var TAIL_CODE = /^(?=.*[A-Za-z0-9\u3131-\u318E\u1100-\u11FF])[A-Za-z0-9\u3131-\u318E\u1100-\u11FF _\/.\-]+$/;
  function stripLeadNo(line) {
    var s = String(line == null ? '' : line);
    for (var n = 0; n < 3; n++) {
      var m = TAIL_PAREN.exec(s);
      if (!m || !TAIL_CODE.test(m[1])) break;
      s = s.slice(0, m.index);
    }
    return s;
  }

  /* 한 줄을 「19:30 인천 출발 (7C2203)」 꼴로 다시 쓴다.
     편명 꼬리는 「출발」 줄에만 붙인다 — 「도착」 줄은 시간·도착지만 (대표님 지시 2026-12-14).
     도착 줄 끝에 남아 있던 꼬리는 stripLeadNo 가 벗겨 낸다. */
  function legTimeLine(line, t, no, kind) {
    var bare = stripLeadNo(stripLeadTime(line)).replace(/^\s+/, '');
    var tm = fmtTime(t);
    var n = (kind === '도착') ? '' : String(no || '').trim();
    var out = tm ? tm + ' ' + bare : bare;
    return (out && n) ? out + ' (' + n + ')' : out;
  }

  /* 도착 줄 끝에 붙어 있던 「(편명)」 꼬리만 벗긴다 — 출발 줄은 건드리지 않는다.
     항공 시간이 비어 있어도(직접 구입·미입력) 남은 꼬리를 지울 수 있게 따로 둔다. */
  function stripArrivalCodes(day) {
    if (!day) return false;
    var lines = String(day.schedule || '').split('\n');
    var dirty = false;
    for (var k = 0; k < lines.length; k++) {
      var m = FLIGHT_LINE.exec(stripLeadNo(stripLeadTime(lines[k])).trim());
      if (!m || m[2] !== '도착') continue;
      var next = stripLeadNo(lines[k]).replace(/[ \t]+$/, '');
      if (next !== lines[k]) { lines[k] = next; dirty = true; }
    }
    if (dirty) day.schedule = lines.join('\n');
    return dirty;
  }

  /* 시간 칸에 넣을 항공 시간 — 일정표 「출발 / 도착」 줄이 몇 번째 줄인지 찾아
     그 줄 자리에 시간이 오도록 앞을 빈 줄로 비운다. (예: 4일차 앞 3줄이 일정이면
     「\n\n\n18:30\n20:05」 → 「기타큐슈 출발」·「인천 도착」 옆에 나란히) */
  function flightSlotIndexes(day) {
    var lines = String((day && day.schedule) || '').split('\n');
    var vis = -1, dep = -1, arr = -1;
    for (var k = 0; k < lines.length; k++) {
      if (!lines[k].trim()) continue;   /* 화면에 그려지는 줄만 센다 (빈 줄은 표에서 빠짐) */
      vis++;
      var m = FLIGHT_LINE.exec(stripLeadNo(stripLeadTime(lines[k])).trim());
      if (!m) continue;
      if (m[2] === '출발' && dep < 0) dep = vis;
      else if (m[2] === '도착' && arr < 0) arr = vis;
    }
    return { dep: dep, arr: arr, lines: vis + 1 };
  }

  function flightTimeCellFor(day, leg) {
    var d = fmtTime(leg && leg.dep), a = fmtTime(leg && leg.arr);
    if (!d && !a) return '';
    var idx = flightSlotIndexes(day);
    var dp = idx.dep >= 0 ? idx.dep : 0;
    var ap = idx.arr >= 0 ? idx.arr : dp + 1;
    if (ap <= dp) ap = dp + 1;
    var n = (a ? ap : dp) + 1;
    var out = [];
    for (var i = 0; i < n; i++) out.push('');
    out[dp] = d;
    if (a) out[ap] = a;
    return out.join('\n');
  }

  /* 시간 칸이 「19:30 / 23:30」처럼 항공 시간만 들어 있는 칸인지 (자동 생성분인지) */
  function onlyFlightTimes(v) {
    var arr = String(v == null ? '' : v).split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    if (!arr.length) return false;
    return arr.every(function (s) { return /^\d{1,2}:\d{2}$/.test(s); });
  }

  /* 항공 시간을 1일차(IN)·마지막 날(OUT)의 「시간」 칸과 일정 줄에 맞춘다.
     · 시간(19:30 / 23:30)은 시간 칸에 두 줄로 — 일정 줄에서는 숫자를 뺀다
     · 편명은 「출발」 줄에만 — 「도착」 줄에는 붙이지 않는다
     · 위 항공스케줄의 시간을 고치면 이 두 날의 시간 칸이 바로 따라 바뀐다 */
  function syncFlightTimes() {
    if (!state || !state.days || !state.days.length) return [];
    var pairs = [[0, state.noFlight ? {} : state.fltIn]];
    if (state.days.length > 1) pairs.push([state.days.length - 1, state.noFlight ? {} : state.fltOut]);
    var touched = [];
    pairs.forEach(function (pair) {
      var i = pair[0], leg = pair[1] || {}, day = state.days[i];
      if (!day) return;
      var dirty = false;
      /* 1) 시간 칸 — 항공 시간이 있으면 출발·도착 줄 자리에 넣고, 없어졌으면 자동으로 넣었던 값만 지운다 */
      var cell = flightTimeCellFor(day, leg);
      var cur = String(day.time || '');
      if (cell) {
        if (cur !== cell) { day.time = cell; dirty = true; }
      } else if (onlyFlightTimes(cur)) {
        day.time = '';
        dirty = true;
      }
      /* 2) 일정 줄 — 도착 줄 편명 꼬리 제거 + 앞 시간 제거(시간은 시간 칸으로) + 출발 줄 편명 유지 */
      if (stripArrivalCodes(day)) dirty = true;
      var lines = String(day.schedule || '').split('\n');
      var seen = {};
      for (var k = 0; k < lines.length; k++) {
        var m = FLIGHT_LINE.exec(stripLeadNo(stripLeadTime(lines[k])).trim());
        if (!m) continue;
        var kind = m[2];
        if (seen[kind]) continue;
        seen[kind] = true;
        var next = cell ? legTimeLine(lines[k], '', leg.no, kind) : legTimeLine(lines[k], '', '', kind);
        if (next !== lines[k]) { lines[k] = next; dirty = true; }
      }
      if (dirty) { day.schedule = lines.join('\n'); touched.push(i); }
    });
    return touched;
  }

  function refreshDayScheduleBox(i) {
    var ta = document.querySelector('#dayList textarea[data-k="schedule"][data-i="' + i + '"]');
    if (ta) ta.value = state.days[i].schedule || '';
    var tm = document.querySelector('#dayList [data-k="time"][data-i="' + i + '"]');
    if (tm) tm.value = state.days[i].time || '';
    var card = document.querySelector('#dayList .day[data-i="' + i + '"]');
    if (card) {
      var snip = card.querySelector('.day__snip');
      if (snip) snip.textContent = snippetOf(state.days[i]);
    }
  }

  /* 연동 후 화면(입력 칸·미리보기)까지 함께 갱신 */
  function applyFlightTimes() {
    var touched = syncFlightTimes();
    touched.forEach(refreshDayScheduleBox);
    return touched.length;
  }

  /* ----------------------------------------------------------------
     일자 묶음 계산
     ---------------------------------------------------------------- */
  function groupRows() {
    var rows = [], i = 0, n = state.days.length;
    while (i < n) {
      var d = state.days[i] || blankDay();
      if (d.group) {
        var j = i;
        while (j + 1 < n && state.days[j + 1] && state.days[j + 1].group) j++;
        rows.push({ from: i, to: j, data: d, merged: j > i });
        i = j + 1;
      } else {
        rows.push({ from: i, to: i, data: d, merged: false });
        i++;
      }
    }
    return rows;
  }

  /* 일자 칸 — 「N일차」 없이 날짜만. 가운데 체류일 묶음은 「체류일」.
     첫날 = 출발일, 마지막 날 = 귀국일, 그 사이 = 출발일 + n일 */
  function dayCellLabel(r) {
    var s = parseDate(state.start);
    var last = state.days.length - 1;
    if (r.merged) {
      if (r.from > 0 && r.to < last) return '체류일';
      var a = addDays(s, r.from), b = addDays(s, r.to);
      return mdw(a) + '~' + mdw(b);
    }
    return mdw(addDays(s, r.from));
  }

  /* ----------------------------------------------------------------
     일정표(문서) 렌더
     ---------------------------------------------------------------- */
  /* 항공 날짜 — IN은 출발일, OUT은 귀국일에서 자동 */
  function flightDate(kind) {
    if (kind === 'IN') return mdwP(parseDate(state.start));
    if (kind === 'OUT') return mdwP(endDate());
    return '';
  }

  function flightRowHTML(kind, legName, leg) {
    if (!leg) return '';
    if (!leg.route && !leg.airline && !leg.no && !leg.dep && !leg.arr) return '';
    var no = String(leg.no || '').trim();
    var date = flightDate(kind);
    var next = '<i class="flt-next' + (leg.next ? '' : ' is-off') + '" data-flt-next="' + legName +
      '" contenteditable="false" title="도착이 다음 날(+1일) — 눌러서 켜고 끕니다">+1일</i>';
    var time = '';
    if (leg.dep || leg.arr) {
      time = fltSpan(legName, 'dep', esc(fmtTime(leg.dep)), '', '--:--') + ' → ' +
        fltSpan(legName, 'arr', esc(fmtTime(leg.arr)), '', '--:--') + next;
    }
    return '<tr>' +
      '<td class="tbi__k">' + kind + '</td>' +
      (date ? '<td class="tbi__d">' + date + '</td>' : '') +
      '<td class="tbi__r">' + fltSpan(legName, 'route', esc(leg.route || ''), 'flt-route', legName === 'out' ? 'FUK-ICN' : 'ICN-FUK') + '</td>' +
      '<td class="tbi__a">' + fltSpan(legName, 'airline', esc((leg.airline || '').trim()), '', '항공사') +
        fltSpan(legName, 'no', no ? esc(no) : '', 'flt-no', '＋편명') + '</td>' +
      '<td class="tbi__t">' + time + '</td>' +
      '</tr>';
  }
  function flightBlockHTML() {
    if (state.noFlight) return '';
    var a = flightRowHTML('IN', 'in', state.fltIn);
    var b = flightRowHTML('OUT', 'out', state.fltOut);
    if (!a && !b) return '';
    return '<table class="tbi"><tbody>' + a + b + '</tbody></table>';
  }

  /* 요약표 — 모든 줄을 늘 그려 두고 값이 빈 줄은 캡처·인쇄에서만 빠진다 */
  function summaryHTML() {
    var pax = parseInt(state.pax, 10);
    var who = (state.recipient || '').trim();
    var sender = (state.sender || '').trim();
    var price = (state.price || '').trim();
    var rows = [];

    rows.push({
      k: '수 신',
      v: edSpan('recipient', esc(who), '', '고객명 (예: 김○○ 고객님)') + ' / ' +
        edSpan('pax', pax > 0 ? String(pax) : '', 'dim', '2') + '명',
      empty: !who && !(pax > 0)
    });
    rows.push({
      k: '발 신',
      v: edSpan('sender', esc(sender), '', '발신 — 비우면 인쇄에서 빠짐'),
      empty: !sender
    });
    rows.push({
      k: '일 정',
      v: '<span class="v">' + esc(rangeText()) + '</span> <span class="dim">/ ' + periodText() + '</span>' +
        '<i class="ed-hint">✎ 날짜·박수</i>',
      attr: ' class="jump" data-pop="period" title="클릭하면 출발일·귀국일·박수·귀국 방식을 바꿉니다"'
    });
    rows.push({
      k: '여행요금',
      v: edSpan('price', esc(price), 'v-price', '1인 ○○만원 / 현금 기준'),
      empty: !price
    });
    var fl = state.noFlight ? '' : flightBlockHTML();
    rows.push({
      k: '항공스케줄',
      v: fl || '<span class="flt-empty">＋ 노선 · 항공사 · 편명 · 시간 입력 (클릭)</span>',
      attr: ' class="jump" data-pop="flight" title="클릭하면 항공 스케줄을 넣거나 고칩니다"',
      empty: !fl
    });

    var html = '<table class="tb tb--sum"><colgroup><col style="width:110px"><col></colgroup><tbody>';
    rows.forEach(function (r) {
      html += '<tr' + (r.empty ? ' class="x-empty"' : '') + '><th>' + br(r.k) + '</th><td' + (r.attr || '') + '>' + r.v + '</td></tr>';
    });
    return html + '</tbody></table>';
  }

  /* 라벨·한 칸짜리 표 (포함/불포함 · 예약안내 · 특징 · 공항미팅/호텔주소) */
  function infoTableHTML(cls, rows) {
    var any = rows.some(function (r) { return r.always || String(r.v == null ? '' : r.v).trim(); });
    var c = 'tb tb--info' + (cls ? ' ' + cls : '') + (any ? '' : ' x-empty');
    var html = '<table class="' + c + '"><colgroup><col style="width:110px"><col></colgroup><tbody>';
    rows.forEach(function (r) {
      var v = String(r.v == null ? '' : r.v);
      html += '<tr><th>' + br(r.k) + '</th>' +
        '<td' + (r.always ? ' class="ph-box"' : '') + ' data-edit="' + r.key + '"' + phAttr(r.ph) + ED + '>' + br(v) + '</td></tr>';
    });
    return html + '</tbody></table>';
  }

  /* 일정 줄 — 골프장 라운드 줄은 진한 초록 굵게 */
  function isGolfLine(line) {
    var t = String(line || '');
    if (!t.trim()) return false;
    if (/\*\*[^*]+\*\*/.test(t)) return false;          /* 명시 강조는 따로 처리 */
    if (/라운드/.test(t) && /(CC|골프|그린피|홀)/i.test(t)) return true;
    if (/\d+\s*홀/.test(t)) return true;
    if (/CC/i.test(t) && /(라운드|홀)/.test(t)) return true;
    return false;
  }

  /* **텍스트** 로 직접 강조한 조각 → 초록 / 자동 감지 → 줄 전체 초록
     항공 출도착 줄은 앞 시간 숫자만 진하게 */
  function schHTML(text) {
    return String(text || '').split(/\r?\n/).map(function (line) {
      if (!line.trim()) return '';
      var fm = /^(\s*)(\d{1,2}:\d{2})(\s+)([\s\S]*)$/.exec(line);
      if (fm && FLIGHT_LINE.test(stripLeadNo(fm[4]).trim())) {
        return esc(fm[1]) + '<span class="d-flighttime">' + esc(fm[2]) + '</span>' + esc(fm[3]) + esc(fm[4]);
      }
      if (/\*\*[^*]+\*\*/.test(line)) {
        var out = '', last = 0, m, re = /\*\*([^*]+)\*\*/g;
        while ((m = re.exec(line))) {
          out += esc(line.slice(last, m.index));
          out += '<span class="d-golf">' + esc(m[1]) + '</span>';
          last = re.lastIndex;
        }
        out += esc(line.slice(last));
        return out;
      }
      return isGolfLine(line) ? '<span class="d-golf">' + esc(line) + '</span>' : esc(line);
    }).join('<br>');
  }

  /* 시간 칸 — 항공 시간 두 줄은 진하게, 「전 일」 같은 글자는 보통 글씨로.
     Enter로 비운 빈 줄은 &nbsp; 로 살려서 줄 높이를 그대로 유지한다 (앞줄을 비워
     아래 줄 시간을 「출발」 줄 높이에 맞출 수 있게) */
  function timeHTML(v) {
    var lines = String(v == null ? '' : v).split(/\r?\n/);
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    if (!lines.length) return '';
    return lines.map(function (line) {
      var t = line.trim();
      if (!t) return '&nbsp;';
      return /^\d{1,2}:\d{2}$/.test(t) ? '<span class="d-flighttime">' + esc(t) + '</span>' : esc(t);
    }).join('<br>');
  }

  /* 일정표는 모든 템플릿이 같은 5열 — 일자 | 지역 | 시간 | 여행일정 | 식사 */
  function dayTableHTML() {
    var rows = groupRows();
    if (!rows.length) return '';

    var cols = '<col style="width:110px"><col style="width:74px">' +
      '<col style="width:58px"><col><col style="width:112px">';

    var head = '<tr><th>일 자</th><th>지 역</th><th>시 간</th><th>여 행 일 정</th><th>식 사</th></tr>';

    var body = rows.map(function (r) {
      var d = r.data || blankDay();
      var cell = dayCellLabel(r);
      var i = r.from;
      var html = '<tr>' +
        '<td class="d-day jump' + (cell === '체류일' ? ' d-day--stay' : '') + '" data-row="' + i + '"' +
        ' title="' + (r.from + 1) + '일차 — 클릭하면 이 행을 묶거나 지우고 하루를 더할 수 있습니다"><b>' + esc(cell) + '</b></td>' +
        dayEd(i, 'region', regionHTML(d.region), 'd-reg') +
        dayEd(i, 'time', timeHTML(d.time), 'd-time') +
        dayEd(i, 'schedule', schHTML(d.schedule || ''), 'd-sch') +
        dayEd(i, 'meals', br(d.meals || ''), 'd-meal') +
        '</tr>';
      return html;
    }).join('');

    return '<div class="sheet__sechead">일 정 표</div>' +
      '<table class="tb tb--day"><colgroup>' + cols + '</colgroup>' +
      '<thead>' + head + '</thead><tbody>' + body + '</tbody></table>';
  }

  function sheetHTML() {
    var h = '<img class="sheet__lh" src="assets/img/letterhead-navy.png?v=20261217a" alt="JOON TOUR">';
    h += '<div class="sheet__pad">';
    var title = (state.title || '').trim();
    var notice = (state.notice || '').trim();
    var foot = (state.footnote || '').trim();
    h += '<h1 class="sheet__title' + (title ? '' : ' x-empty') + '"><i>▶</i>' +
      edSpan('title', esc(title), '', '제목 — 클릭해 입력 (예: 태국 다이너스티 골프리조트)') + '</h1>';
    h += '<p class="sheet__notice' + (notice ? '' : ' x-empty') + '">' +
      edSpan('notice', esc(notice), '', '※ 안내문 (빨간 글씨) — 클릭해 입력') + '</p>';
    h += summaryHTML();
    h += infoTableHTML('', [
      { k: '포함사항', key: 'includes', v: state.includes, ph: '포함사항을 한 줄에 하나씩 — 클릭해 입력' },
      { k: '불포함\n현지지불', key: 'excludes', v: state.excludes, ph: '불포함·현지지불 항목 — 클릭해 입력' }
    ]);
    h += infoTableHTML('', [
      { k: '예약안내', key: 'booking', v: state.booking, ph: '예약금·잔금·계좌 안내 — 클릭해 입력' }
    ]);
    /* 특징은 값이 비어도 늘 보인다 — 어느 템플릿에서든 바로 입력 */
    h += infoTableHTML('', [
      { k: '특 징', key: 'features', v: state.features, ph: '특징 — 예: 레이트 체크아웃 18:00 까지 포함', always: true }
    ]);
    h += dayTableHTML();
    /* 일정표 아래 — 공항 미팅 / 호텔 주소도 늘 보인다 */
    h += infoTableHTML('tb--after', [
      { k: '공항 미팅', key: 'meeting', v: state.meeting, ph: '공항 미팅 안내 — 클릭해 입력', always: true },
      { k: '호텔 주소', key: 'hotel', v: state.hotel, ph: '호텔 주소 — 클릭해 입력', always: true }
    ]);
    h += '<p class="sheet__foot' + (foot ? '' : ' x-empty') + '">' +
      edSpan('footnote', br(foot), '', '맨 아래 각주 — 클릭해 입력') + '</p>';
    h += '</div>';
    return h;
  }

  function renderSheet() {
    $('sheet').innerHTML = sheetHTML();
    sheetSig = dayTableSig();
    $('oPeriod').textContent = periodText();
    syncReturnModeUI();
    syncToolbar();
    asPaint();
    refreshAutoTitle();
  }

  function scheduleRender() {
    if (renderTimer) cancelAnimationFrame(renderTimer);
    renderTimer = requestAnimationFrame(function () { renderTimer = null; renderSheet(); });
    scheduleSave();
  }

  /* ----------------------------------------------------------------
     오른쪽 미리보기 직접 편집 (contenteditable)
     · 타이핑 중(input)에는 state·왼쪽 입력칸·localStorage만 갱신 — 미리보기는 다시 그리지 않음(커서 유지)
     · 초점이 빠질 때(blur) 그 칸만 다시 그려 골프장 초록 강조를 되입힘
     ---------------------------------------------------------------- */
  var sheetSig = '';

  /* 일정표 행 수가 바뀌었는지 판단용 서명 (열은 항상 5열) */
  function dayTableSig() {
    return String(groupRows().length);
  }

  function editTarget(el) {
    var n = 0;
    while (el && el !== document.body && n++ < 12) {
      if (el.getAttribute && el.getAttribute('data-edit')) {
        var k = el.getAttribute('data-edit');
        if (k === 'day') {
          return { type: 'day', i: +el.getAttribute('data-i'), k: el.getAttribute('data-k'), el: el };
        }
        if (k === 'flt') {
          return { type: 'flt', leg: el.getAttribute('data-leg'), k: el.getAttribute('data-k'), el: el };
        }
        return { type: 'field', key: k, el: el };
      }
      el = el.parentNode;
    }
    return null;
  }

  /* 편집된 DOM → 저장할 문자열 */
  function editText(t) {
    var raw = '';
    try { raw = t.el.innerText; } catch (e) { raw = ''; }
    if (raw == null) raw = t.el.textContent || '';
    raw = String(raw).replace(/\u00a0/g, ' ').replace(/\r\n?/g, '\n');
    if (t.type === 'field') {
      if (SINGLE_LINE[t.key]) return raw.replace(/\n+/g, ' ').replace(/^\s+|\s+$/g, '');
      return raw.replace(/[ \t]+$/gm, '').replace(/^\n+/, '').replace(/\n+$/, '');
    }
    if (t.k === 'region') return raw.replace(/[ \t]*\n[ \t]*/g, ' / ').replace(/^\s+|\s+$/g, '');
    /* 시간 칸 — 앞·중간의 빈 줄(Enter)은 그대로 살리고, 끝의 빈 줄만 정리한다 */
    if (t.k === 'time') {
      var tl = raw.split('\n');
      while (tl.length && !tl[tl.length - 1].trim()) tl.pop();
      return tl.map(function (s) { return s.trim(); }).join('\n');
    }
    return raw.replace(/[ \t]+$/gm, '').replace(/^\n+/, '').replace(/\n+$/, '');
  }

  function applyEditText(t, text) {
    var originSwitched = false;
    if (t.type === 'field') {
      if (t.key === 'pax') {
        var dg = String(text).replace(/\D/g, '');
        var n = dg ? parseInt(dg, 10) : 0;
        n = n > 0 ? Math.min(n, 99) : 0;
        state.pax = n ? n : '';
      } else {
        state[t.key] = text;
      }
    } else if (t.type === 'flt') {
      var lg = legOf(t.leg);
      if (!lg) return false;
      var was = String(lg[t.k] == null ? '' : lg[t.k]);
      if (t.k === 'route') {
        var oldOrigin = detectOrigin(state);
        lg.route = planeRoute(text);
        if (t.leg === 'in' && lg.route !== was) flipOutRoute();
        /* 노선이 「AAA-BBB」로 완성되고 국내 공항 코드가 바뀌면 일정표 전체 출발지 전환 */
        if (lg.route !== was) {
          var newOrigin = originFromRoute(t.leg, lg.route);
          if (newOrigin && oldOrigin && oldOrigin.code !== newOrigin.code) {
            originSwitched = switchOrigin(oldOrigin, newOrigin);
          }
        }
      } else if (t.k === 'no') lg.no = planeCode(text);
      else if (t.k === 'dep' || t.k === 'arr') lg[t.k] = String(text).replace(/[^\d:]/g, '').slice(0, 5);
      else lg.airline = String(text).replace(/\s+/g, ' ').trim();
      /* IN 항공사를 고쳐도 OUT이 따라온다 (OUT을 직접 고친 상태면 그대로) */
      if (t.k === 'airline' && t.leg === 'in' && lg.airline !== was) followOutAirline(was);
    } else {
      if (!state.days[t.i]) state.days[t.i] = blankDay();
      state.days[t.i][t.k] = text;
    }
    syncLeftPanel(t);
    scheduleSave();
    return originSwitched;
  }

  /* 미리보기 → 왼쪽 입력칸 동기화 (화면에 보이지 않는 입력칸 — 팝오버를 열 때 값이 맞도록) */
  function syncLeftPanel(t) {
    if (t.type === 'field') {
      var el = $(FIELD_INPUT[t.key]);
      if (el) el.value = (t.key === 'pax') ? (state.pax || '') : (state[t.key] || '');
      return;
    }
    if (t.type === 'flt') {
      var lg = legOf(t.leg) || {};
      var pre = t.leg === 'out' ? 'fOut' : 'fIn';
      var map = { route: 'Route', dep: 'Dep', arr: 'Arr', no: 'No' };
      var id = map[t.k] ? pre + map[t.k] : '';
      var inp = id ? $(id) : null;
      if (inp) inp.value = lg[t.k] || '';
      if (t.k === 'airline') syncAirlineUI();
      return;
    }
    var d = state.days[t.i] || blankDay();
    var box = document.querySelector('#dayList [data-k="' + t.k + '"][data-i="' + t.i + '"]');
    if (box) box.value = d[t.k] || '';
    var card = document.querySelector('#dayList .day[data-i="' + t.i + '"]');
    if (card) {
      var snip = card.querySelector('.day__snip');
      if (snip) snip.textContent = snippetOf(d);
    }
  }

  /* 초점이 빠진 칸만 다시 그리기 — 골프장 라운드 초록 강조 재적용 */
  function repaintEditable(t, el) {
    if (t.type === 'flt') {
      var lg = legOf(t.leg) || {};
      var vv = String(lg[t.k] == null ? '' : lg[t.k]);
      el.textContent = (t.k === 'dep' || t.k === 'arr') ? fmtTime(vv)
        : (t.k === 'route' ? planeRoute(vv) : (t.k === 'no' ? planeCode(vv) : vv));
      return;
    }
    if (t.type === 'field') {
      if (t.key === 'pax') {
        var p = parseInt(state.pax, 10);
        el.innerHTML = p > 0 ? String(p) : '';
        return;
      }
      el.innerHTML = br(state[t.key] || '');
      return;
    }
    var d = state.days[t.i] || blankDay();
    if (t.k === 'schedule') { el.innerHTML = schHTML(d.schedule || ''); return; }
    if (t.k === 'region') { el.innerHTML = regionHTML(d.region); return; }
    if (t.k === 'meals') { el.innerHTML = br(d.meals || ''); return; }
    el.innerHTML = timeHTML(d.time || '');
  }

  function editKeyOf(el) {
    var t = editTarget(el);
    if (!t) return null;
    if (t.type === 'field') return 'f|' + t.key;
    if (t.type === 'flt') return 'l|' + t.leg + '|' + t.k;
    return 'd|' + t.i + '|' + t.k;
  }
  function findEditable(key) {
    var p = key.split('|');
    if (p[0] === 'f') return $('sheet').querySelector('[data-edit="' + p[1] + '"]');
    if (p[0] === 'l') return $('sheet').querySelector('[data-edit="flt"][data-leg="' + p[1] + '"][data-k="' + p[2] + '"]');
    return $('sheet').querySelector('[data-edit="day"][data-i="' + p[1] + '"][data-k="' + p[2] + '"]');
  }
  function caretEnd(el) {
    try {
      el.focus({ preventScroll: true });
      var r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(false);
      var s = window.getSelection();
      s.removeAllRanges();
      s.addRange(r);
    } catch (e) { try { el.focus(); } catch (e2) { } }
  }

  /* 칸 수가 아니라 행 수가 바뀌었을 때만 표를 다시 그린다 (열은 항상 5열) */
  function rerenderKeepFocus() {
    var active = document.activeElement;
    var key = (active && active !== document.body && $('sheet').contains(active)) ? editKeyOf(active) : null;
    var scroll = document.querySelector('.it-scroll');
    var top = scroll ? scroll.scrollTop : 0;
    renderSheet();
    if (scroll) scroll.scrollTop = top;
    if (key) {
      var n = findEditable(key);
      if (n) caretEnd(n);
    }
  }

  function onSheetInput(e) {
    var t = editTarget(e.target);
    if (!t || busy) return;
    var originSwitched = applyEditText(t, editText(t));
    /* 노선 코드로 출발지가 바뀌었으면 미리보기 전체를 초점 유지한 채 다시 그린다 */
    if (originSwitched) refreshOriginUI('keep');
    /* 항공 시간을 다 치면 1일차·마지막 날 「시간」 칸을 바로 맞춘다 */
    if (t.type === 'flt' && (t.k === 'dep' || t.k === 'arr')) {
      var lg = legOf(t.leg) || {};
      var v = String(lg[t.k] || '').trim();
      if (!v || /^(\d{1,2}:\d{2}|\d{3,4})$/.test(v)) applyFlightTimes();
    }
  }

  /* 1일차·마지막 날 「시간」 칸만 다시 그린다 (표 전체를 지웠다 그리면 커서가 날아가므로) */
  function repaintTimeCells() {
    if (!state || !state.days || !state.days.length) return;
    var idx = [0];
    if (state.days.length > 1) idx.push(state.days.length - 1);
    idx.forEach(function (i) {
      var cell = document.querySelector('#sheet [data-edit="day"][data-i="' + i + '"][data-k="time"]');
      if (cell && state.days[i]) cell.innerHTML = timeHTML(state.days[i].time || '');
    });
  }

  function onSheetFocusOut(e) {
    var t = editTarget(e.target);
    if (!t) return;
    var el = t.el;
    setTimeout(function () {
      if (!document.body.contains(el)) return;
      if (t.type === 'flt') {
        var lg = legOf(t.leg) || {};
        var has = !!(lg.route || lg.airline || lg.no || lg.dep || lg.arr);
        var shown = !!document.querySelector('#sheet [data-edit="flt"][data-leg="' + t.leg + '"]');
        if (t.k === 'dep' || t.k === 'arr') {
          applyFlightTimes();
          repaintTimeCells();
        }
        repaintEditable(t, el);
        save();
        /* 항공 줄이 새로 생기거나 통째로 비었을 때만 표를 다시 그린다 */
        if (has !== shown) rerenderKeepFocus();
        return;
      }
      /* 1일차 지역 첫 줄을 직접 고쳤으면(초점이 빠질 때) 출발지를 일정표 전체에 연동 */
      if (t.type === 'day' && t.i === 0 && t.k === 'region' && maybeSwitchOriginFromRegion()) {
        refreshOriginUI('full');
        save();
        return;
      }
      repaintEditable(t, el);
      if (dayTableSig() !== sheetSig) rerenderKeepFocus();
    }, 0);
  }

  /* 붙여넣기는 서식 없이 글자만 */
  function onSheetPaste(e) {
    var t = editTarget(e.target);
    if (!t) return;
    var cd = e.clipboardData || window.clipboardData;
    if (!cd) return;
    var text = cd.getData('text/plain');
    if (text == null) return;
    e.preventDefault();
    text = String(text).replace(/\r\n?/g, '\n');
    if (t.type === 'flt' || SINGLE_LINE[t.key]) text = text.replace(/\n+/g, ' ');
    try { document.execCommand('insertText', false, text); } catch (err) { }
  }

  function onSheetKey(e) {
    var t = editTarget(e.target);
    if (!t) return;
    if (e.key === 'Escape') { e.target.blur(); return; }
    /* 한 줄짜리 칸·항공스케줄 조각은 Enter로 줄을 내리지 않는다 (시간 칸은 두 줄까지) */
    if (e.key === 'Enter' && (t.type === 'flt' || SINGLE_LINE[t.key])) {
      e.preventDefault();
      e.target.blur();
    }
  }

  function onSheetClick(e) {
    /* 도착 「+1일」 칩 */
    var chip = e.target.closest ? e.target.closest('[data-flt-next]') : null;
    if (chip) {
      e.preventDefault();
      var lg = legOf(chip.getAttribute('data-flt-next'));
      if (lg) {
        lg.next = !lg.next;
        save();
        renderSheet();
        toast(lg.next ? '도착이 다음 날(+1일)로 표시됩니다.' : '+1일 표시를 꺼습니다.', 'ok');
      }
      return;
    }

    var el = e.target;
    var n = 0;
    while (el && el !== document.body && n++ < 14) {
      /* 글자 편집칸을 누른 것이면 그냥 그 칸을 편집 (항공스케줄 칸 안의 노선·편명 등) */
      if (el.hasAttribute && el.hasAttribute('data-edit')) return;
      if (el.hasAttribute && el.hasAttribute('data-pop')) {
        e.preventDefault();
        var which = el.getAttribute('data-pop');
        openPop(which === 'period' ? 'popPeriod' : 'popFlight', el);
        return;
      }
      if (el.hasAttribute && el.hasAttribute('data-row')) {
        e.preventDefault();
        openRowPop(+el.getAttribute('data-row'), el);
        return;
      }
      el = el.parentNode;
    }
  }

  function flash(el) {
    if (!el || !el.classList) return;
    el.classList.remove('it-flash');
    void el.offsetWidth;
    el.classList.add('it-flash');
    setTimeout(function () { el.classList.remove('it-flash'); }, 1300);
  }

  /* 자동 계산 항목(날짜·항공)은 왼쪽 입력칸으로 안내 */
  function jumpTo(id, label) {
    var el = $(id);
    if (!el) return;
    var box = el.closest ? el.closest('.card') : null;
    (box || el).scrollIntoView({ behavior: 'smooth', block: 'center' });
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) { } }
    if (el.select && el.type !== 'date') { try { el.select(); } catch (e3) { } }
    flash(el);
    toast('왼쪽 ' + (label || '입력칸') + '으로 이동했습니다. 여기서 고쳐 주세요.', 'ok');
  }

  function jumpToDay(i) {
    var card = document.querySelector('#dayList .day[data-i="' + i + '"]');
    if (!card) return;
    card.open = true;
    var ta = card.querySelector('textarea[data-k="schedule"]');
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    var target = ta || card;
    try { target.focus({ preventScroll: true }); } catch (e) { try { target.focus(); } catch (e2) { } }
    flash(ta || card);
    toast('왼쪽 ' + (i + 1) + '일차 입력칸을 열었습니다.', 'ok');
  }

  function blurActive() {
    var a = document.activeElement;
    if (a && a !== document.body && a.blur) { try { a.blur(); } catch (e) { } }
  }

  function bindSheetEditing() {
    var sheet = $('sheet');
    if (!sheet) return;
    sheet.addEventListener('input', onSheetInput);
    sheet.addEventListener('focusout', onSheetFocusOut);
    sheet.addEventListener('paste', onSheetPaste);
    sheet.addEventListener('keydown', onSheetKey);
    sheet.addEventListener('click', onSheetClick);
    /* 인원은 「2명」 통째로 — 클릭하면 전체 선택해서 바로 새 숫자로 바꿀 수 있게 */
    sheet.addEventListener('focusin', function (e) {
      var t = editTarget(e.target);
      if (!t || t.type !== 'field' || t.key !== 'pax') return;
      var el = t.el;
      setTimeout(function () {
        try {
          var r = document.createRange();
          r.selectNodeContents(el);
          var s = window.getSelection();
          s.removeAllRanges();
          s.addRange(r);
        } catch (err) { }
      }, 0);
    });
  }

  /* ----------------------------------------------------------------
     플로팅 칸 — 여행 기간 / 항공 스케줄 / 행 설정
     · #sheet 바같(body)에 붙으므로 이미지·인쇄에 절대로 찍히지 않는다
     ---------------------------------------------------------------- */
  var popOpen = null;
  var rowAnchor = null;
  var rowAnchorRect = null;

  /* 표를 다시 그리면 누른 칸이 사라지므로, 그 순간의 위치를 저장해 두고 쓴다 */
  function anchorBox(anchor) {
    if (anchor && anchor.getBoundingClientRect) {
      var r = anchor.getBoundingClientRect();
      if (r.width || r.height) rowAnchorRect = { left: r.left, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    }
    return {
      getBoundingClientRect: function () {
        return rowAnchorRect || { left: 80, top: 160, bottom: 190, width: 90, height: 30 };
      }
    };
  }

  function positionPop(el, anchor) {
    var r = anchor.getBoundingClientRect();
    var w = el.offsetWidth, h = el.offsetHeight;
    var vw = window.innerWidth, vh = window.innerHeight;
    var left = Math.max(8, Math.min(r.left, vw - w - 8));
    var top = r.bottom + 8;
    if (top + h > vh - 8) top = r.top - h - 8;            /* 아래가 좁으면 칸 위로 */
    var minTop = (h + 70 < vh) ? 62 : 8;                  /* 위 붙박이 앱바는 가리지 않게 */
    if (top < minTop) top = minTop;
    if (top + h > vh - 8) top = Math.max(minTop, vh - h - 8);
    el.style.left = Math.round(left) + 'px';
    el.style.top = Math.round(top) + 'px';
  }

  function openPop(id, anchor) {
    var el = $(id);
    if (!el || !anchor) return;
    if (popOpen && popOpen !== el) popOpen.hidden = true;
    if (id === 'popPeriod' || id === 'popFlight') fillForm();
    el.hidden = false;
    popOpen = el;
    positionPop(el, anchor);
    var first = el.querySelector('.pop__b input:not([type=date]),.pop__b select,.pop__b textarea,.pop__b button');
    if (first) { try { first.focus({ preventScroll: true }); } catch (err) { try { first.focus(); } catch (e2) { } } }
  }

  function closePop() {
    if (!popOpen) return;
    popOpen.hidden = true;
    popOpen = null;
  }

  function bindPops() {
    document.addEventListener('pointerdown', function (e) {
      if (!popOpen) return;
      var t = e.target;
      if (popOpen.contains(t)) return;
      if (t.closest && (t.closest('[data-pop]') || t.closest('[data-row]') || t.closest('#btnRowPop'))) return;
      closePop();
    }, true);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && popOpen) closePop();
    }, true);
    Array.prototype.forEach.call(document.querySelectorAll('[data-pop-close]'), function (b) {
      b.addEventListener('click', closePop);
    });
    window.addEventListener('resize', closePop);
  }

  /* 행 설정 칸 — 묶기·풀기 · 이 행 뒤에 하루 추가 · 이 행 지우기 */
  function openRowPop(i, anchor) {
    var box = $('popRowBody');
    if (!box) return;
    var rows = groupRows();
    if (!rows.length) return;
    var cur = rows.filter(function (r) { return r.from === i; })[0] ||
      rows.filter(function (r) { return i >= r.from && i <= r.to; })[0] || rows[0];
    var s = parseDate(state.start);
    var last = state.days.length - 1;
    var opts = rows.map(function (r) {
      var lab = (r.from + 1) + '일차 ' + mdw(addDays(s, r.from));
      if (r.merged) lab += ' ~ ' + mdw(addDays(s, r.to)) + ' 묶음';
      return '<option value="' + r.from + '"' + (r.from === cur.from ? ' selected' : '') + '>' + esc(lab) + '</option>';
    }).join('');
    var grouped = cur.merged || !!(state.days[cur.from] && state.days[cur.from].group);
    var canMerge = cur.merged || (cur.from > 0 && cur.to < last);
    var html = '<label class="f rowsel"><span>행 선택</span><select id="rowPick">' + opts + '</select></label>' +
      '<div class="rowacts">' +
      (canMerge ? '<button class="btn" type="button" data-row-act="merge">' +
        (grouped ? '묶음 풀기 — 날짜를 하나씩' : '앞 날과 묶기 — 체류일 한 줄로') + '</button>' : '') +
      (cur.to < last ? '<button class="btn" type="button" data-row-act="addAfter">＋ 이 행 뒤에 하루 추가</button>' : '') +
      (cur.from > 0 && cur.to < last && !cur.merged
        ? '<button class="btn" type="button" data-row-act="del">이 행 지우기 (박수 −1)</button>' : '') +
      '</div>' +
      '<p class="tiny" style="margin:9px 0 0">일자 칸을 눌러도 이 칸이 열립니다. 첫 날·귀국일은 묶거나 지울 수 없고, 박수는 위 툴바의 <b>＋ 하루 / − 하루</b>로도 바꿀 수 있습니다.</p>';
    box.innerHTML = html;
    $('popRowHint').textContent = (cur.from + 1) + '일차 · ' + mdw(addDays(s, cur.from));
    rowAnchor = anchorBox(anchor);
    openPop('popRow', rowAnchor);
  }

  function onRowAct(act) {
    var sel = $('rowPick');
    var i = sel ? +sel.value : 0;
    var rows = groupRows();
    var cur = rows.filter(function (r) { return r.from === i; })[0];
    if (!cur) return;
    var last = state.days.length - 1;
    var anchor = rowAnchor || $('btnRowPop');

    if (act === 'merge') {
      var grouped = cur.merged || !!(state.days[cur.from] && state.days[cur.from].group);
      if (grouped) {
        /* 묶음을 풀기 전에 일정이 비어 있는 자리표시자 날(예: 체류일 묶음 안의 빈 날)은
           묶음 내용으로 채워 날짜를 하나씩 벌였을 때 빈 칸이 생기지 않게 한다 */
        var planDay = null;
        for (var q = cur.from; q <= cur.to; q++) {
          if (dayHasPlan(state.days[q])) { planDay = state.days[q]; break; }
        }
        if (planDay) {
          for (var q2 = cur.from; q2 <= cur.to; q2++) {
            var dd = state.days[q2];
            if (!dd || !dayHasPlan(dd)) {
              if (dd) {
                dd.region = planDay.region || '';
                dd.time = planDay.time || '';
                dd.schedule = planDay.schedule || '';
                dd.meals = planDay.meals || '';
              }
            }
          }
        }
        for (var k = cur.from; k <= cur.to; k++) if (state.days[k]) state.days[k].group = false;
        toast('묶음을 풀었습니다.', 'ok');
      } else {
        state.days[cur.from].group = true;
        toast((cur.from + 1) + '일차를 앞 날과 묶었습니다.', 'ok');
      }
      renderSheet();
      save();
      openRowPop(cur.from, anchor);
      return;
    }

    if (act === 'addAfter') {
      if (state.nights >= 40) { toast('박수는 40박까지입니다.'); return; }
      var at = Math.min(cur.to + 1, last);
      /* 바로 앞 행의 지역·시간·일정·식사를 그대로 복사해 빈 칸이 생기지 않게 한다.
         묶음 행이면 화면에 보이는 묶음 내용(cur.data)을 쓴다 — 묶음 안이면 group: true */
      var src = dayHasPlan(cur.data) ? cur.data : prevPlanDay(cur.from);
      var inGroup = !!(cur.merged || (cur.data && cur.data.group));
      state.days.splice(Math.max(1, at), 0, copyDayFrom(src, inGroup));
      state.nights = Math.max(1, state.days.length - 1 - (state.redeye ? 1 : 0));
      fitDays();
      applyFlightTimes();
      renderDayList();
      renderSheet();
      save();
      closePop();
      toast('하루를 더했습니다 — ' + periodText(), 'ok');
      return;
    }

    if (act === 'del') {
      if (state.days.length <= 2 || cur.from <= 0 || cur.to >= last) {
        toast('첫 날·귀국일은 지울 수 없습니다. 박수는 「− 하루」로 줄여 주세요.');
        return;
      }
      var gone = state.days.splice(cur.from, 1)[0];
      if (!Array.isArray(state._spare)) state._spare = [];
      state._spare.push(gone);
      state.nights = Math.max(1, state.days.length - 1 - (state.redeye ? 1 : 0));
      fitDays();
      applyFlightTimes();
      renderDayList();
      renderSheet();
      save();
      closePop();
      toast('행을 지웠습니다 — ' + periodText(), 'ok');
    }
  }

  /* 툴바 — ＋ 하루 / − 하루 / 항공스케줄 표시·숨김 */
  function addOneDay() {
    if (state.nights >= 40) { toast('박수는 40박까지입니다.'); return; }
    state.nights = state.nights + 1;
    fitDays();
    applyFlightTimes();
    renderDayList();
    renderSheet();
    save();
    toast('하루를 더했습니다 — ' + periodText(), 'ok');
  }

  function removeOneDay() {
    if (state.nights <= 1) { toast('박수는 1박 이상이어야 합니다.'); return; }
    if (state.days.length <= 2) { toast('더 줄일 수 없습니다.'); return; }
    state.nights = state.nights - 1;
    fitDays();
    applyFlightTimes();
    renderDayList();
    renderSheet();
    save();
    toast('하루를 줄였습니다 — ' + periodText(), 'ok');
  }

  function syncToolbar() {
    var b = $('btnFlightToggle');
    if (!b) return;
    var on = !state.noFlight;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.textContent = on ? '✈ 항공스케줄 표시' : '✈ 항공스케줄 꺼짐';
  }

  function toggleFlight() {
    state.noFlight = !state.noFlight;
    var cb = $('fNoFlight');
    if (cb) cb.checked = !!state.noFlight;
    var box = $('flightBox');
    if (box) box.hidden = !!state.noFlight;
    applyFlightTimes();
    renderSheet();
    save();
    toast(state.noFlight ? '항공스케줄을 숨겼습니다 — 고객님 직접 구입' : '항공스케줄을 다시 넣었습니다.', 'ok');
  }

  function bindToolbar() {
    var add = $('btnAddRow'), del = $('btnDelRow');
    if (add) add.addEventListener('click', addOneDay);
    if (del) del.addEventListener('click', removeOneDay);
    var add2 = $('btnAddRow2'), del2 = $('btnDelRow2');
    if (add2) add2.addEventListener('click', addOneDay);
    if (del2) del2.addEventListener('click', removeOneDay);
    var ft = $('btnFlightToggle');
    if (ft) ft.addEventListener('click', toggleFlight);
    var rp = $('btnRowPop');
    if (rp) rp.addEventListener('click', function () {
      var rows = groupRows();
      var i = rows.length > 1 ? rows[1].from : (rows[0] ? rows[0].from : 0);
      openRowPop(i, rp);
    });
    var ps = $('btnPresetSave');
    if (ps) ps.addEventListener('click', function () { presetSave(); });
    var box = $('popRowBody');
    if (box) box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-row-act]');
      if (b) onRowAct(b.getAttribute('data-row-act'));
    });
    if (box) box.addEventListener('change', function (e) {
      if (e.target && e.target.id === 'rowPick') openRowPop(+e.target.value, rowAnchor || $('btnRowPop'));
    });
  }

  /* ----------------------------------------------------------------
     입력 패널
     ---------------------------------------------------------------- */
  var TEXT_FIELDS = {
    fTitle: 'title', fNotice: 'notice', fRecipient: 'recipient', fSender: 'sender', fPax: 'pax',
    fPrice: 'price', fIncludes: 'includes', fExcludes: 'excludes',
    fBooking: 'booking', fFeatures: 'features', fMeeting: 'meeting', fHotel: 'hotel', fFoot: 'footnote'
  };

  function fillAirlineSelect(sel) {
    sel.innerHTML = AIRLINES.map(function (a) { return '<option>' + esc(a) + '</option>'; }).join('');
  }

  function syncAirlineUI() {
    [['fInAirline', 'fInAirlineCustomWrap', 'fInAirlineCustom', state.fltIn],
     ['fOutAirline', 'fOutAirlineCustomWrap', 'fOutAirlineCustom', state.fltOut]].forEach(function (t) {
      var isCustom = AIRLINES.indexOf(t[3].airline) === -1;
      t[0] && ($(t[0]).value = isCustom ? CUSTOM : t[3].airline);
      $(t[1]).hidden = !isCustom;
      $(t[2]).value = isCustom ? (t[3].airline || '') : '';
    });
  }

  function fillForm() {
    $('fTitle').value = state.title || '';
    $('fNotice').value = state.notice || '';
    $('fRecipient').value = state.recipient || '';
    $('fSender').value = state.sender || '';
    $('fPax').value = state.pax || '';
    $('fPrice').value = state.price || '';
    $('fStart').value = state.start || '';
    $('fEnd').value = iso(endDate());
    $('fNights').value = state.nights;
    $('fNoFlight').checked = !!state.noFlight;
    $('fInRoute').value = state.fltIn.route || '';
    $('fInDep').value = state.fltIn.dep || '';
    $('fInArr').value = state.fltIn.arr || '';
    $('fInNo').value = state.fltIn.no || '';
    $('fInNext').checked = !!state.fltIn.next;
    $('fOutRoute').value = state.fltOut.route || '';
    $('fOutDep').value = state.fltOut.dep || '';
    $('fOutArr').value = state.fltOut.arr || '';
    $('fOutNo').value = state.fltOut.no || '';
    $('fOutNext').checked = !!state.fltOut.next;
    $('fIncludes').value = state.includes || '';
    $('fExcludes').value = state.excludes || '';
    $('fBooking').value = state.booking || '';
    $('fFeatures').value = state.features || '';
    $('fMeeting').value = state.meeting || '';
    $('fHotel').value = state.hotel || '';
    $('fFoot').value = state.footnote || '';
    syncAirlineUI();
    $('flightBox').hidden = !!state.noFlight;
    syncReturnModeUI();
    renderDayList();
  }

  function snippetOf(d) {
    var t = (d.schedule || '').split('\n')[0] || regionLine(d.region);
    return t;
  }

  function renderDayList() {
    var start = parseDate(state.start);
    var html = state.days.map(function (d, i) {
      var dt = addDays(start, i);
      var open = openSet[i] ? ' open' : '';
      return '<details class="day" data-i="' + i + '"' + open + '>' +
        '<summary><span class="day__n">' + (i + 1) + '일차</span>' +
        '<span class="day__d">' + mdw(dt) + '</span>' +
        (d.group ? '<span class="day__flag">묶음</span>' : '') +
        '<span class="day__snip">' + esc(snippetOf(d)) + '</span></summary>' +
        '<div class="day__body">' +
        '<div class="f2">' +
        '<label class="f f--xs day__reg"><span>지역 <em>Enter로 여러 줄</em></span><textarea data-k="region" data-i="' + i + '" rows="2" placeholder="인천&#10;방콕&#10;나콘파톰">' + esc(d.region || '') + '</textarea></label>' +
        '<label class="f f--xs day__time"><span>시간 <em>두 줄까지</em></span><textarea data-k="time" data-i="' + i + '" rows="2" placeholder="전 일&#10;19:30">' + esc(d.time || '') + '</textarea></label>' +
        '</div>' +
        '<label class="f f--xs"><span>일정</span><textarea data-k="schedule" data-i="' + i + '" rows="4">' + esc(d.schedule || '') + '</textarea></label>' +
        '<label class="f f--xs"><span>식사</span><textarea data-k="meals" data-i="' + i + '" rows="2" placeholder="조: 리조트&#10;중: 리조트 한식">' + esc(d.meals || '') + '</textarea></label>' +
        '<label class="chk chk--sm"><input type="checkbox" data-k="group" data-i="' + i + '"' + (d.group ? ' checked' : '') + '> 체류일 묶기 (앞 날과 한 줄로 합침)</label>' +
        '</div></details>';
    }).join('');
    $('dayList').innerHTML = html;
  }

  /* 마지막 체류일(묶음) 인덱스 — 묶인 날이 없으면 -1 */
  function lastGroupIdx() {
    var idx = -1;
    for (var i = 0; i < state.days.length; i++) {
      if (state.days[i] && state.days[i].group) idx = i;
    }
    return idx;
  }

  /* 하루를 끼워 넣을 자리
     · 체류일 묶음이 있으면 그 묶음 끝 다음 (묶음이 하루 늘어남)
     · 없으면 귀국 전날 앞 (마지막 날은 늘 귀국일) */
  function dayInsertIndex() {
    var n = state.days.length;
    var gi = lastGroupIdx();
    if (gi >= 0) return Math.min(gi + 1, n);
    if (n <= 2) return Math.max(1, n - 1);
    return Math.max(1, n - 2);
  }

  /* 빈 칸 대신 앞 체류일의 지역·시간·일정·식사를 그대로 복사하기 위한 도우미 */
  function dayHasPlan(d) {
    return !!(d && (String(d.schedule || '').trim() || String(d.meals || '').trim()));
  }
  function copyDayFrom(src, grouped) {
    var s = src || blankDay();
    return {
      region: s.region || '',
      time: s.time || '',
      group: !!grouped,
      schedule: s.schedule || '',
      meals: s.meals || ''
    };
  }
  /* 마지막 체류일 묶음(연속 group:true 구간)에서 일정표에 실제로 보이는 내용의 날.
     묶음 안의 빈 자리표시자 날이 아니라 일정·식사가 있는 날을 뒤에서부터 찾는다. */
  function lastGroupDay() {
    var gi = lastGroupIdx();
    if (gi < 0) return null;
    var s = gi;
    while (s > 0 && state.days[s - 1] && state.days[s - 1].group) s--;
    for (var k = gi; k >= s; k--) {
      if (dayHasPlan(state.days[k])) return state.days[k];
    }
    return state.days[s] || state.days[gi] || null;
  }
  /* fromIdx 부터 앞쪽으로 일정·식사가 있는 가장 가까운 날 */
  function prevPlanDay(fromIdx) {
    var i = Math.max(0, Math.min(fromIdx, state.days.length - 1));
    for (var k = i; k >= 0; k--) {
      if (dayHasPlan(state.days[k])) return state.days[k];
    }
    return state.days[i] || null;
  }

  /* 하루를 빼낼 자리 — 체류일 묶음의 가장 뒤쪽 날.
     첫날(0)과 마지막 두 날(귀국 전날·귀국일)은 되도록 건드리지 않는다 */
  function dayCutIndex() {
    var n = state.days.length;
    if (n <= 3) return Math.max(1, n - 2);
    var gi = lastGroupIdx();
    if (gi >= 0) return Math.min(gi, n - 3);
    return Math.max(1, n - 3);
  }

  /* 칸 수를 맞춘다 — 줄어든 날은 버리지 않고 _spare 에 담아 두었다가 늘어나면 되살린다
     (당일귀국 ↔ 밤비행귀국 전환으로 하루가 줄었다 늘어도 적어 둔 내용이 살아 있음) */
  function fitDays() {
    var need = Math.max(1, dayCount());
    if (!Array.isArray(state._spare)) state._spare = [];
    var guard = 0;
    /* 늘어난 하루는 체류일 묶음 안으로 — 마지막 두 날(레이트 체크아웃·귀국일)은 그대로 둔다 */
    while (state.days.length < need && guard++ < 200) {
      var back = state._spare.pop();
      var nd = back ? dayNorm(back) : null;
      if (!state.days.length) { state.days.push(nd || blankDay()); continue; }
      var gi = lastGroupIdx();
      var ins = Math.min(dayInsertIndex(), state.days.length);
      /* 복사할 원본 — 묶음이 있으면 그 묶음(체류일) 행에 보이는 내용,
         없으면 끼워 넣을 자리 바로 앞의 체류일(광저우·일본 등) */
      var src = gi >= 0 ? lastGroupDay() : (ins > 1 ? state.days[ins - 1] : state.days[0]);
      if (!dayHasPlan(src)) {
        var near = prevPlanDay(gi >= 0 ? gi : ins - 1);
        if (near) src = near;
      }
      if (!nd) {
        /* 새 날 — 앞 체류일의 지역·시간·일정·식사를 그대로 물려받아
           묶음을 풀어도 빈 칸이 나오지 않는다 (묶음 안이면 group: true) */
        nd = copyDayFrom(src, gi >= 0);
      } else if (!dayHasPlan(nd)) {
        /* 되살린 날이 비어 있으면 직전 체류일의 내용을 그대로 채운다 */
        var cp = copyDayFrom(src, gi >= 0);
        nd.region = cp.region;
        nd.time = cp.time;
        nd.schedule = cp.schedule;
        nd.meals = cp.meals;
        nd.group = gi >= 0;
      }
      state.days.splice(ins, 0, nd);
    }
    guard = 0;
    /* 줄어든 하루는 체류일 묶음의 뒤쪽 날부터 _spare 에 담아 둔다 (되살릴 수 있게) */
    while (state.days.length > need && guard++ < 200) {
      var cut = dayCutIndex();
      if (cut < 1 || cut > state.days.length - 2) cut = Math.max(1, state.days.length - 2);
      state._spare.push(state.days.splice(cut, 1)[0]);
    }
  }

  function renderAll() {
    fitDays();
    applyFlightTimes();
    fillForm();
    renderSheet();
  }

  /* ----------------------------------------------------------------
     이벤트
     ---------------------------------------------------------------- */
  function bindText() {
    Object.keys(TEXT_FIELDS).forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('input', function () {
        var key = TEXT_FIELDS[id];
        state[key] = (id === 'fPax') ? el.value.replace(/\D/g, '') : el.value;
        scheduleRender();
      });
    });

    bindDateFields();

    /* 귀국 방식 — 당일 귀국 / 밤비행 귀국 (라디오 두 개) */
    [['fRmodeSame', false], ['fRmodeNight', true]].forEach(function (t) {
      var el = $(t[0]);
      if (!el) return;
      el.addEventListener('change', function () {
        if (!el.checked) return;
        setReturnMode(t[1]);
      });
    });

    $('fNights').addEventListener('input', function () {
      var n = parseInt(this.value, 10);
      if (!n || n < 1) return;
      state.nights = Math.min(n, 40);
      $('fEnd').value = iso(endDate());
      fitDays();
      applyFlightTimes();
      renderDayList();
      renderSheet();
      save();
    });

    $('fNoFlight').addEventListener('change', function () {
      state.noFlight = this.checked;
      $('flightBox').hidden = !!state.noFlight;
      applyFlightTimes();
      renderSheet(); save();
    });

    [['fInAirline', 'fInAirlineCustom', 'fltIn'], ['fOutAirline', 'fOutAirlineCustom', 'fltOut']].forEach(function (t) {
      $(t[0]).addEventListener('change', function () {
        var was = state[t[2]].airline;
        state[t[2]].airline = this.value === CUSTOM ? '' : this.value;
        if (t[2] === 'fltIn') followOutAirline(was);
        syncAirlineUI();
        renderSheet(); save();
      });
      $(t[1]).addEventListener('input', function () {
        var was = state[t[2]].airline;
        state[t[2]].airline = this.value;
        if (t[2] === 'fltIn') followOutAirline(was);
        syncAirlineUI();
        renderSheet(); save();
      });
    });

    [['fInRoute', 'fltIn', 'route'], ['fInDep', 'fltIn', 'dep'], ['fInArr', 'fltIn', 'arr'],
     ['fOutRoute', 'fltOut', 'route'], ['fOutDep', 'fltOut', 'dep'], ['fOutArr', 'fltOut', 'arr']].forEach(function (t) {
      var el = $(t[0]);
      if (!el) return;
      var isTime = (t[2] === 'dep' || t[2] === 'arr');
      var isRoute = (t[2] === 'route');
      el.addEventListener('input', function () {
        var v = this.value;
        if (isRoute) {
          v = planeRoute(v);
          if (this.value !== v) {
            var pos = null;
            try { pos = this.selectionStart; } catch (e) { /* 무시 */ }
            this.value = v;
            if (pos != null) { try { this.setSelectionRange(pos, pos); } catch (e2) { /* 무시 */ } }
          }
        }
        var oldOrigin = isRoute ? detectOrigin(state) : null;
        state[t[1]][t[2]] = v;
        /* IN 노선이 완성되면 OUT 이 뒤집혀 자동으로 (OUT 은 언제든 직접 고칠 수 있음) */
        if (isRoute && t[1] === 'fltIn') flipOutRoute();
        /* 노선 코드(ICN ↔ PUS …)가 바뀌면 일정표 전체 출발지·항공 노선도 함께 전환 */
        if (isRoute) {
          var newOrigin = originFromRoute(t[1], v);
          if (newOrigin && oldOrigin && oldOrigin.code !== newOrigin.code && switchOrigin(oldOrigin, newOrigin)) {
            refreshOriginUI('left');
          }
        }
        /* 시간이 다 쳐졌을 때(19:30)만 1일차·마지막 날 줄에 바로 반영 */
        if (isTime) {
          var tv = String(this.value || '').trim();
          if (!tv || /^(\d{1,2}:\d{2}|\d{3,4})$/.test(tv)) applyFlightTimes();
        }
        scheduleRender();
      });
      if (isTime) {
        el.addEventListener('change', function () {
          state[t[1]][t[2]] = this.value;
          applyFlightTimes();
          scheduleRender();
        });
      }
    });

    [['fInNext', 'fltIn'], ['fOutNext', 'fltOut']].forEach(function (t) {
      $(t[0]).addEventListener('change', function () {
        state[t[1]].next = this.checked;
        renderSheet(); save();
      });
    });

    /* 편명 (선택) — 넣으면 항공스케줄 표와 1일차/마지막 날 「출발」 줄에 (편명)으로 붙는다
       · 「도착」 줄에는 붙이지 않는다 (대표님 지시 2026-12-14)
       · 한글 자판으로 쳐서 ㅊ이 들어와도 영문 C로 되돌린다 (7ㅊ2203 → 7C2203)
       · 한글 조합 중(composition)에는 값을 건드리지 않는다 — 조합이 끊긴다 */
    [['fInNo', 'fltIn'], ['fOutNo', 'fltOut']].forEach(function (t) {
      var el = $(t[0]);
      if (!el) return;
      var composing = false;

      function putCode(code) {
        if (el.value === code) return;
        var len = el.value.length, pos = null;
        try { pos = el.selectionStart; } catch (e) { /* 무시 */ }
        el.value = code;
        if (pos != null && code.length === len) {
          try { el.setSelectionRange(pos, pos); } catch (e) { /* 무시 */ }
        }
      }

      function commit(now) {
        var code = planeCode(el.value);
        putCode(code);
        state[t[1]].no = code;
        applyFlightTimes();
        if (now) { renderSheet(); save(); } else scheduleRender();
      }

      el.addEventListener('compositionstart', function () { composing = true; });
      el.addEventListener('compositionend', function () { composing = false; commit(false); });
      el.addEventListener('input', function (e) {
        /* 한글 조합 중 — 안드로이드 크롬은 isComposing이 비어 오는 때가 있어 입력 종류로도 막는다 */
        if (composing || (e && (e.isComposing || e.inputType === 'insertCompositionText' || e.inputType === 'deleteCompositionText'))) return;
        commit(false);
      });
      el.addEventListener('change', function () { if (!composing) commit(true); });
      el.addEventListener('blur', function () { composing = false; commit(true); });
    });
  }

  function bindTimeInputs() {
    Array.prototype.forEach.call(document.querySelectorAll('input.t'), function (el) {
      el.addEventListener('input', function () {
        var d = el.value.replace(/\D/g, '').slice(0, 4);
        el.value = d.length === 4 ? d.slice(0, 2) + ':' + d.slice(2) : d;
      });
      el.addEventListener('blur', function () {
        var d = el.value.replace(/\D/g, '');
        if (d.length === 3) el.value = '0' + d.charAt(0) + ':' + d.slice(1);
      });
    });
  }

  /* ----------------------------------------------------------------
     출발일·귀국일 — 그냥 쳐도 되는 글자 칸
     · 2027-01-20 / 20270120 / 2027.01.20 / 2027/1/20 / 270120 모두 받는다
     · 칠 때는 값을 건드리지 않고(커서 튐 방지), 완성되거나 Enter·칸 밖으로 나갈 때만 YYYY-MM-DD 로 정리
     ---------------------------------------------------------------- */
  var DATE_COMPLETE = /^(\d{4}[-.\/]\d{2}[-.\/]\d{2}|\d{8}|\d{6})$/;

  function applyStart(v) {
    state.start = v;
    fitDays();
    applyFlightTimes();
    $('fStart').value = v;
    $('fEnd').value = iso(endDate());
    $('fNights').value = state.nights;
    renderDayList();
    renderSheet();
    save();
  }

  function applyEnd(v) {
    var raw = diffDays(parseDate(state.start), parseDate(v)) - (state.redeye ? 1 : 0);
    var n = raw;
    if (!(n >= 1)) n = 1;
    if (n > 40) n = 40;
    state.nights = n;
    var fixed = iso(endDate());
    $('fNights').value = state.nights;
    $('fEnd').value = fixed;
    fitDays();
    applyFlightTimes();
    renderDayList();
    renderSheet();
    save();
    if (fixed !== v) toast('박수는 1~40박까지라 귀국일을 ' + fixed + '로 맞췄습니다.');
  }

  function bindDateFields() {
    [['fStart', 'fStartCal', 'fStartPick', applyStart, 'fStart'],
     ['fEnd', 'fEndCal', 'fEndPick', applyEnd, 'fEnd']].forEach(function (t) {
      var el = $(t[0]), cal = $(t[1]), pick = $(t[2]), apply = t[3], id = t[4];
      if (!el) return;

      function fallback() {
        return id === 'fStart' ? (state.start || '') : iso(endDate());
      }

      /* 다 친 날짜·Enter·칸 밖으로 나감 → 정리해서 반영. 못 읽는 글씨면 지금 날짜로 되돌림 */
      function commit() {
        var typed = el.value.trim();
        var v = looseDate(typed);
        if (v) { apply(v); return; }
        el.value = fallback();
        if (typed) toast('날짜는 2027-01-20 처럼 넣어 주세요.');
      }

      el.addEventListener('input', function () {
        var s = el.value.trim();
        if (!DATE_COMPLETE.test(s)) return;   /* 「2027-0」 처럼 아직 치는 중 — 그대로 둔다 */
        var v = looseDate(s);
        if (!v) return;
        apply(v);
      });

      el.addEventListener('blur', commit);
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); commit(); }
      });

      /* 오른쪽 끝 작은 달력 버튼 — 원할 때만 달력으로 */
      if (!cal || !pick) return;
      cal.addEventListener('mousedown', function (e) { e.preventDefault(); });
      cal.addEventListener('click', function () {
        var cur = looseDate(el.value) || fallback();
        if (cur) pick.value = cur;
        var opened = false;
        try {
          if (typeof pick.showPicker === 'function') { pick.showPicker(); opened = true; }
        } catch (err) { opened = false; }
        if (!opened) {
          pick.classList.add('is-live');
          try { pick.focus(); } catch (err) { /* 무시 */ }
        }
      });
      pick.addEventListener('change', function () {
        pick.classList.remove('is-live');
        if (!pick.value) return;
        apply(pick.value);
      });
      pick.addEventListener('blur', function () { pick.classList.remove('is-live'); });
    });
  }

  function bindDays() {
    var box = $('dayList');
    box.addEventListener('input', function (e) {
      var el = e.target, i = +el.getAttribute('data-i'), k = el.getAttribute('data-k');
      if (isNaN(i) || !k || k === 'group') return;
      state.days[i][k] = el.value;
      /* 1일차 지역 첫 줄을 알려진 출발 도시로 바꾸면 일정표 전체 + 항공 노선 연동 */
      if (i === 0 && k === 'region' && maybeSwitchOriginFromRegion()) refreshOriginUI('left');
      var card = el.closest('.day');
      if (card) {
        var snip = card.querySelector('.day__snip');
        if (snip) snip.textContent = snippetOf(state.days[i]);
      }
      scheduleRender();
    });
    box.addEventListener('change', function (e) {
      var el = e.target, i = +el.getAttribute('data-i'), k = el.getAttribute('data-k');
      if (k !== 'group') return;
      state.days[i].group = el.checked;
      renderDayList();
      renderSheet(); save();
    });
    box.addEventListener('toggle', function (e) {
      var card = e.target;
      if (!card.classList || !card.classList.contains('day')) return;
      var i = +card.getAttribute('data-i');
      if (card.open) openSet[i] = true; else delete openSet[i];
    }, true);
  }

  var PRESET_NAMES = {
    dynasty: '태국 · 다이너스티',
    ncr: '태국 · NCR',
    lobburi_narai: '태국 · 롭부리13+나라이힐',
    sirarcha: '태국 · 시라차 4색',
    bangkok_market: '태국 · 방콕 골프마켓',
    thanarat: '태국 · 후아힌 타나랏',
    ayutthaya: '태국 · 아유타야',
    pattaya_value: '태국 · 파타야 실속',
    pattaya_prestige: '태국 · 파타야 품격',
    kkj: '일본 · 기타큐슈 벳부',
    fuzhou_3color: '중국 · 푸저우 3색',
    xiamen_3color: '중국 · 하문 3색',
    guangzhou_holiday: '중국 · 광저우 홀리데이',
    kota_nexus: '말레이시아 · 코타키나발루 넥서스',
    blank: '빈 일정표'
  };
  var COUNTRY_NAMES = { all: '전체', thailand: '태국', chiangmai: '치앙마이', japan: '일본', china: '중국', malaysia: '말레이시아' };

  /* 지금 고쳐 쓰고 있는 기본 템플릿 키 — 왼쪽 템플릿 버튼을 누르면 기록하고 「💾 기본 템플릿 저장」이 이 키로 덮어쓴다 */
  var activePresetKey = null;

  function isPresetKey(k) { return !!(k && k !== 'blank' && PRESETS[k] && PRESET_NAMES[k]); }

  /* 왼쪽 템플릿 목록에서 지금 수정 중인 템플릿을 표시하고 저장 버튼 설명을 맞춘다 */
  function presetMarkActive() {
    Array.prototype.forEach.call(document.querySelectorAll('#presetList [data-preset]'), function (b) {
      b.classList.toggle('is-on', !!activePresetKey && b.getAttribute('data-preset') === activePresetKey);
    });
    var btn = $('btnPresetSave');
    if (btn) {
      var nm = activePresetKey && PRESET_NAMES[activePresetKey];
      btn.title = nm
        ? '지금 내용을 「' + nm + '」 기본 템플릿에 덮어씁니다'
        : '먼저 왼쪽에서 기본 템플릿을 불러온 뒤 저장할 수 있습니다';
    }
  }

  function setActivePreset(k) {
    activePresetKey = isPresetKey(k) ? k : null;
    presetMarkActive();
  }

  /* 나라 탭 — 고른 나라의 템플릿만 보여 준다. 「빈 일정표」는 탭과 상관없이 늘 아래에 */
  function presetFilter(country) {
    var c = COUNTRY_NAMES[country] ? country : 'all';
    Array.prototype.forEach.call(document.querySelectorAll('#presetTabs .ptab'), function (t) {
      var on = t.getAttribute('data-country') === c;
      t.classList.toggle('is-on', on);
      t.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var shown = 0;
    Array.prototype.forEach.call(document.querySelectorAll('#presetList [data-preset]'), function (b) {
      var ok = (c === 'all') || (b.getAttribute('data-country') === c);
      b.hidden = !ok;
      if (ok) shown++;
    });
    var empty = $('presetEmpty');
    if (c !== 'all' && !shown) {
      empty.textContent = '아직 등록된 ' + COUNTRY_NAMES[c] + ' 템플릿이 없습니다. 아래 「빈 일정표」로 새로 시작하세요.';
      empty.hidden = false;
    } else {
      empty.hidden = true;
    }
  }

  /* 빈 일정표로 새로 시작 — 템플릿 「＋ 빈 일정표」와 복구 안내의 「새로 시작」이 함께 쓴다 */
  function startBlank() {
    state = blankState();
    setActivePreset(null);
    openSet = { 0: true };
    savedCurId = null;
    savedCurTitle = '';
    savedTitleDirty = false;
    if ($('savedTitle')) $('savedTitle').value = '';
    renderAll();
    save();
    savedSyncUI();
    savedRenderList();
    asHideNotice();
  }

  /* ----------------------------------------------------------------
     비교 견적 — 「현재 고객·날짜·항공 유지」
     · 체크하고 다른 골프장을 누르면 고객·인원·출발일·박수·항공은 그대로 두고,
       그 상품의 내용(제목·안내문·포함·불포함·특징·미팅·호텔·일정표)만 갈아 끼운다.
     · 박수는 보존한 값을 그대로 두고 fitDays() 로 다시 맞춰,
       체류일 묶음이 늘어나거나 줄어도 마지막 두 날(레이트 체크아웃·귀국일)은 지킨다.
     ---------------------------------------------------------------- */
  var KEEP_KEYS = ['recipient', 'sender', 'pax', 'start', 'nights', 'redeye', 'noFlight'];

  function keepBaseOn() {
    var cb = $('fKeepBase');
    return !!(cb && cb.checked);
  }

  function presetWithKeepBase(k) {
    var keep = {};
    KEEP_KEYS.forEach(function (f) {
      keep[f] = (state[f] === undefined) ? undefined : clone(state[f]);
    });
    keep.fltIn = clone(state.fltIn || {});
    keep.fltOut = clone(state.fltOut || {});
    var next = clone(PRESETS[k]);
    KEEP_KEYS.forEach(function (f) {
      if (keep[f] !== undefined && keep[f] !== null) next[f] = keep[f];
    });
    /* 항공은 통째로 보존 — 템플릿의 노선·편명·시간이 다시 돌아오지 않게 */
    next.fltIn = keep.fltIn;
    next.fltOut = keep.fltOut;
    return next;
  }

  function bindPresets() {
    /* 토글 — 한 번 체크하면 다른 템플릿을 눌러도 그대로 남아 연속 비교가 된다 */
    var kb = $('fKeepBase');
    if (kb) kb.addEventListener('change', function () {
      var box = $('keepBaseBox');
      if (box) box.classList.toggle('is-on', kb.checked);
      toast(kb.checked
        ? '이제 다른 골프장을 눌러도 고객·날짜·항공은 그대로 둡니다.'
        : '템플릿을 누르면 그 상품의 기본 고객·날짜로 새로 엽니다.', 'ok');
    });
    Array.prototype.forEach.call(document.querySelectorAll('#presetTabs .ptab'), function (t) {
      t.addEventListener('click', function () { presetFilter(t.getAttribute('data-country')); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-preset]'), function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-preset');
        closePop();
        if (k === 'blank') { startBlank(); toast('빈 일정표로 새로 시작합니다.', 'ok'); return; }
        /* 고객·날짜·항공 유지 — 빈 일정표에는 적용하지 않는다 */
        var keep = keepBaseOn() && !!PRESETS[k];
        state = keep ? presetWithKeepBase(k) : clone(PRESETS[k]);
        /* 템플릿을 불러올 때마다 제목 밑 안내문 날짜를 오늘로 (고객·날짜 유지 비교 견적도 새 템플릿 안내문 사용) */
        applyTodayNotice(state);
        setActivePreset(k);
        openSet = { 0: true };
        if (state.days.length) openSet[0] = true;
        /* 템플릿을 불러오면 새 일정표로 시작 (저장본과의 연결 끊기 — 비교 견적이 원본을 덮지 않게) */
        savedCurId = null;
        savedCurTitle = '';
        savedTitleDirty = false;
        renderAll();
        save();
        savedSyncUI();
        savedRenderList();
        asHideNotice();
        var nm = PRESET_NAMES[k] || k;
        toast(keep
          ? '「' + nm + '」으로 바꿨습니다 (고객·날짜·항공 유지)'
          : '「' + nm + '」 템플릿을 불러왔습니다.', 'ok');
      });
    });
  }

  /* ----------------------------------------------------------------
     저장 / 복원 · 자동 임시 저장 (localStorage)
     · DB(public.itineraries)는 건드리지 않고, 브라우저 단위로만 작업 유실을 막는다.
     · state + updatedAt + 어느 저장본을 고치던 중이었는지(savedId·제목)를 함께 담아
       복구한 뒤 「수정 저장」을 눌러도 새 문서가 아니라 원래 문서를 덮어쓰게 한다.
     ---------------------------------------------------------------- */
  var AS_DEBOUNCE = 400;
  var asShownAt = '';
  var asReady = false;

  function asClock(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); }

  function asPayload() {
    var box = $('savedTitle');
    return {
      v: 1,
      updatedAt: new Date().toISOString(),
      savedId: savedCurId || null,
      savedTitle: savedCurTitle || '',
      savedTitleDirty: !!savedTitleDirty,
      presetKey: activePresetKey || '',
      titleBox: box ? box.value : '',
      state: state
    };
  }

  function asWrite() {
    if (!state) return null;
    var o = asPayload();
    try { localStorage.setItem(AS_KEY, JSON.stringify(o)); } catch (e) { /* 저장 불가 */ }
    asShownAt = o.updatedAt;
    asPaint();
    return o;
  }

  /* 왼쪽 아래 작은 상태 줄 — 마지막으로 이 브라우저에 담은 시각 */
  function asPaint() {
    var el = $('autosave');
    if (!el) return;
    var at = asShownAt ? new Date(asShownAt) : null;
    el.textContent = '작업 내용은 이 브라우저에 자동 임시 저장됩니다' +
      (at && !isNaN(at.getTime()) ? ' · 마지막 ' + asClock(at) : '');
  }

  function asNoticeText(at, title) {
    var d = at ? new Date(at) : null;
    var hm = '', lead = '방금 전';
    if (d && !isNaN(d.getTime())) {
      hm = asClock(d);
      var now = new Date();
      if (d.toDateString() === now.toDateString()) {
        lead = (now - d) < 10 * 60000 ? '방금 전' : '오늘 ' + hm + '에';
      } else {
        lead = (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm + '에';
      }
    }
    var t = lead + (lead === '방금 전' && hm ? ' (' + hm + ')' : '') + ' 임시 저장본을 복구했습니다';
    if (title) t += ' · ' + title;
    return t;
  }

  function asShowNotice(at, title) {
    var bar = $('asBar');
    if (!bar) return;
    var el = $('asBarText');
    if (el) el.textContent = asNoticeText(at, title);
    bar.hidden = false;
  }

  function asHideNotice() {
    var bar = $('asBar');
    if (bar) bar.hidden = true;
  }

  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(save, AS_DEBOUNCE);
  }
  function save() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    if (!state) return;
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { /* 저장 불가 */ }
    asWrite();
  }
  /* 창을 닫거나 다른 관리자 메뉴로 넘어가는 순간 — 남은 타이핑까지 지금 담는다 */
  function asFlush() {
    if (!asReady) return;
    try { save(); } catch (e) { /* 저장 불가 */ }
  }

  function load() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return null;
      var st = normalizeState(JSON.parse(raw));
      if (!st) return null;
      var before = st.booking;
      upgradeBooking(st);
      if (st.booking !== before) {
        try { localStorage.setItem(LS_KEY, JSON.stringify(st)); } catch (e) { /* 저장 불가 */ }
      }
      return st;
    } catch (e) { return null; }
  }

  /* 임시 저장본 읽기 — state 에 더해 저장본 연결(savedId·제목)과 시각까지 */
  function loadAutosave() {
    try {
      var raw = localStorage.getItem(AS_KEY);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || !o.state) return null;
      var st = normalizeState(o.state);
      if (!st) return null;
      upgradeBooking(st);
      return {
        state: st,
        updatedAt: o.updatedAt || '',
        savedId: o.savedId || null,
        savedTitle: typeof o.savedTitle === 'string' ? o.savedTitle : '',
        savedTitleDirty: !!o.savedTitleDirty,
        presetKey: typeof o.presetKey === 'string' ? o.presetKey : '',
        titleBox: typeof o.titleBox === 'string' ? o.titleBox : ''
      };
    } catch (e) { return null; }
  }

  /* 예약안내 확정(2026-12-14) 이전 기본값이 그대로 저장돼 있으면 새 기본값으로 올린다.
     대표님이 직접 고친 문구는 옛 기본값과 완전히 같을 때만 바꾼다. */
  var OLD_SENDER = '준투어 신상훈';
  var OLD_BOOKING = [
    '· 예약금 1인 10만원 입금 부탁드립니다.\n· 잔금은 여행 출발 15일 전까지 입금해 주셔야 합니다.\n· 여권사본을 보내 주세요.\n· 국민은행 279802-04-072058 신상훈\n· 농협 031-215-18722-08 ㈜준투어',
    '· 여권사본 + 항공스케줄 알려주세요.\n· 예약금 1인 10만원 입금 부탁드립니다.\n· 잔금은 여행 출발 15일 전까지 입금해 주셔야 합니다.\n· 국민은행 279802-04-072058 신상훈\n· 농협 031-215-18722-08 ㈜준투어'
  ];
  function upgradeBooking(s) {
    var t = String(s.booking || '').replace(/\r\n/g, '\n').trim();
    if (t === OLD_BOOKING[0]) s.booking = BOOKING_DEFAULT;
    else if (t === OLD_BOOKING[1]) s.booking = BOOKING_SIRARCHA;
    return s;
  }

  /* 예전에 저장된 일정표(localStorage·DB)에 빠진 칸을 기본값으로 맞춤 */
  function dayNorm(d) {
    return {
      region: typeof d.region === 'string' ? d.region : '',
      time: typeof d.time === 'string' ? d.time : '',
      group: !!d.group,
      schedule: typeof d.schedule === 'string' ? d.schedule : '',
      meals: typeof d.meals === 'string' ? d.meals : ''
    };
  }

  /* 불러온 일정표에 예전처럼 「도착」 줄까지 붙어 있는 편명 꼬리를 벗긴다 */
  function normalizeFlightLines(s) {
    if (!s || !s.days || !s.days.length) return;
    stripArrivalCodes(s.days[0]);
    if (s.days.length > 1) stripArrivalCodes(s.days[s.days.length - 1]);
  }

  function normalizeState(s) {
    if (!s || !Array.isArray(s.days) || !s.start) return null;
    if (!s.fltIn) s.fltIn = { airline: '', route: '', dep: '', arr: '', no: '', next: false };
    if (!s.fltOut) s.fltOut = { airline: '', route: '', dep: '', arr: '', no: '', next: false };
    s.fltIn.no = planeCode(s.fltIn.no);
    s.fltOut.no = planeCode(s.fltOut.no);
    /* 날짜가 읽을 수 없는 값이면(예전 오류) 오늘로 맞춰 둔다 — 화면이 조용히 다른 날짜로 가는 것을 막음 */
    var st = looseDate(s.start);
    s.start = st || iso(new Date());
    if (typeof s.sender !== 'string') s.sender = '';
    /* 레터헤드에 이미 「대표 신상훈」이 크게 들어가므로 예전 기본값 발신 줄은 비운다 */
    else if (s.sender.trim() === OLD_SENDER) s.sender = '';
    /* 「팀명」 칸은 없앴다 — 예전에 저장된 값이 남아 있어도 무시하고 지운다 */
    delete s.teamName;
    if (typeof s.nights !== 'number' || s.nights < 1) s.nights = 4;
    if (typeof s.redeye !== 'boolean') s.redeye = true;
    s.days = s.days.map(dayNorm);
    normalizeFlightLines(s);
    return s;
  }

  /* ----------------------------------------------------------------
     토스트
     ---------------------------------------------------------------- */
  var toastTimer = null;
  function toast(msg, kind) {
    var el = $('toast');
    el.textContent = msg;
    el.className = 'toast on' + (kind ? ' toast--' + kind : '');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast' + (kind ? ' toast--' + kind : ''); }, 5200);
  }

  /* ----------------------------------------------------------------
     캡처
     ---------------------------------------------------------------- */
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
    return new Promise(function (r) {
      requestAnimationFrame(function () { requestAnimationFrame(r); });
    });
  }

  function makeCanvas() {
    return ensureLib().then(function () {
      blurActive();
      closePop();
      renderSheet();
      var fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready.catch(function () { }) : Promise.resolve();
      return Promise.all([fontsReady, waitImages(), nextFrame()]);
    }).then(function () {
      var el = $('sheet');
      document.documentElement.classList.add('capturing');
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
        return canvas;
      }, function (err) {
        document.documentElement.classList.remove('capturing');
        throw err;
      });
    });
  }

  function fileBase() {
    var d = (state.start || '').replace(/-/g, '');
    var who = (state.recipient || '').replace(/[\\/:*?"<>|\s]/g, '');
    return '준투어 일정표 ' + d + (who ? ' ' + who : '');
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
      Promise.resolve().then(fn).then(done, function (err) {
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
      if (result === 'ok') {
        toast('이미지가 복사됐습니다. 카카오톡 대화창에서 Ctrl+V 하세요.', 'ok');
      } else {
        toast('이 브라우저는 이미지 복사를 막습니다. PNG로 내려받았으니 카톡에 사진첨부(또는 끌어다 놓기) 해 주세요.', 'warn');
      }
    });
  }

  function saveJpg() {
    return makeCanvas().then(function (canvas) {
      downloadCanvas(canvas, 'image/jpeg');
      toast('JPG로 저장했습니다.', 'ok');
    });
  }
  function savePng() {
    return makeCanvas().then(function (canvas) {
      downloadCanvas(canvas, 'image/png');
      toast('PNG로 저장했습니다.', 'ok');
    });
  }

  /* ----------------------------------------------------------------
     카톡용 텍스트
     ---------------------------------------------------------------- */
  function buildText() {
    var L = [];
    if ((state.title || '').trim()) L.push('▶ ' + state.title.trim());
    if ((state.notice || '').trim()) L.push(state.notice.trim());
    L.push('');

    var pax = parseInt(state.pax, 10);
    if ((state.recipient || '').trim()) {
      L.push('수신 : ' + state.recipient.trim() + (pax > 0 ? ' / ' + pax + '명' : ''));
    }
    L.push('일정 : ' + rangeText() + ' / ' + periodText());
    if ((state.price || '').trim()) L.push('여행요금 : ' + state.price.trim());

    if (!state.noFlight) {
      [['IN', state.fltIn], ['OUT', state.fltOut]].forEach(function (t) {
        var leg = t[1];
        if (!leg.dep && !leg.arr && !leg.route) return;
        var line = '항공 : ' + t[0] + ' ' + flightDate(t[0]) + ' ' + (leg.route || '') + ' ' + (leg.airline || '') + (leg.no ? ' ' + leg.no : '') + ' ';
        if (leg.dep || leg.arr) {
          line += fmtTime(leg.dep) + ' → ' + fmtTime(leg.arr) + (leg.next ? ' (+1일)' : '');
        }
        L.push(line.replace(/\s+$/, ''));
      });
    }

    [['포함사항', state.includes], ['불포함 사항', state.excludes], ['예약 안내', state.booking],
     ['특 징', state.features], ['공항 미팅', state.meeting], ['호텔 주소', state.hotel]].forEach(function (s) {
      if (!(s[1] || '').trim()) return;
      L.push('');
      L.push('[' + s[0] + ']');
      L.push(String(s[1]).trim());
    });

    var rows = groupRows();
    if (rows.length) {
      L.push('');
      L.push('[일정]');
      rows.forEach(function (r) {
        var d = r.data || blankDay();
        var head = dayCellLabel(r);
        if ((d.region || '').trim()) head += ' · ' + regionLine(d.region);
        if ((d.time || '').trim()) head += ' · ' + String(d.time).split(/\s*\n\s*/).filter(Boolean).join(' / ');
        L.push(head);
        String(d.schedule || '').split('\n').forEach(function (ln) {
          if (ln.trim()) L.push('  ' + ln.trim());
        });
        if ((d.meals || '').trim()) {
          L.push('  식사 · ' + d.meals.split('\n').map(function (x) { return x.trim(); }).filter(Boolean).join(' / '));
        }
      });
    }

    if ((state.footnote || '').trim()) { L.push(''); L.push(state.footnote.trim()); }
    return L.join('\n').replace(/\n{3,}/g, '\n\n');
  }

  function copyText() {
    var text = buildText();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast('일정표 텍스트를 복사했습니다. 카톡에 붙여넣기 하세요.', 'ok');
      }, fallbackCopy);
    } else {
      fallbackCopy();
    }
    function fallbackCopy() {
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
      toast(ok ? '일정표 텍스트를 복사했습니다.' : '복사가 막혔습니다. 브라우저 주소창이 https인지 확인해 주세요.', ok ? 'ok' : 'warn');
    }
  }

  /* ================================================================
     내 저장 일정표 — 관리자 DB (Supabase public.itineraries)
     · admin.html·settlement.html·hq.html 과 같은 로그인 세션을 그대로 씀
       (같은 사이트·같은 프로젝트라 localStorage 세션이 공유됨)
     · RLS: public.is_admin() 만 select/insert/update/delete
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

  function customerOf() {
    return String(state && state.recipient || '').replace(/고객님|고객|님/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function yymmdd(d) { return String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate()); }
  function dateWords(d) {
    var a = iso(d), b = ymd(d), c = yymmdd(d);
    return [c, a, b, c.slice(0, 2) + '.' + c.slice(2, 4) + '.' + c.slice(4, 6)];
  }

  var TITLE_STOP = { '태국': 1, '일본': 1, '중국': 1, '골프': 1, '골프리조트': 1, '리조트': 1, '골프장': 1, '여행': 1, '일정표': 1, '투어': 1, '준투어': 1, '매일': 1, '다른': 1, 'and': 1, 'or': 1 };

  /* 제목 끝에 붙는 핵심어 — 제목에서 먼저, 없으면 일정 문구의 골프장·리조트 이름에서 */
  function titleKey() {
    var t = String(state && state.title || '').replace(/[()\[\]{}·,\/|]/g, ' ').replace(/\s+/g, ' ').trim();
    var toks = t ? t.split(' ') : [];
    for (var i = 0; i < toks.length; i++) {
      var w = toks[i];
      if (w.length < 2 || TITLE_STOP[w.toLowerCase()]) continue;
      return w.replace(/(골프리조트|골프장|리조트|CC|cc)$/g, '') || w;
    }
    var all = (state.days || []).map(function (d) { return (d.schedule || '') + ' ' + (d.region || ''); }).join('\n');
    var m = all.match(/([가-힣A-Za-z]{2,12})\s*(?:CC|cc|씨씨|골프장|리조트)/);
    if (m) return m[1];
    var reg = regionLine((state.days && state.days[0] && state.days[0].region) || '').split(' / ').pop();
    return reg;
  }

  /* 270110 신상훈 4명 5박7일 다이너스티 */
  function autoTitle() {
    var d = parseDate(state.start);
    var who = customerOf();
    var pax = String(state.pax || '').replace(/\D/g, '');
    var parts = [yymmdd(d)];
    if (who) parts.push(who);
    if (pax) parts.push(pax + '명');
    parts.push(state.nights + '박' + dayCount() + '일');
    var key = titleKey();
    if (key) parts.push(key);
    return parts.join(' ');
  }

  function refreshAutoTitle(force) {
    var el = $('savedTitle');
    if (!el || savedTitleDirty) {
      if (!force) return;
      savedTitleDirty = false;
    }
    el.value = autoTitle();
  }

  function buildSearchText(title) {
    var hay = [title, customerOf(), state.title, state.price, state.hotel];
    dateWords(parseDate(state.start)).forEach(function (w) { hay.push(w); });
    dateWords(endDate()).forEach(function (w) { hay.push(w); });
    (state.days || []).forEach(function (d) { hay.push(d.region, d.schedule, d.meals); });
    return hay.join(' ').replace(/\s+/g, ' ').trim().slice(0, 7800);
  }

  function payloadFor(title) {
    var pax = parseInt(String(state.pax || '').replace(/\D/g, ''), 10);
    return {
      title: title,
      customer_name: customerOf(),
      start_date: state.start || null,
      pax: isNaN(pax) ? null : pax,
      nights: typeof state.nights === 'number' ? state.nights : null,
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

  /* 날짜·고객명·골프장 검색 — 띄어쓰기한 말은 모두 들어 있어야 함 */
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
        ? '검색 결과가 없습니다.<br>다른 말(날짜·고객명·골프장)로 찾아보세요.'
        : '아직 저장한 일정표가 없습니다.<br>위 제목을 확인하고 「새로 저장」을 눌러 주세요.') + '</div>';
    } else {
      box.innerHTML = rows.map(function (r) {
        var meta = [];
        if (r.start_date) meta.push('출발 ' + fmtShortDate(r.start_date));
        if (r.pax) meta.push(r.pax + '명');
        if (r.nights) meta.push(r.nights + '박');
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
    var res = await sb.from('itineraries')
      .select('id,title,customer_name,start_date,pax,nights,search_text,updated_at')
      .order('updated_at', { ascending: false })
      .limit(500);
    if (res.error) {
      savedRows = [];
      savedRenderList();
      $('savedInfo').textContent = '저장된 일정표를 불러오지 못했습니다. ' + (res.error.message || '');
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
      savedShowGate((sbUser && sbUser.email ? sbUser.email + ' 계정은 관리자로 등록되어 있지 않습니다.' : '관리자 계정으로 로그인해 주세요.'));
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
    $("savedPw").value = '';
    await savedEnter(res.data && res.data.session ? res.data.session.user : null);
  }

  async function savedLogout() {
    try { if (sb) await sb.auth.signOut(); } catch (e) {}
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
    asWrite();
  }

  async function savedSave(mode) {
    if (!sbAdmin) { savedShowGate('관리자로 로그인해 주세요.'); return; }
    if (savedBusy) return;
    var title = ($('savedTitle').value || '').trim();
    if (!title) {
      title = autoTitle();
      $('savedTitle').value = title;
      savedTitleDirty = false;
    }
    if (!title) { toast('저장 제목을 넣어 주세요.', true); return; }
    if (title.length > 160) title = title.slice(0, 160);

    var dup = null;
    if (mode === 'insert') {
      dup = savedRows.filter(function (r) { return String(r.title || '').toLowerCase() === title.toLowerCase(); })[0] || null;
      if (dup && !confirm('「' + title + '」 으로 저장된 일정표가 이미 있습니다.\n지금 내용으로 덮어쓸까요?')) return;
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
      res = await sb.from('itineraries').update(payload).eq('id', savedCurId).select('id,title').single();
      /* 복구한 임시 저장본이 가리키던 문서가 그 사이 지워졌으면 새 문서로 저장한다 */
      if (res.error) {
        var em = String((res.error.code || '') + ' ' + (res.error.message || ''));
        if (/PGRST116|0 rows|no rows|JSON object requested/i.test(em)) {
          res = await sb.from('itineraries').insert(payload).select('id,title').single();
        }
      }
    } else if (dup) {
      res = await sb.from('itineraries').update(payload).eq('id', dup.id).select('id,title').single();
    } else {
      res = await sb.from('itineraries').insert(payload).select('id,title').single();
    }

    savedBusy = false;
    btn.disabled = false;
    $('btnSaveAs').disabled = false;
    btn.textContent = label;

    if (res.error || !res.data) {
      toast('저장하지 못했습니다. ' + ((res.error && res.error.message) || ''), true);
      return;
    }
    savedCurId = res.data.id;
    savedCurTitle = res.data.title;
    $('savedTitle').value = savedCurTitle;
    savedTitleDirty = true;
    savedSyncUI();
    savedSnapNow();
    await savedReload();
    /* DB에 들어갔으니 임시 저장본도 같은 문서·같은 시각으로 갱신 — 유실 안내를 남기지 않는다 */
    asWrite();
    asHideNotice();
    toast('저장했습니다 — 「' + savedCurTitle + '」', 'ok');
  }

  async function savedLoad(id) {
    if (!sbAdmin || savedBusy) return;
    if (savedDirty() && !confirm('아직 저장하지 않은 수정 내용이 있습니다.\n불러오면 지금 화면이 바뀝니다. 계속할까요?')) return;
    savedBusy = true;
    var res = await sb.from('itineraries').select('id,title,data').eq('id', id).single();
    savedBusy = false;
    if (res.error || !res.data) {
      toast('불러오지 못했습니다. ' + ((res.error && res.error.message) || ''), true);
      return;
    }
    var s = normalizeState(res.data.data);
    if (!s) { toast('저장된 내용을 읽지 못했습니다.', true); return; }
    state = s;
    setActivePreset(null);
    openSet = { 0: true };
    savedCurId = res.data.id;
    savedCurTitle = res.data.title;
    $('savedTitle').value = savedCurTitle;
    savedTitleDirty = true;
    renderAll();
    save();
    savedSnapNow();
    savedSyncUI();
    savedRenderList();
    asHideNotice();
    toast('「' + savedCurTitle + '」 을 불러왔습니다.', 'ok');
  }

  async function savedDelete(id) {
    if (!sbAdmin || savedBusy) return;
    var row = savedRows.filter(function (r) { return r.id === id; })[0];
    if (!confirm('「' + (row ? row.title : '이 일정표') + '」 을(를) 삭제할까요?\n삭제하면 되돌릴 수 없습니다.')) return;
    savedBusy = true;
    var res = await sb.from('itineraries').delete().eq('id', id);
    savedBusy = false;
    if (res.error) { toast('삭제하지 못했습니다. ' + res.error.message, true); return; }
    if (savedCurId === id) {
      savedCurId = null;
      savedCurTitle = '';
      savedSyncUI();
      asWrite();
    }
    await savedReload();
    toast('삭제했습니다.', 'ok');
  }

  /* ================================================================
     기본 템플릿 저장 — public.itinerary_presets
     · 14개 기본 템플릿(PRESETS) 중 하나를 불러와 고친 뒤, 그 템플릿 자체를 덮어쓴다.
     · SELECT 는 anon·authenticated 모두 허용 → 페이지를 열 때마다 저장본을 PRESETS 위에 얹는다
     · INSERT/UPDATE/DELETE 는 public.is_admin() 만
     ================================================================ */
  var presetSaving = false;
  var presetFreshDefault = false;   /* 이 기기로 처음 열어 코드 기본값(다이너스티)으로 시작했는지 */
  var presetFreshSnap = '';         /* 그 직후 화면 내용 — 사용자가 손대지 않았을 때만 DB 기본 템플릿으로 맞춘다 */

  /* DB에 저장된 기본 템플릿 한 줄을 PRESETS[key] 위에 덮어쓴다 */
  function presetApplyRow(row) {
    var k = row && row.preset_key;
    if (!isPresetKey(k)) return false;
    var st = normalizeState(clone(row.state));
    if (!st) return false;
    upgradeBooking(st);
    /* DB에 저장된 기본 템플릿의 안내문 날짜도 오늘로 맞춘다 */
    PRESETS[k] = applyTodayNotice(st);
    return true;
  }

  async function presetRemoteLoad() {
    if (!sb) return false;
    try {
      var res = await sb.from('itinerary_presets').select('preset_key,state,updated_at');
      if (res.error || !res.data) return false;
      res.data.forEach(presetApplyRow);
      /* 새 기기로 처음 열었고 아직 손대지 않았으면, 방금 덮어쓴 기본 다이너스티로 화면을 맞춘다 */
      if (presetFreshDefault && JSON.stringify(state) === presetFreshSnap) {
        state = applyTodayNotice(clone(PRESETS.dynasty));
        renderAll();
        save();
        savedSnapNow();
      }
      return true;
    } catch (e) { return false; }
  }

  async function presetSave() {
    var k = activePresetKey;
    if (!isPresetKey(k)) {
      toast('먼저 왼쪽에서 기본 템플릿을 불러온 뒤 저장해 주세요.', 'warn');
      return;
    }
    if (!sb || !sbAdmin) {
      toast('기본 템플릿을 저장하려면 관리자로 로그인해 주세요.', 'warn');
      var gate = $('savedGate');
      if (gate && !gate.hidden) {
        savedMsg('기본 템플릿을 저장하려면 관리자로 로그인해 주세요.');
        var card = $('savedCard');
        if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        var em = $('savedEmail');
        if (em) em.focus({ preventScroll: true });
      }
      return;
    }
    if (presetSaving) return;
    var nm = PRESET_NAMES[k];
    if (!confirm('「' + nm + '」 기본 템플릿을 현재 내용으로 덮어쓸까요?\n저장하면 앞으로 이 템플릿을 불러올 때 지금 내용이 나옵니다.')) return;

    presetSaving = true;
    var btn = $('btnPresetSave');
    var label = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = '저장 중…'; }

    var snap = clone(state);
    var res;
    try {
      res = await sb.from('itinerary_presets')
        .upsert({ preset_key: k, state: snap }, { onConflict: 'preset_key' })
        .select('preset_key,updated_at')
        .single();
    } catch (e) { res = { error: e }; }

    presetSaving = false;
    if (btn) { btn.disabled = false; btn.textContent = label; }

    if (!res || res.error) {
      toast('기본 템플릿을 저장하지 못했습니다. ' + ((res && res.error && res.error.message) || ''), 'warn');
      return;
    }
    /* 이 화면에서도 바로 다음에 이 템플릿을 다시 불러올 때 저장본이 나오게 */
    var st = normalizeState(clone(snap));
    if (st) { upgradeBooking(st); PRESETS[k] = applyTodayNotice(st); }
    toast('「' + nm + '」 기본 템플릿을 저장했습니다.', 'ok');
  }

  function initSaved() {
    if (!window.supabase || !window.supabase.createClient) {
      savedShowGate('데이터 연결 모듈을 불러오지 못했습니다. 새로고침해 주세요.');
      return;
    }
    sb = window.supabase.createClient(SB_URL, SB_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });

    /* 기본 템플릿 최신 저장본을 불러온다 (로그인과 상관없이 읽기 가능) */
    presetRemoteLoad();

    $('savedLoginForm').addEventListener('submit', savedLogin);
    $('savedLogout').addEventListener('click', savedLogout);
    $('savedTitle').addEventListener('input', function () { savedTitleDirty = true; });
    $('savedTitleAuto').addEventListener('click', function () { refreshAutoTitle(true); });
    $('btnSaveDb').addEventListener('click', function () { savedSave(savedCurId ? 'update' : 'insert'); });
    $('btnSaveAs').addEventListener('click', function () { savedSave('insert'); });
    $('savedDetach').addEventListener('click', function () {
      savedCurId = null;
      savedCurTitle = '';
      savedTitleDirty = false;
      refreshAutoTitle(true);
      savedSyncUI();
      savedRenderList();
      asWrite();
      asHideNotice();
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

    sb.auth.onAuthStateChange(function (ev, sess) {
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

  /* ----------------------------------------------------------------
     오늘의 환율 — 미국 달러 · 태국 바트 · 일본 엔 (현찰 살 때 기준)
     공개 환율 API(무료·CORS 허용)를 브라우저에서 바로 부른다.
     1차 실패하면 2차, 3차까지 넘어가고, 모두 실패하면 마지막 저장값을 보여 준다.
     API가 주는 값은 매매기준율이므로, 화면에 보여 줄 때 하나은행 현찰 살 때
     수수료율(USD·JPY +1.75%, THB +5%)을 곱해서 표시한다.
     아래 환율 계산기도 같은 현찰 살 때 환율을 기본값으로 쓴다.
     ---------------------------------------------------------------- */
  var FX_CACHE_KEY = 'joontour.fx.v1';
  var FX_SPREAD = { USD: 1.0175, THB: 1.05, JPY: 1.0175 };  /* 현찰 살 때 수수료 */
  var fxBusy = false;
  var fxPrimaryRetry = 0;
  var fxNow = null;             /* 지금 화면에 보이는 현찰 살 때 환율(계산기 기본값) */
  var fxCalcCur = 'USD';
  var fxCalcRateEdited = false; /* 사용자가 적용 환율을 직접 고쳤는지 */

  function fxNum(v) { var n = Number(v); return (isFinite(n) && n > 0) ? n : 0; }

  function fxMoney(n, dec) {
    if (!fxNum(n)) return '—';
    var s = (dec ? n.toFixed(dec) : String(Math.round(n))).split('.');
    s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return s.join('.') + '원';
  }

  /* 기준 시각 — 한국 시간으로 「12/15 09:02 기준」 */
  function fxStamp(date) {
    if (!date || isNaN(date.getTime())) return '';
    try {
      var p = {};
      new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hour12: false
      }).formatToParts(date).forEach(function (x) { if (x.type) p[x.type] = x.value; });
      if (p.hour === '24') p.hour = '00';
      return p.month + '/' + p.day + ' ' + p.hour + ':' + p.minute + ' 기준';
    } catch (e) {
      return (date.getMonth() + 1) + '/' + date.getDate() + ' 기준';
    }
  }

  function fxCache() {
    try {
      var o = JSON.parse(localStorage.getItem(FX_CACHE_KEY) || 'null');
      if (!o) return null;
      var usd = fxNum(o.usd), thb = fxNum(o.thb), jpy = fxNum(o.jpy100);
      if (!usd || !thb || !jpy) return null;
      return { usd: usd, thb: thb, jpy100: jpy, at: o.at ? new Date(o.at) : null, src: o.src || '' };
    } catch (e) { return null; }
  }

  /* 매매기준율 → 현찰 살 때 환율 (표시 단위로 반올림) */
  function fxCashRates(usd, thb, jpy) {
    var u = fxNum(usd), t = fxNum(thb), j = fxNum(jpy);
    if (!u || !t || !j) return null;
    return {
      USD: Math.round(u * FX_SPREAD.USD),
      THB: Math.round(t * FX_SPREAD.THB * 10) / 10,
      JPY: Math.round(j * FX_SPREAD.JPY)
    };
  }

  function fxPaint(usd, thb, jpy, stampText) {
    var cs = fxCashRates(usd, thb, jpy);
    if (!cs) return false;
    fxNow = cs;
    var vals = { fxUSD: fxMoney(cs.USD, 0), fxTHB: fxMoney(cs.THB, 1), fxJPY: fxMoney(cs.JPY, 0) };
    Object.keys(vals).forEach(function (id) {
      var el = $(id);
      if (el) { el.textContent = vals[id]; el.classList.remove('is-fail'); }
    });
    if (stampText) $('fxStamp').textContent = stampText;
    fxCalcFill();
    return true;
  }

  function fxApply(o, srcName, cached) {
    if (!o || !fxPaint(o.usd, o.thb, o.jpy100, (fxStamp(o.at) || '방금 받음') + (cached ? ' · 저장값' : ''))) {
      fxFail();
      return;
    }
    if (!cached) {
      var note = $('fxNote');
      note.classList.remove('is-warn');
      note.textContent = '매매기준율에 현찰 수수료 자동 반영 · USD·JPY +1.75% / THB +5%';
      try {
        localStorage.setItem(FX_CACHE_KEY, JSON.stringify({
          usd: o.usd, thb: o.thb, jpy100: o.jpy100,
          at: (o.at && !isNaN(o.at.getTime())) ? o.at.toISOString() : '',
          src: srcName || '', savedAt: Date.now()
        }));
      } catch (e) { /* 저장 불가 — 화면 표시에는 지장 없음 */ }
      /* 2·3차로 받아 왔다면 1차(가장 최신)를 한 번만 조용히 다시 시도한다 */
      if (srcName && srcName !== 'open.er-api.com' && fxPrimaryRetry < 1) {
        fxPrimaryRetry++;
        setTimeout(function () { fxLoad(false); }, 3000);
      }
    }
    $('fxStamp').title = '출처 ' + (srcName || '—');
  }

  function fxFail() {
    var c = fxCache();
    var note = $('fxNote');
    if (c && fxPaint(c.usd, c.thb, c.jpy100, (fxStamp(c.at) || '이전') + ' · 저장값')) {
      note.classList.add('is-warn');
      note.textContent = '새 환율을 받지 못해 마지막 값을 보여 줍니다 · ↻ 다시 시도';
      return;
    }
    ['fxUSD', 'fxTHB', 'fxJPY'].forEach(function (id) {
      var el = $(id);
      el.textContent = '—';
      el.classList.add('is-fail');
    });
    $('fxStamp').textContent = '불러오기 실패';
    note.classList.add('is-warn');
    note.textContent = '환율을 불러오지 못했습니다 · ↻ 다시 시도';
  }

  function fxJson(url, ms) {
    var ctl = (typeof AbortController === 'function') ? new AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 8000);
    return fetch(url, { cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function (r) {
        clearTimeout(t);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }, function (e) { clearTimeout(t); throw e; });
  }

  /* USD·KRW를 기준으로 바트·엔을 원화로 환산한다 */
  function fxFromUsdBase(krw, thb, jpy) {
    krw = fxNum(krw); thb = fxNum(thb); jpy = fxNum(jpy);
    if (!krw || !thb || !jpy) throw new Error('bad rates');
    return { usd: krw, thb: krw / thb, jpy100: krw / jpy * 100 };
  }

  function fxSources() {
    return [
      {
        name: 'open.er-api.com',
        url: 'https://open.er-api.com/v6/latest/USD',
        parse: function (j) {
          if (!j || j.result !== 'success' || !j.rates) throw new Error('bad');
          var o = fxFromUsdBase(j.rates.KRW, j.rates.THB, j.rates.JPY);
          o.at = j.time_last_update_unix ? new Date(j.time_last_update_unix * 1000) : null;
          return o;
        }
      },
      {
        name: 'currency-api',
        url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/krw.json',
        parse: function (j) {
          var k = j && j.krw;
          if (!k) throw new Error('bad');
          var usd = fxNum(k.usd), thb = fxNum(k.thb), jpy = fxNum(k.jpy);
          if (!usd || !thb || !jpy) throw new Error('bad rates');
          return { usd: 1 / usd, thb: 1 / thb, jpy100: 100 / jpy, at: j.date ? new Date(j.date + 'T00:00:00+09:00') : null };
        }
      },
      {
        name: 'frankfurter',
        url: 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=KRW,THB,JPY',
        parse: function (j) {
          var r = j && j.rates;
          if (!r) throw new Error('bad');
          var o = fxFromUsdBase(r.KRW, r.THB, r.JPY);
          o.at = j.date ? new Date(j.date + 'T00:00:00+09:00') : null;
          return o;
        }
      }
    ];
  }

  function fxLoad(manual) {
    if (fxBusy || !$('fxUSD') || !window.fetch) return;
    fxBusy = true;
    var btn = $('fxReload');
    if (btn) btn.classList.add('is-spin');
    if (manual) $('fxStamp').textContent = '새로 받는 중…';

    var srcs = fxSources();
    function tryAt(i) {
      if (i >= srcs.length) return Promise.reject(new Error('all-failed'));
      var s = srcs[i];
      return fxJson(s.url, 8000).then(function (j) {
        return { o: s.parse(j), name: s.name };
      }).catch(function () {
        return tryAt(i + 1);
      });
    }

    tryAt(0).then(function (r) {
      fxBusy = false;
      if (btn) btn.classList.remove('is-spin');
      fxApply(r.o, r.name, false);
    }, function () {
      fxBusy = false;
      if (btn) btn.classList.remove('is-spin');
      fxFail();
    });
  }

  function initFx() {
    if (!$('fxUSD') || !window.fetch) return;
    var c = fxCache();
    if (c) fxApply(c, c.src, true);
    $('fxReload').addEventListener('click', function () { fxLoad(true); });
    fxLoad(false);
    setInterval(function () { if (!document.hidden) fxLoad(false); }, 30 * 60 * 1000);
  }

  /* ----------------------------------------------------------------
     환율 계산기 — 외화 금액 → 원화 (현찰 살 때 환율이 기본값, 직접 고칠 수 있음)
     엔은 100엔당 환율이라서 100으로 나누어 계산한다.
     ---------------------------------------------------------------- */
  var FX_CALC_CUR = {
    USD: { amt: '외화 금액 (달러)', unit: '원 / 1달러', ph: '100', ratePh: '예: 1,470' },
    THB: { amt: '외화 금액 (바트)', unit: '원 / 1바트', ph: '1,000', ratePh: '예: 42.3' },
    JPY: { amt: '외화 금액 (엔)', unit: '원 / 100엔', ph: '10,000', ratePh: '예: 955' }
  };

  function fxCalcNum(s) {
    var t = String(s == null ? '' : s).replace(/,/g, '').replace(/[^\d.]/g, '');
    var n = Number(t);
    return (isFinite(n) && n > 0) ? n : 0;
  }

  /* 적용 환율 칸에 현찰 살 때 환율을 자동으로 채운다 (사용자가 고쳤으면 그대로 둔다) */
  function fxCalcRateText(r) {
    var n = (fxCalcCur === 'THB') ? Number(r).toFixed(1) : String(Math.round(Number(r)));
    var p = n.split('.');
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return p.join('.');
  }

  function fxCalcFill() {
    if (!$('fxCalcRate')) return;
    if (!fxCalcRateEdited) {
      var r = fxNow ? fxNow[fxCalcCur] : 0;
      $('fxCalcRate').value = fxNum(r) ? fxCalcRateText(r) : '';
    }
    fxCalcRun();
  }

  function fxCalcRun() {
    var out = $('fxCalcOut');
    if (!out) return;
    var amt = fxCalcNum($('fxCalcAmt').value);
    var rate = fxCalcNum($('fxCalcRate').value);
    if (!amt || !rate) {
      out.textContent = '—';
      out.classList.add('is-empty');
      return;
    }
    var krw = amt * rate / (fxCalcCur === 'JPY' ? 100 : 1);
    var n = Math.round(krw);
    out.textContent = (Math.abs(krw - n) >= 1 ? '약 ' : '') + fxMoney(n, 0);
    out.classList.remove('is-empty');
  }

  function fxCalcSetCur(cur) {
    if (!$('fxCalc')) return;
    fxCalcCur = FX_CALC_CUR[cur] ? cur : 'USD';
    var m = FX_CALC_CUR[fxCalcCur];
    fxCalcRateEdited = false;   /* 통화를 바꾸면 그 통화의 현찰 살 때 환율로 다시 채운다 */

    var amtEl = $('fxCalcAmt');
    amtEl.placeholder = m.ph;
    amtEl.setAttribute('aria-label', m.amt);
    $('fxCalcAmtLabel').textContent = m.amt;
    $('fxCalcRateUnit').textContent = m.unit;
    $('fxCalcRateLabel').textContent = '적용 환율';
    $('fxCalcRate').placeholder = m.ratePh;

    var btns = $('fxCalc').querySelectorAll('.fxcalc__cb');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-cur') === fxCalcCur;
      btns[i].classList.toggle('is-on', on);
      btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    fxCalcFill();
  }

  function initFxCalc() {
    if (!$('fxCalc')) return;
    var box = $('fxCalc');
    var btns = box.querySelectorAll('.fxcalc__cb');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () { fxCalcSetCur(this.getAttribute('data-cur')); });
    }

    /* 외화 금액 — 숫자·콤마·소수만 남긴다 */
    $('fxCalcAmt').addEventListener('input', function () {
      var v = this.value.replace(/[^\d.,]/g, '');
      if (v !== this.value) this.value = v;
      fxCalcRun();
    });

    /* 적용 환율 — 직접 고치면 그 값을 쓴다 (소수점은 하나만) */
    $('fxCalcRate').addEventListener('input', function () {
      var v = this.value.replace(/[^\d.,]/g, '');
      var k = v.indexOf('.');
      if (k >= 0) v = v.slice(0, k + 1) + v.slice(k + 1).replace(/[.,]/g, '');
      if (v !== this.value) this.value = v;
      fxCalcRateEdited = true;
      fxCalcRun();
    });

    $('fxCalcAuto').addEventListener('click', function () {
      fxCalcRateEdited = false;
      fxCalcFill();
    });

    fxCalcSetCur('USD');
  }

  /* ----------------------------------------------------------------
     여행요금 계산기 — 항공·지상비·추가비용 1·추가비용 2·수익을 그냥 숫자로 받아 더한다
     단위는 정하지 않는다(원이든 만원이든 적은 숫자를 그대로 합산).
     ---------------------------------------------------------------- */
  var TCALC_IDS = ['tcalcAir', 'tcalcGround', 'tcalcExtra1', 'tcalcExtra2', 'tcalcProfit'];

  /* 숫자만 남기고 앞자리 0은 지운다 */
  function tcalcDigits(v) {
    return String(v == null ? '' : v).replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
  }

  /* 1,350,000 처럼 천단위 콤마 */
  function tcalcComma(d) {
    return d ? d.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '';
  }

  function tcalcSum() {
    var out = $('tcalcSum');
    if (!out) return;
    var sum = 0;
    for (var i = 0; i < TCALC_IDS.length; i++) {
      var el = $(TCALC_IDS[i]);
      if (el) sum += Number(tcalcDigits(el.value) || 0);
    }
    out.textContent = tcalcComma(String(sum));
  }

  /* 입력할 때마다 숫자만 남기고 콤마를 다시 찍는다 (커서는 원래 자리에) */
  function tcalcPaint(el) {
    var raw = el.value;
    var caret = (el.selectionStart == null) ? raw.length : el.selectionStart;
    var before = tcalcDigits(raw.slice(0, caret)).length;
    var shown = tcalcComma(tcalcDigits(raw));
    if (shown !== raw) {
      el.value = shown;
      if (document.activeElement === el) {
        var pos = 0, seen = 0;
        while (pos < shown.length && seen < before) {
          if (/\d/.test(shown.charAt(pos))) seen++;
          pos++;
        }
        try { el.setSelectionRange(pos, pos); } catch (e) { /* 구형 브라우저 — 무시 */ }
      }
    }
    tcalcSum();
  }

  function initTCalc() {
    if (!$('tcalcSum')) return;
    var inputs = [];
    for (var i = 0; i < TCALC_IDS.length; i++) {
      var el = $(TCALC_IDS[i]);
      if (!el) continue;
      inputs.push(el);
      el.addEventListener('input', function () { tcalcPaint(this); });
      /* Enter — 다음 칸으로 (Shift+Enter는 앞 칸으로) */
      el.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        var k = inputs.indexOf(this);
        var next = inputs[(k + (e.shiftKey ? -1 : 1) + inputs.length) % inputs.length];
        if (next) { next.focus(); next.select(); }
      });
    }
    $('tcalcReset').addEventListener('click', function () {
      for (var j = 0; j < inputs.length; j++) inputs[j].value = '';
      tcalcSum();
      if (inputs[0]) inputs[0].focus();
    });
    tcalcSum();
  }

  /* ----------------------------------------------------------------
     시작
     ---------------------------------------------------------------- */
  function bindAutosaveBar() {
    var close = $('asBarClose');
    if (close) close.addEventListener('click', asHideNotice);
    var start = $('asBarStart');
    if (start) start.addEventListener('click', function () {
      if (!confirm('지금 화면을 버리고 빈 일정표로 새로 시작할까요?\n복구한 내용은 사라집니다.')) return;
      startBlank();
      toast('빈 일정표로 새로 시작했습니다.', 'ok');
    });
    /* 탭을 닫거나 다른 관리자 메뉴로 넘어가는 순간 남은 타이핑까지 담는다 */
    window.addEventListener('beforeunload', asFlush);
    window.addEventListener('pagehide', asFlush);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') asFlush();
    });
  }

  /* ----------------------------------------------------------------
     Tab·키보드로 들어온 칸은 내용을 통째로 선택
     · 19:30 이 있는 칸에 Tab 으로 들어가 2030 을 치면 그대로 덮어써진다
     · 마우스로 누른 칸은 누른 자리에 커서를 그대로 둔다
     ---------------------------------------------------------------- */
  var SELECT_ALL_FOCUS = '#flightBox input, #sheet [data-edit="flt"]';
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
      if (!el || !el.matches || !el.matches(SELECT_ALL_FOCUS)) return;
      kbFocusPending = false;
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
        try { el.select(); } catch (err) { /* 무시 */ }
        return;
      }
      /* 미리보기의 직접 편집 칸(contenteditable) — 안의 글자를 통째로 선택 */
      try {
        var s = window.getSelection();
        var r = document.createRange();
        r.selectNodeContents(el);
        s.removeAllRanges();
        s.addRange(r);
      } catch (err) { /* 무시 */ }
    }, true);
  }

  function init() {
    fillAirlineSelect($('fInAirline'));
    fillAirlineSelect($('fOutAirline'));
    /* 안내문 입력칸 힌트도 오늘 날짜 기준으로 (HTML 에 박힌 옛 날짜를 쓰지 않는다) */
    if ($('fNotice')) $('fNotice').placeholder = '※ ' + todayMd() + ' 기준 실시간 항공요금 적용 일정표입니다.';

    /* 임시 저장본이 있으면 먼저 그것을 되살린다 (저장본 연결까지 함께) */
    var back = loadAutosave();
    if (back && back.state) {
      state = back.state;
    } else {
      var kept = load();
      if (kept) {
        state = kept;
      } else {
        state = applyTodayNotice(clone(PRESETS.dynasty));
        presetFreshDefault = true;
      }
    }
    presetFreshSnap = JSON.stringify(state);
    openSet = { 0: true };
    if (back) {
      savedCurId = back.savedId || null;
      savedCurTitle = back.savedTitle || '';
      savedTitleDirty = !!back.savedTitleDirty;
      if (back.titleBox) $('savedTitle').value = back.titleBox;
      else if (savedCurTitle) $('savedTitle').value = savedCurTitle;
      activePresetKey = isPresetKey(back.presetKey) ? back.presetKey : null;
    }

    bindText();
    bindTimeInputs();
    bindSelectOnTab();
    bindDays();
    bindPresets();
    presetFilter('all');
    bindSheetEditing();
    bindToolbar();
    bindPops();
    bindAutosaveBar();

    $('btnCopyImage').addEventListener('click', withBusy(copyImage));
    $('btnJpg').addEventListener('click', withBusy(saveJpg));
    $('btnPng').addEventListener('click', withBusy(savePng));
    $('btnCopyText').addEventListener('click', copyText);
    $('btnPrint').addEventListener('click', function () {
      blurActive();
      setTimeout(function () { window.print(); }, 40);
    });

    renderAll();
    presetMarkActive();
    savedSnapNow();
    initSaved();
    initFxCalc();
    initTCalc();
    initFx();

    asReady = true;
    if (back) {
      asShownAt = back.updatedAt || asShownAt;
      asPaint();
      asShowNotice(back.updatedAt, back.savedTitle);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
