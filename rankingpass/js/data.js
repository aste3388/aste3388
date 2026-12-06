/* ============================================================
   랭킹패스 — 데이터 시드 & 순위 생성
   · 실제 가맹 계약 전 데모 기준 데이터입니다. (마스터 콘솔에서 수정 가능)
   · '장마키 AI' / '아성투에버' 명칭만 사용합니다.
   ============================================================ */
(function () {
  'use strict';
  const RP = (window.RP = window.RP || {});

  RP.CONFIG = {
    brand: '랭킹패스',
    masterEmail: 'aste3388@gmail.com',
    masterName: '한성욱',
    account: { bank: 'NH농협', number: '355-0053-2515-23', holder: '유한회사 아성투에버' },
    fee: 150000,
    mallUrl: 'https://aste3388.github.io/aste3388/mall/',
    demoStoreEmail: 'ahnsejun8@gmail.com',
    newPending: 10,
  };

  RP.CHANNEL = {
    blog: { label: '네이버 블로그', short: '블로그', cls: 'blog', action: '게시글 보기' },
    insta: { label: '인스타그램 릴스', short: '릴스', cls: 'insta', action: '릴스 보기' },
    note: { label: '리뷰노트', short: '리뷰노트', cls: 'note', action: '리뷰 보기' },
  };

  RP.PLATFORM = {
    place: { label: '네이버 플레이스', short: '플레이스' },
    blog: { label: '네이버 블로그', short: '블로그' },
    insta: { label: '인스타그램 릴스', short: '릴스' },
  };

  /* ---------- 유틸 ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0);
  }
  RP.hash = hash;
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
  function pad2(n) { return String(n).padStart(2, '0'); }
  RP.pad2 = pad2;

  /* ---------- 가맹점 ---------- */
  const BASE_STORES = [
    {
      id: 'srk', name: '송림복장어 수원인계점', region: '수원 인계동', category: '장어·민물장어',
      email: 'ahnsejun8@gmail.com', owner: '안세준', phone: '010-1234-5678',
      bizNo: '124-85-12345', ceo: '안세준', taxEmail: 'ahnsejun8@naver.com',
      payDay: 9, fee: 150000, paid: false, taxIssued: false, joined: '2026-11-01',
      dmBase: 24, demo: true,
    },
    {
      id: 'asik', name: 'A식당 강남역점', region: '서울 강남', category: '한식·정식',
      email: 'asik.gangnam@gmail.com', owner: '김태호', phone: '010-9999-8888',
      bizNo: '214-22-44120', ceo: '김태호', taxEmail: 'asik.tax@gmail.com',
      payDay: 3, fee: 150000, paid: false, taxIssued: false, joined: '2026-10-12',
    },
    {
      id: 'blue', name: '블루트렁크 거북섬점', region: '시흥 거북섬', category: '카페·브런치',
      email: 'bluetrunk.sea@gmail.com', owner: '이수민', phone: '010-2222-3333',
      bizNo: '140-33-55217', ceo: '이수민', taxEmail: 'bluetrunk@naver.com',
      payDay: 5, fee: 150000, paid: true, taxIssued: true, joined: '2026-09-20',
    },
    {
      id: 'asung', name: '아성투에버 직영점', region: '인천 송도', category: '직영·교육',
      email: 'aste3388@gmail.com', owner: '한성욱', phone: '—',
      bizNo: '769-81-00734', ceo: '한성욱', taxEmail: 'aste3388@gmail.com',
      payDay: 1, fee: 150000, paid: true, taxIssued: true, joined: '2026-08-01',
    },
    {
      id: 'hwang', name: '황금게장 화성새솔점', region: '화성 새솔동', category: '게장·보리밥',
      email: 'hwanggeum.saesol@gmail.com', owner: '박정민', phone: '010-4444-5555',
      bizNo: '615-44-77310', ceo: '박정민', taxEmail: 'hwanggeum.tax@gmail.com',
      payDay: 20, fee: 150000, paid: true, taxIssued: false, joined: '2026-10-02',
    },
  ];

  const REGIONS = [
    '수원 인계동', '수원 영통', '수원 광교', '안산 고잔동', '안산 단원구', '화성 새솔동', '시흥 배곧', '시흥 거북섬',
    '부천 상동', '성남 정자동', '평택 고덕', '안양 범계', '광명 철산', '용인 수지', '인천 송도', '김포 장기',
    '화성 동탄', '군포 산본', '의왕 내손', '오산 원동', '성남 위례', '수원 매탄', '안산 선부동', '부천 중동',
    '인천 논현', '용인 기흥', '평택 비전', '화성 봉담', '광주 경안', '여주 여흥', '충주 연수', '천안 불당',
  ];
  const BRANDS = [
    '송림복장어', '바다마을', '참숯갈비', '명가삼겹', '바다회센터', '진미족발', '촌닭갈비', '한우명가',
    '계절밥상', '소문난칼국수', '바다장어', '골드뷔페', '서해안낙지', '본가곰탕', '온천집', '수변포차',
    '초원양궁', '명품수산', '버거앤비어', '카페그린', '빈티지커피', '별밤호프', '하늘정원', '산들바람',
    '황토숯불', '바다향', '제주모둠', '새솔회관', '대박횟집', '명동찌개', '강촌닭갈비', '별미분식',
    '서울치킨', '고향집', '골목식당', '늘봄밥집', '소담한상', '담은', '만복식당', '행복분식',
    '청춘식당', '우리동네', '진한국밥', '바른식탁', '오늘의집밥', '정갈한상', '돌담길', '한옥정원',
    '솔밭가든', '노을정원', '갈매기집', '참좋은고기', '서민갈비', '돼지마을', '포차골목', '바다물회',
    '물회마을', '숯불명가', '왕돈까스', '소바곳간', '우동야', '라멘공방', '스시오마카세', '참치명가',
  ];
  const CATEGORIES = ['장어·민물장어', '한식·정식', '고기·숯불', '해산물·횟집', '분식·국밥', '카페·브런치', '주점·호프', '일식·스시', '보양식', '베이커리'];
  const SURNAMES = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황', '안', '송', '류', '홍'];
  const GIVEN1 = ['민', '서', '지', '예', '도', '하', '수', '준', '태', '유', '현', '은', '정', '다', '진', '성', '재', '동', '승', '미'];
  const GIVEN2 = ['준', '연', '호', '윤', '진', '서', '영', '희', '민', '수', '아', '은', '혁', '우', '경', '빈', '솔', '람', '겸', '찬'];

  function makePerson(rng) {
    return pick(rng, SURNAMES) + pick(rng, GIVEN1) + pick(rng, GIVEN2);
  }
  function makePhone(rng) {
    return '010-' + (1000 + Math.floor(rng() * 9000)) + '-' + (1000 + Math.floor(rng() * 9000));
  }
  function shiftPhone(p, k) {
    const [a, b, c] = p.split('-');
    return [a, b, String((Number(c) + k) % 10000).padStart(4, '0')].join('-');
  }

  function buildStores() {
    const stores = BASE_STORES.map((s) => Object.assign({}, s));
    const rng = mulberry32(20261206);
    const nowD = new Date().getDate();
    const used = new Set(stores.map((s) => s.name));
    let i = 0;
    // 137개 생성 — 정상 131 · 결제 임박 4 · 미결제 2 (합계 142 / 134 / 5 / 3)
    while (stores.length < 142) {
      const region = REGIONS[i % REGIONS.length];
      const brand = BRANDS[(i * 7 + Math.floor(i / REGIONS.length) * 3) % BRANDS.length];
      const name = brand + ' ' + region.replace(/\s/g, '') + '점';
      i++;
      if (used.has(name)) continue;
      used.add(name);
      const n = stores.length;
      let paid = true, payDay = 1 + Math.floor(rng() * 27);
      if (n >= 136 && n <= 139) {                                                           // 결제 임박 4곳 (D-3 ~ D-1)
        paid = false;
        payDay = Math.min(28, nowD + [1, 2, 3, 3][n - 136]);
      } else if (n >= 140) {                                                                 // 미결제 2곳 (결제일 경과 → 잠금)
        paid = false;
        payDay = Math.max(1, nowD - (n === 140 ? 2 : 4));
      }
      stores.push({
        id: 'st' + n,
        name,
        region,
        category: CATEGORIES[n % CATEGORIES.length],
        email: 'shop' + n + '@rankingpass.kr',
        owner: makePerson(rng),
        phone: makePhone(rng),
        bizNo: [100 + Math.floor(rng() * 800), 10 + Math.floor(rng() * 80), String(10000 + Math.floor(rng() * 80000))].join('-'),
        ceo: makePerson(rng),
        taxEmail: 'tax' + n + '@bizmail.kr',
        payDay,
        fee: 150000,
        paid,
        taxIssued: paid && rng() > 0.35,
        joined: '2026-0' + (1 + (n % 9)) + '-' + pad2(1 + (n % 27)),
      });
    }
    return stores;
  }

  /* ---------- 순위 키워드 ---------- */
  const KW = {
    srk: {
      place: {
        main: [['인계동맛집', 11, 1], ['인계동장어', 7, 1], ['수원장어', 13, 2], ['수원민물장어', 31, 4], ['수원장어무한리필', 6, 0],
               ['인계동회식', 17, 2], ['인계동단체석', 22, -1], ['수원장어접대', 28, 2], ['인계동장어집', 8, 1], ['수원보양식', 18, 1]],
        sub: [['수원장어맛집', 9, 2], ['인계동무한리필', 12, 2], ['수원단체회식', 15, 3], ['수원시청장어', 8, 1], ['인계동보양식', 14, 2],
              ['수원삼겹살', 24, 3], ['인계동저녁맛집', 20, -2], ['수원맛집추천', 10, 2], ['인계동가족외식', 18, 2], ['수원회식장소', 4, 1]],
      },
      blog: {
        main: [['인계동맛집', 14, 2], ['수원장어맛집', 9, 1], ['인계동장어', 6, 2], ['수원민물장어', 19, 3], ['수원장어무한리필', 11, 1],
               ['인계동회식', 15, 1], ['수원보양식', 22, -1], ['인계동단체석', 17, 2], ['수원장어', 8, 1], ['인계동맛집추천', 12, 1]],
        sub: [['수원시청맛집', 13, 2], ['인계동술집', 21, 1], ['수원회식장소', 10, 3], ['인계동장어집', 7, 2], ['수원가족외식', 16, 1],
              ['인계동점심', 25, -1], ['수원장어접대', 9, 1], ['인계동맛집블로그', 5, 2], ['수원민물장어맛집', 18, 2], ['인계동모임장소', 14, 1]],
      },
      insta: {
        main: [['인계동맛집', 9, 1], ['수원맛집', 12, 2], ['인계동장어', 7, 1], ['인계동데이트', 15, 2], ['수원장어', 10, 1],
               ['인계동핫플', 18, 3], ['수원맛집추천', 6, 1], ['인계동저녁', 21, -1], ['수원회식', 13, 2], ['인계동맛집릴스', 4, 2]],
        sub: [['수원릴스맛집', 8, 1], ['인계동릴스', 11, 2], ['수원장어릴스', 6, 2], ['인계동맛집추천', 13, 1], ['수원데이트맛집', 17, 3],
              ['인계동회식장소', 9, -1], ['수원핫플', 20, 2], ['인계동보양식', 12, 1], ['수원장어맛집', 7, 1], ['인계동야식', 16, 2]],
      },
    },
  };

  const TAIL = {
    place: {
      main: ['맛집', '회식', '단체석', '가족외식', '점심맛집', '저녁맛집', '모임장소', '예약맛집', '주차맛집', '상견례'],
      sub: ['맛집추천', '회식장소', '가성비', '숨은맛집', '현지인맛집', '데이트', '술집', '정식', '특수부위', '오마카세'],
    },
    blog: {
      main: ['맛집', '리뷰', '회식', '단체', '가족외식', '점심', '저녁', '추천', '후기', '예약'],
      sub: ['블로그맛집', '내돈내산', '웨이팅', '주차', '가성비', '모임', '소개', '방문후기', '메뉴추천', '코스'],
    },
    insta: {
      main: ['맛집', '릴스', '핫플', '데이트', '회식', '야식', '점심', '저녁', '카페', '브런치'],
      sub: ['릴스맛집', '인스타맛집', '핫플추천', '데이트코스', '회식장소', '야식추천', '점심추천', '저녁추천', '분위기맛집', '주말나들이'],
    },
  };

  const RANK_CACHE = {};

  RP.ranksFor = function (store, platform) {
    const key = store.id + ':' + platform;
    if (RANK_CACHE[key]) return RANK_CACHE[key];
    const fixed = KW[store.id] && KW[store.id][platform];
    let data;
    if (fixed) {
      data = { main: fixed.main.map((k) => ({ kw: k[0], rank: k[1], delta: k[2] })), sub: fixed.sub.map((k) => ({ kw: k[0], rank: k[1], delta: k[2] })) };
    } else {
      const rng = mulberry32(hash(store.id + platform));
      const base = store.region.split(' ')[0];
      const dong = store.region.split(' ').pop();
      const prefixes = [base + ' ', dong + ' ', '', store.name.split(' ')[0] + ' '];
      const mk = (tails, offset) => tails.map((t, i) => {
        const pre = prefixes[(i + offset) % prefixes.length];
        const kw = (pre + t).trim();
        const rank = 2 + Math.floor(rng() * 44);
        const d = Math.floor(rng() * 5) - 2;
        return { kw, rank, delta: d };
      });
      data = {
        main: mk(TAIL[platform].main.slice(0, 10), 0),
        sub: mk(TAIL[platform].sub.slice(0, 10), 2),
      };
    }
    RANK_CACHE[key] = data;
    return data;
  };

  /** 일별 순위 추이 (이번 달 1일 ~ 오늘) — 마지막 값은 현재 순위 */
  RP.trendFor = function (store, platform, item) {
    const rng = mulberry32(hash(store.id + platform + item.kw));
    const now = new Date();
    const day = now.getDate();
    const out = [];
    let cur = item.rank + 4 + Math.floor(rng() * 8);
    for (let d = 1; d <= day; d++) {
      const drift = Math.round((item.rank - cur) / Math.max(2, day - d + 1));
      cur = Math.max(1, Math.min(80, cur + drift + (Math.floor(rng() * 5) - 2)));
      out.push({ d, rank: d === day ? item.rank : cur });
    }
    if (out.length === 1) out.unshift({ d: 0, rank: item.rank + 2 });
    return out;
  };

  /* ---------- 체험단 기록 ---------- */
  const ACCOUNTS = {
    blog: ['suwon_mat', 'ingye_foodie', 'matzip_daily', 'suhwon_eats', 'gg_food_note', 'daily_matzip', 'incheon_blog', 'onetwo_table'],
    insta: ['@suwon_tasty', '@ingye_foodie', '@matzip.ingye', '@suhwon_eat', '@gg_foodie', '@daily.matzip', '@yummy_suwon', '@table.one'],
    note: ['먹보라미', '경기맛집러', '수원한입', '동네한바퀴', '오늘뭐먹지', '맛집노트', '한상차림', '미식일기'],
  };

  function makeFeedback(channel, name) {
    const goods = [
      '장어가 비리지 않고 살이 두툼해서 만족도가 높았고, 복분자 하이볼 서비스 덕분에 테이블 분위기가 정말 좋았습니다.',
      '민물장어 특유의 잡내가 없고 숯불 향이 진해서 사진보다 실제가 더 좋다는 반응이 많았습니다.',
      '단체석 간격이 넓어 회식하기 편했고, 직원분이 불 조절을 직접 해주셔서 편하게 식사했습니다.',
      '보양식 메뉴 구성이 알차고 반찬 리필이 빨라서 가족 단위 손님에게 특히 좋겠다는 인상을 받았습니다.',
    ];
    const bads = [
      '저녁 7시 피크타임에 숯불 리필 요청이 한 번 누락되어 10분 정도 기다렸습니다. 셀프바 집게 개수를 조금 더 늘리면 좋겠습니다.',
      '주차장 진입로가 좁아 초행길 손님이 헷갈릴 수 있습니다. 입구 안내판을 크게 부착하면 좋겠습니다.',
      '웨이팅 안내가 구두로만 이뤄져 대기 시간을 가늠하기 어려웠습니다. 대기 현황판이나 문자 안내가 있으면 좋겠습니다.',
      '2인 방문 시 테이블이 다소 비좁게 느껴졌습니다. 2인석 간격을 조금만 넓혀 주세요.',
    ];
    const warns = [
      '입구 쪽 좌석은 문이 열릴 때 외풍이 살짝 들어오니 겨울철 방문 손님께는 안쪽 자리 안내가 필요해 보입니다.',
      '계단이 있는 2층 좌석은 유아 동반 손님에게 위험할 수 있어 안내 문구가 있으면 좋겠습니다.',
      '주말에는 예약 손님이 많아 30분 전 도착 안내를 미리 드리는 편이 좋습니다.',
      '화장실이 건물 공용이라 영업 마감 시간에는 이용이 제한될 수 있습니다.',
    ];
    const rng = mulberry32(hash(channel + name));
    return { good: pick(rng, goods), bad: pick(rng, bads), warn: pick(rng, warns) };
  }

  function buildExperiences() {
    const list = [];
    const add = (o) => list.push(Object.assign({ storeId: 'srk', history: false }, o));

    // 방문 확정(예정) — 리스트 상단 노출
    add({
      id: 'e1', ch: 'insta', account: '@suwon_tasty', name: '이서연', party: '2명', phone: '010-9876-5432',
      provide: '7만원 이용권\n초코빵 현장 결제', dm: '2026-12-05', reply: '2026-12-05', coord: '2026-12-06',
      visit: '2026-12-08', review: null, url: '', rating: null, phase: 'scheduled',
      followers: '12,480', views: '3,200', real: 92, posts: 8,
    });
    add({
      id: 'e2', ch: 'blog', account: 'suwon_mat', name: '김민준', party: '2명', phone: '010-1234-5678',
      provide: '7만원 이용권\n복분자 하이볼 2잔 서비스', dm: '2026-12-04', reply: '2026-12-04', coord: '2026-12-05',
      visit: '2026-12-09', review: null, url: '', rating: null, phase: 'scheduled',
      followers: '2,140', views: '1,180', real: 88, posts: 12,
    });
    add({
      id: 'e3', ch: 'insta', account: '@ingye_foodie', name: '박수진', party: '2명', phone: '010-3333-4444',
      provide: '7만원 이용권\n초코빵 현장 결제', dm: '2026-12-04', reply: '2026-12-05', coord: '2026-12-05',
      visit: '2026-12-10', review: null, url: '', rating: null, phase: 'scheduled',
      followers: '31,200', views: '9,800', real: 95, posts: 15,
    });
    add({
      id: 'e4', ch: 'note', account: '먹보라미', name: '최유리', party: '3명', phone: '010-7777-8888',
      provide: '10만원 이용권\n단체석 우선 배정', dm: '2026-12-03', reply: '2026-12-03', coord: '2026-12-04',
      visit: '2026-12-11', review: null, url: '', rating: null, phase: 'scheduled',
      followers: '1,860', views: '740', real: 81, posts: 5,
    });

    // 완료 — 회색 음영 · 최하단
    const done = [
      ['e5', 'blog', 'matzip_daily', '박지훈', '3~4명', '010-5555-7777', '10만원 이용권\n단체석 우선 배정', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-05', 'https://blog.naver.com/matzip_daily/224512345', 9.8],
      ['e6', 'note', '경기맛집러', '정우성', '3명', '010-8888-9999', '10만원 이용권\n복분자 하이볼 2잔 서비스', '2026-11-25', '2026-11-25', '2026-11-26', '2026-11-28', '2026-12-04', 'https://reviewnote.com/gg_mat/224411', 9.1],
      ['e7', 'insta', '@ingye_foodie', '박수진', '2명', '010-3333-4444', '7만원 이용권\n초코빵 현장 결제', '2026-11-24', '2026-11-24', '2026-11-25', '2026-12-02', '2026-12-05', 'https://instagram.com/reel/Cx92kLq/', 8.2],
      ['e8', 'blog', 'gg_food_note', '김도윤', '2명', '010-2468-1357', '7만원 이용권\n복분자 하이볼 2잔 서비스', '2026-11-20', '2026-11-20', '2026-11-21', '2026-11-29', '2026-12-03', 'https://blog.naver.com/gg_food_note/224388110', 9.5],
      ['e9', 'insta', '@suhwon_eat', '이하늘', '2명', '010-1212-3434', '7만원 이용권\n초코빵 현장 결제', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-28', '2026-12-02', 'https://instagram.com/reel/Cx68pQm/', 8.7],
      ['e10', 'blog', 'daily_matzip', '오세훈', '4명', '010-7979-1313', '10만원 이용권\n단체석 우선 배정', '2026-11-14', '2026-11-15', '2026-11-16', '2026-11-25', '2026-12-01', 'https://blog.naver.com/daily_matzip/224301255', 9.0],
      ['e11', 'insta', '@matzip.ingye', '윤지안', '2명', '010-4545-6767', '7만원 이용권\n복분자 하이볼 2잔 서비스', '2026-11-11', '2026-11-11', '2026-11-12', '2026-11-22', '2026-11-27', 'https://instagram.com/reel/Cx41tTz/', 8.4],
      ['e12', 'note', '수원한입', '강태윤', '3명', '010-3030-9090', '10만원 이용권\n단체석 우선 배정', '2026-11-06', '2026-11-07', '2026-11-08', '2026-11-17', '2026-11-23', 'https://reviewnote.com/suwon/224155', 9.2],
    ];
    done.forEach((d) => {
      add({
        id: d[0], ch: d[1], account: d[2], name: d[3], party: d[4], phone: d[5], provide: d[6],
        dm: d[7], reply: d[8], coord: d[9], visit: d[10], review: d[11], url: d[12], rating: d[13],
        phase: 'completed', feedback: makeFeedback(d[1], d[3]),
        followers: '', views: '', real: 70 + (hash(d[2]) % 28), posts: 4 + (hash(d[2]) % 12),
      });
    });
    return list;
  }

  /** 지난 방문 기록 (달력·기간 검색용) — 2026-10 ~ 2026-12-05 */
  function buildHistory() {
    const rng = mulberry32(777001);
    const out = [];
    const channels = ['blog', 'insta', 'note'];
    const novStart = new Date(2026, 9, 12);
    const total = 46;
    for (let i = 0; i < total; i++) {
      const d = new Date(novStart.getTime() + i * 1000 * 60 * 60 * 24 * 1.2);
      const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
      if (y === 2026 && m === 12 && day > 5) continue;
      const ch = channels[i % 3];
      const account = ACCOUNTS[ch][Math.floor(rng() * ACCOUNTS[ch].length)];
      const name = makePerson(rng);
      const party = ['2명', '2명', '3명', '3~4명', '4명'][Math.floor(rng() * 5)];
      const visit = `${y}-${pad2(m)}-${pad2(day)}`;
      const reviewDate = new Date(d.getTime() + 1000 * 60 * 60 * 24 * (3 + Math.floor(rng() * 4)));
      const review = `${reviewDate.getFullYear()}-${pad2(reviewDate.getMonth() + 1)}-${pad2(reviewDate.getDate())}`;
      const rating = Math.round((7.8 + rng() * 2.1) * 10) / 10;
      const url = ch === 'blog' ? 'https://blog.naver.com/' + account + '/224' + (300000 + i * 137)
        : ch === 'insta' ? 'https://instagram.com/reel/Cx' + (50 + i) + 'kL' + (i % 9) + '/'
          : 'https://reviewnote.com/' + encodeURIComponent(account) + '/224' + (100 + i * 7);
      out.push({
        id: 'h' + i, storeId: 'srk', ch, account, name, party, phone: makePhone(rng),
        provide: party === '2명' ? '7만원 이용권\n복분자 하이볼 2잔 서비스' : '10만원 이용권\n단체석 우선 배정',
        dm: visit, reply: visit, coord: visit, visit, review, url, rating,
        phase: 'completed', history: true, feedback: makeFeedback(ch, name),
      });
    }
    return out;
  }

  /* ---------- 공지 ---------- */
  function buildNotices() {
    return [
      {
        id: 'n1', tag: '필독', date: '2026-12-06', must: true,
        title: '[필독] 랭킹패스 v1.0 정식 오픈 및 구글 로그인 필수 안내',
        body: '안녕하세요, 아성투에버 장사 마스터키입니다.\n\n랭킹패스 v1.0이 정식 오픈했습니다. 반드시 가맹 등록된 Google 계정으로 로그인해야 내 매장의 순위와 체험단 현황이 보입니다.\n\n· 최초 로그인 시 사업자등록증 · 세금계산서 수취 이메일 · 점주 핸드폰 번호를 반드시 등록해 주세요.\n· 리뷰노트 · 인스타그램 · 카페 체험단은 장마키 자동화 AI가 매일 수집해 24시 기준으로 반영합니다.\n· 순위는 유료 광고를 제외한 진성 순위만 집계합니다.',
      },
      {
        id: 'n2', tag: '안내', date: '2026-12-05', must: false,
        title: '광고 제외 진성 순위 산정 기준 안내',
        body: '네이버 플레이스·블로그 순위 측정 시 파워링크·플레이스 광고·블로그 광고(비즈) 영역은 제외하고, 실제 유기적으로 노출되는 순위만 집계합니다.\n\n예를 들어 맛집 검색 상위 1~3위가 광고라면 그 아래 실제 순위를 1위부터 다시 계산해 표시합니다. 매일 24시에 갱신되며, 전날 대비 상승 ▲ / 하락 ▼ 도 함께 표시됩니다.',
      },
      {
        id: 'n3', tag: '점검', date: '2026-12-04', must: false,
        title: '12월 정기 점검 안내 (12/13 02:00 ~ 04:00)',
        body: '보다 안정적인 서비스를 위해 2026년 12월 13일(일) 02:00~04:00 정기 점검을 진행합니다.\n\n점검 시간 동안 순위 수집과 체험단 자동 발송이 잠시 중단되며, 점검 종료 후 자동으로 재개됩니다. 이용에 불편을 드려 죄송합니다.',
      },
      {
        id: 'n4', tag: '안내', date: '2026-12-02', must: false,
        title: '체험단 후기 7일 마감 규정 안내',
        body: '방문 체험단은 방문일로부터 7일 안에 후기 게시글 URL을 등록해야 합니다.\n\n7일이 지나면 자동으로 후기 대기(D-n) 알림이 발송되며, 10일이 넘으면 다음 달 체험단 선정에서 제외될 수 있습니다. 매장 화면의 [후기 확인] 버튼에서 좋았던 점·부족한 점·주의할 점을 함께 확인해 주세요.',
      },
      {
        id: 'n5', tag: '필독', date: '2026-12-01', must: true,
        title: '[필독] 세금계산서 발행용 사업자등록증 등록 요청',
        body: '매월 말일 결제 완료 매장을 대상으로 홈택스 대량 세금계산서를 발행합니다.\n\n사업자등록증이 등록되지 않은 매장은 발행이 보류되니, 로그인 화면의 온보딩에서 사업자등록증(사진·PDF)과 세금계산서 수취 이메일을 반드시 등록해 주세요. 등록 정보는 세금계산서 발행과 정산 목적으로만 사용됩니다.',
      },
    ];
  }

  /* ---------- 배너 ---------- */
  function buildBanners() {
    return {
      login: {
        img: 'assets/banner-gejang.jpg',
        imgSm: 'assets/banner-gejang-sm.jpg',
        title: '싸고 맛있는 푸짐한 장마키 몰',
        sub: '업소용 제주 황금꽃게 · 수산물 · 주류 B2B 최저가',
        cta: '바로가기 ↗',
        link: RP.CONFIG.mallUrl,
        updated: '2026-12-06',
      },
      main: {
        img: 'assets/banner-gejang.jpg',
        imgSm: 'assets/banner-gejang-sm.jpg',
        title: '싸고 맛있는 푸짐한 장마키 몰',
        sub: '제주 황금꽃게 · 업소용 수산물 · 주류 도매',
        cta: '장마키 몰 바로가기 ↗',
        link: RP.CONFIG.mallUrl,
        updated: '2026-12-06',
      },
    };
  }

  RP.buildSeed = function () {
    return {
      v: 1,
      session: null,
      stores: buildStores(),
      onboard: {},
      banners: buildBanners(),
      notices: buildNotices(),
      exps: buildExperiences(),
      history: buildHistory(),
      seenNotice: '',
      seenBilling: '',
      ui: { platform: 'place', calMonth: '', completedOpen: true },
    };
  };
})();
