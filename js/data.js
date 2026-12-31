/* =============================================================
   준투어 홈페이지 — 공통 데이터 파일
   -------------------------------------------------------------
   ▶ 새 골프장 글을 등록하려면 : 아래 COURSES 배열에 항목을 하나 더 추가하고
     사진을 assets/img/<폴더>/ 에 넣으면 됩니다. (블로그 글 → 사진 → 항목 추가)
   ▶ 새 홍보 영상을 등록하려면 : VIDEOS 배열에 항목을 추가하고
     유튜브 영상 ID(youtubeId)만 넣으면 카드와 재생 화면이 자동으로 생깁니다.
   ▶ 카카오톡 오픈채팅 상담방 주소 : SITE.kakaoChatUrl 에 있습니다(2026-12-01 확정).
     주소를 바꾸려면 이 값만 고치면 모든 [카톡 상담] 버튼이 새 링크로 연결됩니다.
   ============================================================= */

const SITE = {
  name: '준투어',
  nameEn: 'JOON TOUR',
  ceo: '신상훈',
  tagline: '태국·일본·중국 골프여행 전문',
  phone: '010-2997-0618',
  tel: 'tel:01029970618',
  kakaoId: 'joontour1',
  /* ▼ 카카오톡 1:1 오픈채팅 상담방 주소. 버튼을 누르면 이 링크로 바로 들어갑니다.
     비워 두면 [카톡 상담] 버튼은 'ID 복사 + 카카오톡 실행 안내'로 동작합니다. */
  kakaoChatUrl: 'https://invite.kakao.com/tc/cucOgAG11m',
  instagram: '@joontour1',
  instagramUrl: 'https://www.instagram.com/joontour1',
  blogName: '태국골프 내손안에',
  blogUrl: 'https://blog.naver.com/s695374',
  blogMobileUrl: 'https://m.blog.naver.com/s695374',
  blogNeighbors: '이웃 2,900명 이상',
  /* ▼ 사업자등록번호 — 2026-12-02 대표님 확인 번호 반영. 푸터에 '사업자등록번호 264-88-00432'로 표시됩니다.
     비어 있으면 푸터에 '사업자등록번호' 줄 자체가 나오지 않습니다. */
  businessNumber: '264-88-00432',
  /* ▼ 주소 — 건물명·호수는 빼고 도로명까지만 표기(대표님 확정). */
  address: '경기도 수원시 영통구 매영로 85',
  copyright: '© 2026 JOON TOUR. All rights reserved.'
};

const REGIONS = [
  { key: 'all', label: '전체' },
  { key: 'thai', label: '태국' },
  { key: 'japan', label: '일본' },
  { key: 'china', label: '중국' },
  { key: 'malaysia', label: '말레이시아' }
];

const COURSES = [
  {
    id: 'dynasty',
    region: 'thai',
    regionLabel: '태국',
    name: '다이너스티CC',
    nameEn: 'DYNASTY GOLF RESORT',
    place: '태국 · 나콘파톰',
    summary: '방콕 공항 1시간 20분, 코스도 조경도 한식도 좋은 골프리조트',
    tags: ['골프리조트', '주중 36홀', '카트 진입', '한국프로 상주'],
    paragraphs: [
      '방콕 서쪽 위성도시 나콘파톰에 있는 골프리조트이고, 공항에서 1시간 20분 거리예요. 리조트에서 아침을 먹고 로비로 내려가면 캐디와 카트가 기다리고 있어서, 이동 없이 편하게 시작하실 수 있어요.',
      '코스 컨디션은 중상급 이상으로 좋고, 조경은 그보다 더 좋다는 평가를 받아요. 주중에는 36홀, 주말과 현지 공휴일에는 18홀이 그린피에 포함되어 있어서, 주중에 넉넉히 돌고 주말에는 여유 있게 라운드하는 일정이 잘 맞아요.',
      '한국인 프로가 상주해 불편함이 없고, 페어웨이 안으로 카트가 들어가요. 무료 외부 라운드(NCR CC)도 가능해서 골프장 한 곳만으로는 아쉬울 때 선택지가 있어요. 한식은 김치를 직접 담가 주실 정도로 정성이 들어가서, 음식이 그리워 다시 찾으시는 분들도 많아요.'
    ],
    specs: [
      { label: '위치', value: '태국 나콘파톰 (방콕 공항 1시간 20분)' },
      { label: '코스', value: '중상급 · 조경 우수' },
      { label: '라운드', value: '주중 36홀 / 주말·공휴일 18홀 그린피 포함' },
      { label: '카트', value: '페어웨이 내 카트 진입 가능' },
      { label: '특전', value: '무료 외부 라운드 NCR CC · 한국프로 상주' }
    ],
    highlights: [
      '리조트에서 로비로 내려오면 캐디·카트 대기',
      '주중 36홀 무제한 라운드',
      '페어웨이 카트 진입으로 편한 라운드',
      '김치를 직접 담그는 한식 식사',
      '한국프로 상주 · 무료 외부 라운드'
    ],
    images: [
      'assets/img/dynasty/1.jpg', 'assets/img/dynasty/2.jpg', 'assets/img/dynasty/3.jpg',
      'assets/img/dynasty/4.jpg', 'assets/img/dynasty/5.jpg', 'assets/img/dynasty/6.jpg'
    ],
    source: {
      title: '태국골프 여기가면 다됩니다 다이너스티골프리조트',
      url: 'https://blog.naver.com/s695374/224482332445',
      date: '2026.11.19'
    }
  },
  {
    id: 'naraihill',
    region: 'thai',
    regionLabel: '태국',
    name: '나라이힐CC',
    nameEn: 'NARAI HILL COUNTRY CLUB',
    place: '태국 · 롭부리',
    summary: '방콕에서 북쪽 롭부리 산자락, 재방문율 1위로 꼽히는 27홀 골프리조트',
    tags: ['27홀', '골프리조트', '하루 36홀', '재방문 1위'],
    paragraphs: [
      '방콕 공항에서 북쪽으로 2시간 10분쯤, 방콕을 벗어난 한적한 산자락에 있는 골프리조트예요. 산자락이라 방콕 주변보다 바람이 시원하고 공기도 좋아서, 다녀오신 분들이 치앙마이 날씨와 비교하실 정도예요.',
      '동남아 골프코스가 대체로 밋밋하다는 인상과 달리, 업다운이 적당하고 코스 디자인이 재미있어요. 잘 관리된 중상급 27홀 코스에 객실 타입이 세 가지인 리조트가 함께 있어서, 하루 36홀을 돌고 리조트에서 쉬는 일정이 가능해요.',
      '기본은 2인 1카트·2인 1캐디이고 2인 플레이도 돼요. 겨울 성수기에 한국 골퍼 방문이 몰리는 때는 골프장에서 로컬 예약을 직접 조절해 라운드 여건을 좋게 유지하고 있어요.'
    ],
    specs: [
      { label: '위치', value: '태국 롭부리 (방콕 공항 2시간 10분)' },
      { label: '코스', value: '27홀 · 중상급' },
      { label: '라운드', value: '하루 36홀 가능 · 2인 플레이 가능' },
      { label: '카트/캐디', value: '2인 1카트 · 2인 1캐디 기본' },
      { label: '숙소', value: '골프리조트 객실 3가지 타입' }
    ],
    highlights: [
      '재방문율 1위로 꼽히는 27홀 골프리조트',
      '산자락이라 방콕 주변보다 시원한 날씨',
      '하루 36홀 라운드 · 2인 플레이 가능',
      '리조트에서 식사와 라운드를 한 번에',
      '한식 뷔페 식사 제공'
    ],
    images: [
      'assets/img/naraihill/1.jpg', 'assets/img/naraihill/2.jpg', 'assets/img/naraihill/3.jpg',
      'assets/img/naraihill/4.jpg', 'assets/img/naraihill/5.jpg', 'assets/img/naraihill/6.jpg',
      'assets/img/naraihill/7.jpg'
    ],
    source: {
      title: '태국골프리조트 가장많은 한국골퍼가 찾는 곳 재방문율1위 나라이힐CC',
      url: 'https://blog.naver.com/s695374/224494307186',
      date: '2026.11.27'
    }
  },
  {
    id: 'ncr',
    region: 'thai',
    regionLabel: '태국',
    name: 'NCR 골프리조트',
    nameEn: 'NCR GOLF RESORT',
    place: '태국 · 나콘파톰',
    summary: '방콕 공항 1시간 반, 방콕 인근 사실상 유일한 노캐디 골프장. 하루 36홀·3식·2인 1실 포함 1박 4만 9천 원~',
    tags: ['노캐디', '방콕 공항 1시간 반', '하루 36홀', '하루 3식'],
    paragraphs: [
      '방콕 공항에서 차로 약 1시간 반, 나콘파톰에 있는 골프리조트예요. 태국에는 노캐디 골프장이 거의 없고, 있더라도 공항에서 2시간 반 넘게 떨어진 소수뿐인데, NCR은 방콕 인근에서 사실상 유일하게 노캐디 플레이가 가능한 골프장이에요.',
      '하루 36홀 그린피와 카트비(2인 1카트), 2인 1실 정갈한 리조트 숙박, 하루 세 끼 식사가 모두 포함이에요. 조식은 ABF(미국식 조식), 점심과 저녁은 한식 뷔페예요. 이동에 불편함이 없는 골프 리조트에서 한국인 스태프가 상주하며 안내해 드려요.',
      '라운드는 첫날 1일만 코스 파악을 위해 캐디 동반이 필수이고, 둘째 날부터는 노캐디로 내 속도대로 칠 수 있어요. 첫날 캐디 비용은 1인 18홀·2인 1캐디 기준 캐디피 200바트+캐디팁 200바트이고, 노캐디로 치는 날에는 불포함 사항으로 1인 18홀당 코스관리비 100바트를 현지에서 따로 내면 돼요.',
      '2027년 3월 1일~10월 31일 시즌 요금은 1인 1일 기준으로 3/1~20 65,000원, 3/21~6/30 49,000원, 7/1~8/31 75,000원, 9/1~10/31 49,000원이에요. 36홀 기준 18홀당 24,500원꼴이고, 30일 장박이면 147만 원이에요.'
    ],
    specs: [
      { label: '위치', value: '태국 나콘파톰 (방콕 공항 약 1시간 반)' },
      { label: '코스', value: '18홀 · 하루 36홀 그린피+카트(2인 1카트) 포함' },
      { label: '라운드', value: '첫날 1일 캐디 동반 필수 · 둘째 날부터 노캐디' },
      { label: '숙소', value: '2인 1실 정갈한 골프 리조트 (스탠다드 룸 88실)' },
      { label: '식사', value: '하루 3식 (조식 ABF · 중식·석식 한식 뷔페)' },
      { label: '요금', value: '03/01~10/31 1인 1일 49,000~75,000원 (시즌별)' },
      { label: '불포함', value: '노캐디 1인 18홀당 코스관리비 100바트 · 첫날 캐디피 200바트+캐디팁 200바트(1인 18홀·2인 1캐디)' },
      { label: '진행', value: '한국인 스태프 상주' }
    ],
    highlights: [
      '방콕 공항 약 1시간 반, 방콕 인근 사실상 유일한 노캐디 골프장',
      '첫날 캐디 동반 후 둘째 날부터 노캐디 라운드',
      '하루 36홀 그린피+카트 · 2인 1실 · 하루 3식 포함',
      '조식 ABF, 중식·석식 한식 뷔페',
      '한국인 스태프 상주'
    ],
    images: [
      'assets/img/ncr/1.jpg', 'assets/img/ncr/2.jpg', 'assets/img/ncr/3.jpg',
      'assets/img/ncr/4.jpg', 'assets/img/ncr/5.jpg', 'assets/img/ncr/6.jpg',
      'assets/img/ncr/7.jpg', 'assets/img/ncr/8.jpg'
    ],
    source: {
      label: '티스토리 글 보기',
      title: '태국 노캐디 골프장 NCR 2027 시즌별 요금표',
      url: 'https://joontour.tistory.com/39',
      date: '2026.12.29'
    }
  },
  {
    id: 'thanarat',
    region: 'thai',
    regionLabel: '태국',
    name: '후아힌 타나랏CC',
    nameEn: 'THANARAT GOLF CLUB, HUA HIN',
    place: '태국 · 후아힌 프란부리',
    summary: '바다 앞 리조트에서 차로 15분, 하루 27홀 그린피와 카트가 포함된 장박 골프',
    tags: ['장박', '바다 앞 리조트', '하루 27홀', '한식 3식'],
    paragraphs: [
      '방콕 공항에서 남쪽으로 3시간 내려오면 후아힌과 프란부리 바다가 나와요. 바다 바로 앞에 있는 바쿠스리조트에 머물면서, 차로 15~20분 거리인 타나랏CC에서 하루 27홀씩 라운드하는 장박 상품이에요. 보름이나 한 달을 머무는 긴 일정에 맞춰 만들었어요.',
      '타나랏CC는 상급 명문 코스는 아니고 중급 수준이에요. 대신 로컬 방문이 적어 한국 골퍼가 90% 이상이라, 아침마다 북새통인 골프장과 달리 여유 있게 라운드할 수 있어요. 올 봄부터 가을까지 현지에서 리모델링을 해서 코스 컨디션도 많이 올라왔고요.',
      '하루 27홀 그린피와 카트가 기본 포함이고, 리조트에서 먹는 아침·점심·저녁은 한식으로 챙겨 드려요. 매일 세탁이 무료이고, 주 1~2회는 후아힌 중심가 야시장까지 무료 셔틀이 다녀요. 라운드가 끝나면 리조트 앞 바다를 걸어서 산책하고, 저녁에는 해변 야시장에서 먹거리를 구경하는 재미가 있어요.'
    ],
    specs: [
      { label: '위치', value: '태국 후아힌·프란부리 (방콕 공항 3시간)' },
      { label: '코스', value: '27홀 · 중급 (리조트에서 15~20분)' },
      { label: '라운드', value: '하루 27홀 그린피+카트 포함' },
      { label: '숙소', value: '바다 앞 바쿠스리조트 (3성급)' },
      { label: '포함', value: '한식 3식 · 매일 세탁 · 후아힌 무료 셔틀' },
      { label: '캐디', value: '2인 1캐디 · 캐디피 18홀 350바트 / 27홀 550바트' }
    ],
    highlights: [
      '리조트에서 골프장까지 차로 15~20분',
      '하루 27홀 그린피·카트 포함',
      '아침·점심·저녁 모두 한식으로',
      '매일 무료 세탁, 주 1~2회 후아힌 셔틀',
      '리조트 앞 바다와 해변 야시장'
    ],
    images: [
      'assets/img/thanarat/1.jpg', 'assets/img/thanarat/2.jpg', 'assets/img/thanarat/3.jpg',
      'assets/img/thanarat/4.jpg', 'assets/img/thanarat/5.jpg', 'assets/img/thanarat/6.jpg',
      'assets/img/thanarat/7.jpg', 'assets/img/thanarat/8.jpg'
    ],
    source: {
      title: '태국장박, 긴일정체류로 여기가 최고입니다 후아힌 바다앞 리조트+타나랏CC',
      url: 'https://blog.naver.com/s695374/224483689228',
      date: '2026.11.20'
    }
  },
  {
    id: 'lopburi13',
    region: 'thai',
    regionLabel: '태국',
    name: '롭부리 13CC',
    nameEn: 'LOPBURI 13 COUNTRY CLUB',
    place: '태국 · 롭부리',
    summary: '리조트에서 10분, 넓고 평탄한 18홀과 Z-ONE 야시장이 걸어갈 거리',
    tags: ['장박', '가성비', '롭부리 시내', '외부라운드 무료'],
    paragraphs: [
      '롭부리 13CC는 태국 골프를 오래 다니신 분들께는 익숙한 이름이에요. 태국 육군 소속 골프장으로 18홀 파72, 6,780야드이고, 페어웨이가 넓고 평탄해서 고저차가 거의 없어요. 그래서 처음 골프를 접하시는 분이나 시니어 분들도 부담 없이 하루를 보내실 수 있어요.',
      '이 코스는 태국 골프 레전드 통차이 자이디가 자란 곳이에요. 유러피언투어 8승, 아시안투어 13승을 거둔 선수라 우리나라 최경주 프로와 견줘도 무리가 없다는 이야기를 해요. 그래서 현지 골퍼들에게는 이름값이 더 큰 코스예요.',
      '숙소는 골프장까지 6km, 차로 10분 거리에 있는 DadD 리조트를 써요. 롭부리 주변에서 가장 깔끔하다는 3성급 리조트이고 대로변에 있어 이동 동선이 좋아요. 롭부리에서 가장 큰 Z-ONE 야시장이 1km 거리라 차로 3분, 걸어서도 갈 수 있어요. 라운드가 끝나면 저녁은 야시장에서 마음대로 고르시면 돼요. 로터스도 1km 안이에요.',
      '일정에 여유가 있으면 나라이힐CC에서도 라운드하실 수 있어요. 40~50분 거리지만 추가비용 없이 외부라운드가 가능해서, 한 곳만 돌기 아쉬울 때 선택지가 돼요. 그린피와 카트, 리조트 숙박과 조식, 클럽하우스 중식과 시내 석식, 일정 내 차량까지 포함이고, 캐디피와 캐디팁은 현지에서 따로 준비하시면 돼요.'
    ],
    specs: [
      { label: '위치', value: '태국 롭부리 시내 (골프장까지 리조트에서 10분)' },
      { label: '코스', value: '18홀 파72 · 6,780야드 · 태국 육군 소속' },
      { label: '라운드', value: '매일 18홀 그린피+카트 포함 · 9홀 추가 가능' },
      { label: '숙소', value: 'DadD 리조트 3성급 (대로변 · 2인 1실)' },
      { label: '특전', value: '나라이힐CC 외부라운드 추가비용 없음 (40~50분)' },
      { label: '주변', value: 'Z-ONE 야시장 1km · 로터스 1km' }
    ],
    highlights: [
      '리조트에서 골프장까지 차로 10분',
      '넓고 평탄한 코스라 초보·시니어도 편하게',
      '통차이 자이디가 자란 태국 육군 골프장',
      'Z-ONE 야시장이 걸어갈 거리',
      '나라이힐CC 외부라운드 추가비용 없음'
    ],
    images: [
      'assets/img/lopburi13/1.jpg', 'assets/img/lopburi13/2.jpg', 'assets/img/lopburi13/3.jpg',
      'assets/img/lopburi13/4.jpg', 'assets/img/lopburi13/5.jpg', 'assets/img/lopburi13/6.jpg',
      'assets/img/lopburi13/7.jpg', 'assets/img/lopburi13/8.jpg'
    ],
    source: {
      title: '태국장박골프성지 롭부리13 평점좋은dadD호텔, z-one야시장까지 매일 그린피+카트포함 나라이힐외부라운드가능',
      url: 'https://blog.naver.com/s695374/224498426164',
      date: '2026.12.01'
    }
  },
  {
    id: 'bangkok',
    region: 'thai',
    regionLabel: '태국',
    name: '방콕 골프여행',
    nameEn: 'BANGKOK GOLF STAY',
    place: '태국 · 방콕',
    summary: '공항 25분 4성급 호텔에서 매일 다른 코스로, 저녁은 온전한 자유시간',
    tags: ['시내 4성급 호텔', '매일 다른 코스', '노쇼핑·노옵션', '한국스텝 상주'],
    paragraphs: [
      '방콕 골프여행은 호텔 위치가 반이에요. 시내 중심 호텔은 아침에 나서도 차에 갇히기 일쑤인데, 이 상품은 공항에서 25~30분 거리인 방콕 동쪽 4성급 호텔을 써요. 방콕 골프장 대부분이 동쪽에 모여 있어서 골프장까지 20~30분이면 닿아요.',
      '낮에는 매일 다른 골프장에서 18홀을 돌아요. 탄야CC(27홀), 레이크우드(27홀), 실버레이크, 로터스벨리, 스파브룩, 더파인CC, 타논뷰CC처럼 중급에서 중상급까지 골프장을 배정해 드리고, 그린피와 캐디피, 카트, 호텔과 골프장 사이 차량이 모두 포함이에요. 주중에는 타논뷰CC에서 36홀도 가능해요.',
      '노쇼핑·노옵션·노가이드로 필요한 것만 예약해 드리고, 나머지 시간은 온전히 손님 것이에요. 호텔 앞에 쇼핑몰과 야시장, 백종원도 다녀간 해산물 맛집이 있어 저녁을 호텔 앞에서 해결해도 좋고, 그랩으로 스쿰빗·통로·라차다까지 20분이면 갈 수 있어요. 현지에는 한국 스텝이 상주해 급한 일이 생기면 카톡으로 바로 연결돼요. 상급 코스를 원하시면 로얄방파인CC나 람룩카CC, 카스카타CC를 넣은 상품도 따로 있어요.'
    ],
    specs: [
      { label: '위치', value: '태국 방콕 (수완나품 공항 25~30분)' },
      { label: '숙소', value: '방콕 동쪽 4성급 호텔 (타운인타운·메일·SC파크)' },
      { label: '골프장', value: '탄야CC·레이크우드·실버레이크·로터스벨리·스파브룩·더파인·타논뷰CC 중 배정' },
      { label: '라운드', value: '매일 18홀 그린피+캐디피+카트 포함' },
      { label: '포함', value: '호텔 조식 · 호텔-골프장 차량' },
      { label: '진행', value: '노쇼핑·노옵션·노가이드 · 한국스텝 상주' }
    ],
    highlights: [
      '공항 25~30분, 골프장까지 20~30분',
      '매일 다른 코스에서 18홀',
      '그린피·캐디피·카트·차량까지 포함',
      '노쇼핑·노옵션으로 저녁은 자유시간',
      '현지 한국스텝 상주'
    ],
    images: [
      'assets/img/bangkok/1.jpg', 'assets/img/bangkok/2.jpg', 'assets/img/bangkok/3.jpg',
      'assets/img/bangkok/4.jpg', 'assets/img/bangkok/5.jpg', 'assets/img/bangkok/6.jpg',
      'assets/img/bangkok/7.jpg', 'assets/img/bangkok/8.jpg'
    ],
    source: {
      title: '방콕골프여행 이렇게 가면 가성비좋게 방콕골프여행을 즐길 수 있어요',
      url: 'https://blog.naver.com/s695374/224476832248',
      date: '2026.11.15'
    }
  },
  {
    id: 'kumamoto',
    region: 'japan',
    regionLabel: '일본',
    name: '구마모토 · 치산CC & 월드CC',
    nameEn: 'KUMAMOTO GOLF',
    place: '일본 · 구마모토 야쓰시로',
    summary: '겨울에도 맑은 날이 많은 규슈 골프, 공항 1시간 30분 · 시내 호텔과 온천 대욕장',
    tags: ['2개 골프장', '3박 4일', '시내 호텔', '노캐디'],
    paragraphs: [
      '겨울 일본골프는 가고시마·미야자키·구마모토로 많이 가세요. 구마모토는 가고시마보다 겨울에 맑은 날이 많아 체감이 좋고, 12~2월 한낮 기온이 12~13도쯤이라 라운드하기 괜찮아요.',
      '일정은 3박 4일이고, 출발일부터 라운드가 들어가요. 첫날은 공항에서 20분 거리 치산CC, 일정 중 두 번은 호텔에서 20분 거리 월드CC에서 라운드해서 두 곳을 다 경험하세요. 주중에는 09시 30분 이후, 주말에는 09시 이후로 여유 있게 티오프를 잡아요.',
      '숙소는 야쓰시로 시내 중심에 있는 루트인 호텔이에요. 저녁에 소도시를 산책하고 주변 맛집을 찾아다니기 좋고, 라운드 후에는 라듐 인공온천 대욕장에서 피로를 푸실 수 있어요. 현장에는 한국인 스텝이 상주해요.'
    ],
    specs: [
      { label: '위치', value: '일본 구마모토 야쓰시로' },
      { label: '이동', value: '인천 → 구마모토 1시간 30분' },
      { label: '코스', value: '치산CC · 월드CC 2개 골프장' },
      { label: '일정', value: '3박 4일 · 3일 라운드 (그린피+카트)' },
      { label: '숙소', value: '야쓰시로 시내 루트인 호텔 · 온천 대욕장' },
      { label: '진행', value: '노캐디 · 한국인 스텝 상주' }
    ],
    highlights: [
      '겨울에도 맑은 날이 많은 구마모토',
      '두 개의 골프장을 한 일정에',
      '시내 중심 호텔이라 저녁 시간이 즐거움',
      '라듐 인공온천 대욕장',
      '한국인 스텝 상주로 편한 진행'
    ],
    images: [
      'assets/img/kumamoto/1.jpg', 'assets/img/kumamoto/2.jpg', 'assets/img/kumamoto/3.jpg',
      'assets/img/kumamoto/4.jpg', 'assets/img/kumamoto/5.jpg', 'assets/img/kumamoto/6.jpg',
      'assets/img/kumamoto/7.jpg'
    ],
    source: {
      title: '겨울일본골프여행 어디가좋을까? 구마모토골프여행어때요? 골프장2색시내숙박 3박4일',
      url: 'https://blog.naver.com/s695374/224491884383',
      date: '2026.11.26'
    }
  },
  {
    id: 'kedoin',
    region: 'japan',
    regionLabel: '일본',
    name: '케도인CC',
    nameEn: 'KEDOIN GOLF RESORT',
    place: '일본 · 가고시마',
    summary: 'JPGA 투어 개막전이 열린, 일본 골프매거진 베스트 TOP10 리조트 코스',
    tags: ['18홀', '노천온천', '노캐디', '투어 개최'],
    paragraphs: [
      '1991년 문을 연 18홀 파72, 약 7,100야드의 골프리조트예요. 고저차가 적은 평탄한 코스이고, 일본 JPGA 투어 개막전인 도켄 코퍼레이션컵이 열린 검증된 코스예요. 일본 골프매거진 다이제스트가 뽑은 베스트 골프장 TOP10에도 이름을 올렸고요.',
      '가고시마 공항에서 40~50분이면 닿아요. 가고시마는 일본 최남단이라 오키나와를 빼면 가장 따뜻하지만, 겨울에는 드물게 눈이 오는 날도 있어요.',
      '자체 리조트와 노천온천이 있어서 라운드 후 피로를 풀기 좋아요. 일본 골프답게 노캐디로 플레이하고요. 겨울 시즌 인기가 많아 늘 일찍 마감되는 건 아쉬운 점이에요.'
    ],
    specs: [
      { label: '위치', value: '일본 가고시마 (공항 40~50분)' },
      { label: '코스', value: '18홀 파72 · 약 7,100야드' },
      { label: '이력', value: 'JPGA 투어 개막전 개최 · 베스트 TOP10' },
      { label: '숙소', value: '자체 리조트 · 노천온천' },
      { label: '진행', value: '노캐디 플레이' }
    ],
    highlights: [
      'JPGA 투어가 열린 검증된 코스',
      '평탄하고 관리가 잘 된 18홀',
      '리조트 안 노천온천',
      '공항에서 40~50분',
      '겨울 시즌 조기 마감되는 인기 리조트'
    ],
    images: [
      'assets/img/kedoin/1.jpg', 'assets/img/kedoin/2.jpg', 'assets/img/kedoin/3.jpg',
      'assets/img/kedoin/4.jpg', 'assets/img/kedoin/5.jpg', 'assets/img/kedoin/6.jpg',
      'assets/img/kedoin/7.jpg'
    ],
    source: {
      title: '케도인골프리조트 가고시마골프리조트 가고시마골프여행',
      url: 'https://blog.naver.com/s695374/224475951273',
      date: '2026.11.16'
    }
  },
  {
    id: 'hiroshima',
    region: 'japan',
    regionLabel: '일본',
    name: '히로시마 · 3색 골프 & 세라온천',
    nameEn: 'HIROSHIMA GOLF & SERA ONSEN',
    place: '일본 · 히로시마 세라',
    summary: '인천에서 1시간 30~40분, 매일 다른 코스 54홀과 세라온천까지',
    tags: ['매일 다른 코스', '54홀', '세라온천', '노캐디'],
    paragraphs: [
      '히로시마는 인천에서도 청주에서도 출발할 수 있고, 비행시간이 1시간 30~40분밖에 안 걸려요. 공항에서 호텔까지는 35km, 차로 40분 안쪽이라 도착한 날 바로 라운드를 시작할 수 있어요.',
      '겨울 날씨도 히로시마가 유리해요. 세토내해를 면한 지역이라 비가 적고 맑은 날이 많아서, 눈이 오는 날이 있는 가고시마와 비교하면 체감이 좋아요. 기온 차이는 2도쯤으로 크지 않지만, 맑은 날이 많은 만큼 하루가 더 넉넉하게 느껴져요.',
      '일정은 2박 3일이면 18홀씩 사흘, 모두 54홀이에요. 하쿠류코, 쿠이, 우네야마, 오노미치, 혼고, 타케하라 중에서 매일 다른 코스로 배정해 드리고, 그린피와 카트, 락커가 다 포함이에요. 일본 골프답게 노캐디로 플레이해서 캐디피와 팁 걱정이 없어요.',
      '숙소는 페어필드 바이 메리어트 히로시마 세라예요. 객실이 깔끔하고 아늑하고, 아침은 일본 가정식 도시락이 호텔로 배달돼요. 점심은 클럽하우스에서, 저녁은 세라온천이나 주변 식당에서 일본 전통 미식으로 드세요. 라운드 후에는 매일 세라온천에 들어가는데, 세라 지역에서 유일한 온천수예요. 돌아오는 길에 세븐일레븐에 들러 먹거리와 안주를 사는 것도 가능해요. 2인도 가능하고 2인 플레이도 돼요.'
    ],
    specs: [
      { label: '위치', value: '일본 히로시마 세라 (인천 1시간 30~40분 · 공항 40분)' },
      { label: '코스', value: '하쿠류코·쿠이·우네야마·오노미치·혼고·타케하라 중 배정' },
      { label: '일정', value: '2박 3일 54홀 (18홀 × 3일) · 3박 4일 가능' },
      { label: '숙소', value: '페어필드 바이 메리어트 히로시마 세라 (2인 1실)' },
      { label: '포함', value: '그린피·카트·락커 · 조식 도시락 · 클럽하우스 점심 · 석식 · 전용차량' },
      { label: '진행', value: '노캐디 · 매일 세라온천 · 도착일 점심만 불포함' }
    ],
    highlights: [
      '세토내해라 겨울에도 맑은 날이 많아요',
      '매일 다른 코스에서 18홀씩, 모두 54홀',
      '노캐디라 캐디피·팁 부담 없음',
      '라운드 후 매일 세라온천',
      '아침 도시락부터 석식까지 포함'
    ],
    images: [
      'assets/img/hiroshima/1.jpg', 'assets/img/hiroshima/2.jpg', 'assets/img/hiroshima/3.jpg',
      'assets/img/hiroshima/4.jpg', 'assets/img/hiroshima/5.jpg', 'assets/img/hiroshima/6.jpg',
      'assets/img/hiroshima/7.jpg', 'assets/img/hiroshima/8.jpg'
    ],
    source: {
      title: '겨울일본골프여행 가고시마보다 더 저렴한 히로시마골프 매일다른골프장 날씨 비교필수',
      url: 'https://blog.naver.com/s695374/224472912319',
      date: '2026.11.12'
    }
  },
  {
    id: 'tanonview',
    region: 'thai',
    regionLabel: '태국',
    name: '타논뷰CC',
    nameEn: 'THANONT GOLF VIEW & SPORT CLUB',
    place: '태국 · 방콕',
    summary: '방콕에서 가장 가까운 가성비 골프장, 수완나품 공항에서 30분',
    tags: ['방콕 근교', '가성비', '주중 36홀', '2인 플레이'],
    paragraphs: [
      '수완나품 공항에서 20km·30분, 방콕 도심에서도 30분대에 닿는, 방콕 도심권에서 가장 가까운 골프장이에요. 준투어가 주로 이용하는 타운인타운 호텔에서도 30~40분 거리라 이동 부담이 적어요.',
      '1995년 미국 디자이너 밥 맥팔랜드가 설계한 파72, 블루티 7,085야드 코스예요. 원래 방콕 경찰 전용 골프코스였고 대중에 열린 지 얼마 안 되어 아직 덜 알려져 있지만, 그만큼 주변 회원제·명문 코스보다 비용이 낮은 대중제 골프장이에요.',
      '전장이 넓고 길고, 지형은 평탄해요. 고저차는 없지만 벙커와 러프 구간이 이 코스의 핸디캡이고, 넓은 페어웨이 덕분에 부담 없이 라운드하실 수 있어요. 클럽하우스와 시설은 연식이 있지만 가성비는 방콕 주변에서 가장 좋은 편에 들어요.'
    ],
    specs: [
      { label: '위치', value: '태국 방콕 (수완나품 공항 30분)' },
      { label: '코스', value: '18홀 파72 · 블루티 7,085야드' },
      { label: '설계', value: '1995년 Robert McFarland' },
      { label: '라운드', value: '주중 36홀 · 주말 1부 예약 · 추가 9/18홀 가능' },
      { label: '특징', value: '페어웨이 카트 진입 · 2인 플레이 99% 가능' }
    ],
    highlights: [
      '공항 30분·방콕 도심 30분의 접근성',
      '넓은 페어웨이와 카트 진입으로 편한 라운드',
      '주중 36홀 + 중식 포함 일정',
      '주말에도 1부(오전) 예약',
      '2인 플레이 가능 · 젊은 캐디 예약 가능'
    ],
    images: [
      'assets/img/tanonview/2.jpg', 'assets/img/tanonview/1.jpg', 'assets/img/tanonview/3.jpg',
      'assets/img/tanonview/4.jpg', 'assets/img/tanonview/5.jpg'
    ],
    source: {
      title: '방콕골프장소개 방콕가성비골프장 타논뷰CC',
      url: 'https://blog.naver.com/s695374/224485738164',
      date: '2026.11.22'
    }
  },
  {
    id: 'fuzhou',
    region: 'china',
    regionLabel: '중국',
    name: '푸저우 · 시산온천 3색 골프',
    nameEn: 'FUZHOU SISHAN HOT SPRING',
    place: '중국 · 푸저우',
    summary: '인천에서 2시간 30분, 5성급 시산온천호텔에서 3개 골프장을 도는 온천 골프',
    tags: ['온천호텔', '3개 골프장', '2시간 30분', '온천테마파크'],
    paragraphs: [
      '푸저우는 대만을 바라보는 곳이라 인천에서 비행시간이 2시간 30분밖에 안 걸려요. 일본 남부보다 따뜻하고 하문이나 광저우보다 여행 요금이 낮은, 아직 덜 알려진 골프 여행지예요.',
      '1700년이 넘는 온천 역사를 가진 도시답게 온천이 명물이에요. 5성급으로 평가받는 시산온천호텔에 머물면 야외 대형 온천테마파크 입장권이 무료로 따라오고, 호텔 조식과 클럽하우스 점심까지 포함돼요.',
      '골프장은 온천CC(1997년 일본 카이치카토 설계, 18홀 파72 7,100야드), 푸저우에서 유일한 27홀인 신동양CC, 천연소나무 숲과 해안이 어우러진 해협CC 세 곳을 일정에 따라 매일 바꿔 돌 수 있어요.'
    ],
    specs: [
      { label: '위치', value: '중국 푸저우 (인천 2시간 30분)' },
      { label: '코스', value: '온천CC 18홀 · 신동양CC 27홀 · 해협CC' },
      { label: '숙소', value: '5성급 시산온천호텔' },
      { label: '포함', value: '온천테마파크 입장 · 호텔 조식 · 클럽하우스 중식' },
      { label: '기간', value: '3박 이상 (3곳 라운드)' }
    ],
    highlights: [
      '비행시간 2시간 30분의 가까운 중국',
      '5성급 시산온천호텔 숙박',
      '매일 다른 3개 골프장',
      '야외 온천테마파크 무료 입장',
      '하문·광저우보다 낮은 여행 비용'
    ],
    images: [
      'assets/img/fuzhou_sisan/5.jpg', 'assets/img/fuzhou_sisan/1.jpg', 'assets/img/fuzhou_sisan/2.jpg',
      'assets/img/fuzhou_sisan/3.jpg', 'assets/img/fuzhou_sisan/4.jpg', 'assets/img/fuzhou_sisan/6.jpg'
    ],
    source: {
      title: '푸저우골프여행 5성급시산온천이용 3군데 골프장 온천테마크입장료포함',
      url: 'https://blog.naver.com/s695374/224495994842',
      date: '2026.11.30'
    }
  },
  {
    id: 'hainan',
    region: 'china',
    regionLabel: '중국',
    name: '하이난 · 미량만CC',
    nameEn: 'MIRAMAR GOLF RESORT, HAINAN',
    place: '중국 · 하이난',
    summary: '골프장과 숙소가 한 건물, 천연온천과 야외수영장이 있는 온천 골프리조트',
    tags: ['온천', '리조트', '카트 진입', '공항 40분'],
    paragraphs: [
      '인천에서 하이커우까지 약 4시간 30분, 공항에서 리조트까지 40분이면 도착해요. 골프장과 리조트가 한 건물이라 체크인한 뒤 짐을 다시 쌀 일도, 이동할 일도 없어요.',
      '객실은 일반 스탠다드보다 넓어서 골프백과 캐리어를 펼쳐도 여유가 있고, 차분한 우드톤에 발코니와 욕조도 있어요. 1층에는 천연온천과 야외수영장, 침향을 우린 침향탕이 있고 매일 물을 갈아 수질 검사표를 붙여 두고요. 스크린골프·당구·마사지숍·헬스장도 갖춰져 있어요.',
      '코스는 18홀 파72 7,250야드이고, 하이난에서는 드물게 고저차가 최대 30m인 산지형이에요. A코스는 도그렉과 블라인드 홀이 많아 고저차를 계산해야 하고, B코스는 페어웨이가 넓은 대신 포대그린과 벙커·워터해저드로 그린 주변이 까다로워요. 페어웨이 안으로 카트가 들어가서 걷는 부담이 적어요.'
    ],
    specs: [
      { label: '위치', value: '중국 하이난 (인천 4시간 30분 · 공항 40분)' },
      { label: '코스', value: '18홀 파72 7,250야드 · 산지형' },
      { label: '숙소', value: '골프장과 같은 건물의 리조트' },
      { label: '부대', value: '천연온천 · 야외수영장 · 스크린골프 · 마사지' },
      { label: '카트', value: '페어웨이 내 카트 진입 가능' }
    ],
    highlights: [
      '골프장과 숙소가 한 건물, 이동 없음',
      '천연온천과 야외수영장',
      '페어웨이 카트 진입으로 편한 라운드',
      '셰프가 끓여주는 조식 뷔페',
      '공항에서 40분'
    ],
    images: [
      'assets/img/hainan2/1.jpg', 'assets/img/hainan2/2.jpg', 'assets/img/hainan2/3.jpg',
      'assets/img/hainan2/4.jpg', 'assets/img/hainan2/5.jpg', 'assets/img/hainan2/6.jpg'
    ],
    source: {
      title: '하이난 골프, 짐 싸고 이동하는 일정이 지겨우셨다면 해남도 미량만CC 온천골프리조트',
      url: 'https://blog.naver.com/s695374/224457572955',
      date: '2026.10.29'
    }
  },
  {
    id: 'ilpirang',
    region: 'china',
    regionLabel: '중국',
    name: '해남도 · 일피랑(IBL)CC 골프리조트',
    nameEn: 'IBL GOLF CLUB & RESORT, HAIKOU',
    place: '중국 · 해남도 해구',
    summary: '공항에서 30분, 하루 27홀 카트·캐디피·식사 올포함 가성비 골프리조트',
    tags: ['가성비', '하루 27홀', '카트·캐디피 포함', '공항 30분'],
    paragraphs: [
      '해구 메이란 국제공항에서 약 25km, 차로 30분이면 도착하는 가까운 이동 동선이 가장 큰 장점이에요. 3시간 50분 비행 후 긴 차량 이동 없이 바로 휴식과 라운드에 들어갈 수 있어요.',
      '골프텔 숙소가 골프장과 도보 5분 거리라 매일 이동하는 번거로움이 없고, 조식·중식·석식 클럽식이 전 일정 포함되어 있어 식사 걱정도 없어요. 삼겹살 특식 1회도 기본 제공돼요.',
      '코스는 18홀 파72 전장 약 7,180야드 규모예요. 호수를 끼고 열대 야자수 풍경이 시원하게 펼쳐진 전반 아웃코스와, 산과 계곡의 지형 변화를 살린 후반 인코스의 공략 재미가 확연히 달라요. 카트의 페어웨이 진입이 가능해 걷는 부담이 적고, 매일 27홀 그린피뿐 아니라 카트비와 캐디피까지 모두 포함된 알찬 가성비 골프리조트예요.'
    ],
    specs: [
      { label: '위치', value: '중국 해남도 해구 (공항 약 25km · 30분)' },
      { label: '코스', value: '18홀 파72 7,180야드 · 호수 & 산지형' },
      { label: '숙소', value: '일피랑 골프텔 (도보 5분 · 2인 1실)' },
      { label: '라운드', value: '하루 27홀 라운드 (카트 페어웨이 진입)' },
      { label: '포함', value: '왕복 항공 · 숙식 · 그린피 · 카트피 · 캐디피' }
    ],
    highlights: [
      '공항에서 약 25km, 30분의 가까운 동선',
      '하루 27홀 그린피 + 카트피 + 캐디피 기본 포함',
      '카트 페어웨이 진입으로 편안한 플레이',
      '전 일정 식사(조·중·석식) + 삼겹살 1회 제공',
      '도보 5분 거리 골프텔 숙박으로 이동 부담 제로'
    ],
    images: [
      'assets/img/ilpirang/1.jpg', 'assets/img/ilpirang/2.jpg', 'assets/img/ilpirang/3.jpg',
      'assets/img/ilpirang/4.jpg', 'assets/img/ilpirang/5.jpg', 'assets/img/ilpirang/6.png'
    ],
    source: {
      title: '가성비 중국골프여행 해남도 해구 일피랑골프리조트 어때요?',
      url: 'https://blog.naver.com/s695374/224508759713',
      date: '2026.12.09'
    }
  },
  {
    id: 'kotakinabalu',
    region: 'malaysia',
    regionLabel: '말레이시아',
    name: '코타키나발루 · 넥서스 리조트 & 가남부나이CC',
    nameEn: 'NEXUS RESORT & GARAMA BUNAY CC',
    place: '말레이시아 · 코타키나발루',
    summary: '세계 3대 석양의 휴양지, 5성급 리조트에서 하루 27홀 노캐디 골프',
    tags: ['5성급 리조트', '하루 27홀', '노캐디', '오션뷰'],
    paragraphs: [
      '세계 3대 석양의 명소 코타키나발루, 그중에서도 카남부나이 지역 프라이빗 비치에 자리한 5성급 넥서스 리조트예요. 리조트 안에 18홀 가남부나이CC가 있어서 호캉스와 골프를 한 번에 즐길 수 있어요.',
      '숙소는 디럭스보다 한 단계 위인 오션파노라마 프리미어 객실을 써요. 리조트에는 프라이빗 비치와 야외수영장, 스파와 헬스장, 음식점이 갖춰져 있고 스파 가격이 비교적 저렴해서 여성 고객께 인기가 좋아요.',
      '가남부나이CC는 2024 캐리어에어컨 KPLGA 대회가 열려 SBS 골프채널에 소개된 코스이고, 코타키나발루 골프장 중 경관이 가장 좋다는 평가를 받아요. 코스 안에서 키나발루산이 보이고, 몇 개 홀은 바다를 마주해요. 노캐디로 플레이하고 페어웨이에 카트가 들어가며, 하루 27홀 그린피와 카트가 포함돼요.'
    ],
    specs: [
      { label: '위치', value: '말레이시아 코타키나발루 (공항 40분)' },
      { label: '코스', value: '가남부나이CC 18홀' },
      { label: '숙소', value: '넥서스 리조트 5성급 · 오션파노라마 프리미어' },
      { label: '라운드', value: '하루 27홀 그린피+카트 포함' },
      { label: '진행', value: '노캐디 · 페어웨이 카트 진입' }
    ],
    highlights: [
      '세계 3대 석양의 휴양지',
      '5성급 리조트 + 18홀 골프코스',
      '오션파노라마 프리미어 객실',
      '하루 27홀 · 노캐디로 현지 비용 부담 없음',
      '프라이빗 비치와 스파'
    ],
    images: [
      'assets/img/kotakinabalu/3.jpg', 'assets/img/kotakinabalu/1.jpg', 'assets/img/kotakinabalu/2.jpg',
      'assets/img/kotakinabalu/4.jpg', 'assets/img/kotakinabalu/5.jpg', 'assets/img/kotakinabalu/6.jpg'
    ],
    source: {
      title: '5성급리조트휴양지 노캐디골프로 여유있게 레이트체크아웃포함 호텔식포함 넥서스골프리조트',
      url: 'https://blog.naver.com/s695374/224495617038',
      date: '2026.11.28'
    }
  }
];

/* 홍보 영상 — 유튜브 쇼츠(@joontour)를 카드로 걸고, 누르면 모달에서 바로 재생됩니다.
   ▶ 새 영상을 추가하려면 아래 배열에 youtubeId 한 줄만 넣으면 됩니다.
     thumb 를 비우면 유튜브 기본 썸네일(hqdefault)을 씁니다. */
const YOUTUBE = {
  channel: '유튜브 쇼츠',
  channelUrl: 'https://www.youtube.com/@joontour',
  shortsUrl: (id) => 'https://www.youtube.com/shorts/' + id,
  embedUrl: (id) => 'https://www.youtube.com/embed/' + id + '?autoplay=1&rel=0',
  thumbUrl: (id) => 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'
};

/* 2027-01-01 교체 — 실제 음성(멘트)이 들어간 유튜브 @joontour 쇼츠 6편.
   순서: ① 구마모토(기존 유지) ② 방콕 특가(2027-01-02 11:40 공개 예약본)
        ③ 다이너스티 ④ 시라차 ⑤ 아유타야 ⑥ 후아힌. */
const VIDEOS = [
  {
    id: 'yt-kumamoto',
    youtubeId: 'Xm0zA8gEYm8',
    title: '겨울 골프 · 일본 구마모토',
    region: '일본',
    desc: '겨울에도 맑은 날이 많은 규슈. 비행 1시간 30분, 구마모토 3박 4일 골프여행.',
    thumb: 'https://i.ytimg.com/vi/Xm0zA8gEYm8/oar2.jpg',
    courseId: 'kumamoto'
  },
  {
    id: 'yt-bangkok',
    youtubeId: '80n9luBk_R8',
    title: '방콕 특가 · 공항 25분, 1박 15만원',
    region: '태국',
    desc: '방콕 공항 25분 거리, 2인부터 출발. 1박 15만원에 그린피·캐디피·카트까지 포함.',
    /* 2027-01-02 11:40 공개 예약본 — 공개 전에는 유튜브 썸네일이 없어 영상에서 뽑은 사진을 씁니다. */
    thumb: 'assets/img/video/bangkok-0102.jpg',
    courseId: 'bangkok'
  },
  {
    id: 'yt-dynasty',
    youtubeId: 'AGuzx-xkwWc',
    title: '태국 골프리조트 다이너스티CC',
    region: '태국',
    desc: '1인·2인 플레이 보장, 주중 36홀. 공항 1시간 20분, 매일 푸짐한 한식.',
    thumb: 'https://i.ytimg.com/vi/AGuzx-xkwWc/oar2.jpg',
    courseId: 'dynasty'
  },
  {
    id: 'yt-siracha',
    youtubeId: 'dedl810UN4Y',
    title: '태국 시라차 · 골프장 7곳에서 하루 27홀',
    region: '태국',
    desc: '방콕 공항 약 1시간. 골프장 7곳 중 골라 치는 하루 27홀, 4성급 케이프라차 호텔.',
    thumb: 'https://i.ytimg.com/vi/dedl810UN4Y/oar2.jpg'
  },
  {
    id: 'yt-ayutthaya',
    youtubeId: 'mDYQzyomuX8',
    title: '태국 아유타야 · 하루 36홀 무제한',
    region: '태국',
    desc: '공항 1시간, 매일 다른 5개 코스. 4성급 호텔과 하루 3식까지 포함.',
    thumb: 'https://i.ytimg.com/vi/mDYQzyomuX8/oar2.jpg'
  },
  {
    id: 'yt-hauhin',
    youtubeId: 'z_-vt1cO2Bw',
    title: '후아힌 타나랏CC 장박 골프 · 1박 12만원',
    region: '태국',
    desc: '바다 앞 리조트에서 하루 27홀 그린피·카트, 한식 3식까지. 10박 이상 1박 12만 원.',
    thumb: 'https://i.ytimg.com/vi/z_-vt1cO2Bw/oar2.jpg',
    courseId: 'thanarat'
  }
];

/* 특별 기획 — 테마별 추천 코스 */
const THEMES = [
  {
    id: 'onsen',
    mark: '온천',
    title: '온천 · 힐링 골프',
    desc: '라운드가 끝나면 온천으로. 몸을 풀며 느긋하게 쉬고 싶은 분께.',
    courses: ['kedoin', 'hainan', 'fuzhou', 'dynasty']
  },
  {
    id: 'stay',
    mark: '장박',
    title: '장박 · 리조트 골프',
    desc: '골프장과 숙소가 붙어 있어, 이동 없이 매일 라운드하는 여행이에요.',
    courses: ['naraihill', 'dynasty', 'hainan', 'kotakinabalu']
  },
  {
    id: 'close',
    mark: '가성비',
    title: '가까운 해외 골프',
    desc: '짧은 비행으로 부담 없이 다녀오는 겨울 골프예요.',
    courses: ['tanonview', 'fuzhou', 'kumamoto']
  }
];
