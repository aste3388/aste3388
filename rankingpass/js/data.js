/* ============================================================
   랭킹패스 — 실데이터 시드 & 기준 정보
   · 시연용 샘플 가맹점(142곳)·가짜 순위·가짜 체험단은 전부 제거했습니다.
   · 실제 계약 매장은 1곳(송림복장어 민물장어 무한리필 수원인계점)이며,
     값은 2026-12-06 안세은 대리(@ahnsejun8) 회신 기준입니다.
   · 아직 수집 전인 항목(블로그·릴스 순위 등)은 숫자를 만들지 않고
     '측정 대기'로 표시합니다.
   · 실시간 DB(Google Sheets + Apps Script)가 연결되면 이 시드는
     최초 1회 초기값으로만 쓰이고, 이후에는 시트 값이 우선합니다.
   ============================================================ */
(function () {
  'use strict';
  const RP = (window.RP = window.RP || {});

  RP.VERSION = 3;
  RP.DATA_AS_OF = '2026-12-06';

  RP.CONFIG = {
    brand: '랭킹패스',
    masterEmail: 'aste3388@gmail.com',
    masterName: '한성욱',
    account: { bank: 'NH농협', number: '355-0053-2515-23', holder: '유한회사 아성투에버' },
    fee: 150000,                       // 랭킹패스 월 이용료(부가세 별도)
    mallUrl: 'https://aste3388.github.io/aste3388/mall/',
    /* 실시간 DB — Apps Script 웹앱 배포 후 .../exec 주소를 넣으면 원격 동기화로 전환됩니다.
       (마스터 콘솔 [실시간 DB 연결]에서 주소·관리자 키를 입력해도 됩니다. 그 값이 우선) */
    gasUrl: 'https://script.google.com/macros/s/AKfycbxInwTlRYVGlhjCwTD3wFwDn-lW2gns8FLNOEnZpH5NlidaGXMVORzIFemIyvPd6-A/exec',
    sheetName: '랭킹패스_실시간_DB',
    sheetUrl: 'https://docs.google.com/spreadsheets/d/1b4ZuEb8qtT2VwCo3jmw8NlpknxVQwtH4Vymi1Mrs5ZY/edit',
    /* 일일 매출 달력·매출순위 분석 UI — 2026-12-06 디자인 확정 */
    salesUi: true,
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

  /* ---------- 실제 계약 매장 ---------- */
  const STORES = [
    {
      id: 'srk',
      name: '송림복장어 민물장어 무한리필 수원인계점',
      shortName: '송림복장어 수원인계점',
      region: '수원 인계동',
      category: '장어·민물장어 무한리필',
      email: 'ahnsejun8@gmail.com',     // 가맹 등록 Google 계정(로그인 연결)
      owner: '안세준',
      ceo: '안세준',
      phone: '031-223-9493',
      bizNo: '486-25-02132',
      taxEmail: 'yds4992@naver.com',
      payDay: null,                     // 결제일 확인 중 — 확정되면 마스터 콘솔에서 지정
      fee: 150000,                      // 월 이용료(부가세 별도)
      contractFee: 1500000,             // 계약금(부가세 별도)
      contractDate: '2026-11-30',
      mktgStart: '2026-11-30',          // 마케팅 시작일(분석 기준)
      beforeWeek: 0,                    // 마케팅 시작 전 주간 평균 매출(원) — 미입력
      paid: false,
      taxIssued: false,
      joined: '2026-11-30',
      real: true,
    },
    /* ---------- 대표님 전용 (블로그 단일 모드) ---------- */
    /* 계약 매장이 아니라 대표님이 직접 쓰는 화면입니다. 매출·결제 집계에서 제외됩니다. */
    {
      id: 'aste',
      name: '아성투에버 (장마키 블로그)',
      shortName: '아성투에버 (장마키 블로그)',
      region: '대표님 전용',
      category: '네이버 블로그 순위 추적',
      email: '',                         // 가맹 로그인 계정 아님(마스터 콘솔에서 [화면 ↗]으로 진입)
      owner: '한성욱',
      ceo: '한성욱',
      phone: '010-2829-2837',
      bizNo: '769-81-00734',
      taxEmail: 'aste3388@gmail.com',
      payDay: null,
      fee: 0,
      contractFee: 0,
      contractDate: '',
      mktgStart: '',
      beforeWeek: 0,
      paid: true,
      taxIssued: false,
      joined: '2026-12-07',
      real: true,
      internal: true,                    // 내부 매장 — 매출·계약·결제 집계 제외
      blogOnly: true,                    // 네이버 블로그 단일 모드
      channels: ['blog'],
      blogId: 'aste3388',
      blogName: '장마키 | 장사 마스터키',
      blogUrl: 'https://blog.naver.com/aste3388',
    },
  ];

  /* ---------- 실제 측정 순위 (2026-12-06 09:10, 광고 제외 진성 순위) ---------- */
  /* rank: null = 순위권 밖. out 값이 화면에 그대로 표기됩니다. */
  RP.SEED_RANKS = {
    srk: {
      place: {
        measuredAt: '2026-12-06 09:10',
        measuredBy: '안세은 대리(@ahnsejun8)',
        pending: false,
        main: [
          { kw: '인계동 맛집', rank: null, out: '75위권 밖' },
          { kw: '수원 인계동 맛집', rank: null, out: '75위권 밖' },
          { kw: '수원시청역 맛집', rank: null, out: '75위권 밖' },
          { kw: '인계동 회식', rank: null, out: '75위권 밖' },
          { kw: '인계동 고기집', rank: null, out: '75위권 밖' },
          { kw: '나혜석거리 맛집', rank: null, out: '75위권 밖' },
          { kw: '수원 장어 맛집', rank: null, out: '75위권 밖' },
          { kw: '인계동 장어', rank: 10, out: null },
          { kw: '인계동 무한리필', rank: 15, out: null },
          { kw: '수원 장어 무한리필', rank: 7, out: null },
        ],
        sub: [
          { kw: '인계동 가족모임', rank: null, out: '75위권 밖' },
          { kw: '수원 가족외식', rank: null, out: '75위권 밖' },
          { kw: '수원 회식장소', rank: null, out: '7위권 밖 (전체 7개)' },
          { kw: '인계동 저녁', rank: null, out: '49위권 밖 (전체 49개)' },
          { kw: '인계동 술집', rank: null, out: '75위권 밖' },
          { kw: '인계동 보양식', rank: null, out: '75위권 밖' },
          { kw: '수원 민물장어', rank: 48, out: null },
          { kw: '인계동 단체식당', rank: 29, out: null },
          { kw: '수원시청역 회식', rank: null, out: '75위권 밖' },
          { kw: '인계동 가성비 맛집', rank: null, out: '75위권 밖' },
        ],
      },
      blog: {
        measuredAt: '',
        pending: true,
        note: '측정 대기 · 12/5~6 신규 발행 및 계정 연동 진행 중',
        main: [],
        sub: [],
      },
      insta: {
        measuredAt: '',
        pending: true,
        note: '측정 대기 · 12/5~6 신규 발행 및 계정 연동 진행 중',
        main: [],
        sub: [],
      },
    },
    /* ---------- 대표님 블로그(blog.naver.com/aste3388) 실측 ---------- */
    /* 2026-12-07 00:12 측정 · 네이버 통합검색 '블로그' 탭(정확도순) 비로그인 · 광고 제외 유기 순위.
       60개 키워드 중 1~50위 안에 든 11개만 숫자를 적고, 나머지는 '순위권 밖'으로 그대로 둡니다. */
    aste: {
      blog: {
        measuredAt: '2026-12-07 00:12',
        measuredBy: '장마키 자동화 AI',
        pending: false,
        note: '네이버 통합검색 블로그 탭 · 광고 제외 진성 순위',
        main: [
          { kw: '주류도매', rank: 9, out: null, logNo: '224479136512', title: '주류 도매, 같은 소주인데 왜 단가가 다를까요? 단가 낮추는 두 가지 노하우' },
          { kw: '주류도매상', rank: 28, out: null, logNo: '224478644126', title: '수도권 업소용 주류 납품 주류 도매상, 4,000여 종 주 4회 배송 생맥주 냉각기까지' },
          { kw: '주류업체', rank: 6, out: null, logNo: '224480475227', title: '주류 업체 고르는 기준, 낮은 단가보다 중요한 매출 컨설팅과 맞춤 설계' },
          { kw: '주류배송', rank: 28, out: null, logNo: '224478644126', title: '수도권 업소용 주류 납품 주류 도매상, 4,000여 종 주 4회 배송 생맥주 냉각기까지' },
          { kw: '수박주스', rank: null, out: '순위권 밖' },
          { kw: '수박주스1L', rank: null, out: '순위권 밖' },
          { kw: '수박주스원액', rank: null, out: '순위권 밖' },
          { kw: '업소용수박주스', rank: null, out: '순위권 밖' },
          { kw: '카페수박주스', rank: null, out: '순위권 밖' },
          { kw: '냉동수박주스', rank: null, out: '순위권 밖' },
          { kw: '수박주스베이스', rank: null, out: '순위권 밖' },
          { kw: '망고주스1L', rank: null, out: '순위권 밖' },
          { kw: '파인애플주스1L', rank: null, out: '순위권 밖' },
          { kw: '토마토주스1L', rank: null, out: '순위권 밖' },
          { kw: '라임주스1L', rank: null, out: '순위권 밖' },
          { kw: '용과주스1L', rank: null, out: '순위권 밖' },
          { kw: '냉동아보카도', rank: null, out: '순위권 밖' },
          { kw: '아보카도다이스', rank: null, out: '순위권 밖' },
          { kw: '아보카도다이스1kg', rank: null, out: '순위권 밖' },
          { kw: '업소용아보카도', rank: null, out: '순위권 밖' },
          { kw: '망고다이스', rank: null, out: '순위권 밖' },
          { kw: '냉동망고다이스', rank: null, out: '순위권 밖' },
          { kw: '아이스망고다이스', rank: null, out: '순위권 밖' },
          { kw: '업소용냉동망고', rank: null, out: '순위권 밖' },
          { kw: '생선까스', rank: null, out: '순위권 밖' },
          { kw: '업소용생선까스', rank: null, out: '순위권 밖' },
          { kw: '냉동생선까스', rank: null, out: '순위권 밖' },
          { kw: '대용량생선까스', rank: null, out: '순위권 밖' },
          { kw: '급식생선까스', rank: null, out: '순위권 밖' },
          { kw: '생선까스도매', rank: null, out: '순위권 밖' },
          { kw: '생선까스2.5kg', rank: null, out: '순위권 밖' },
          { kw: '메로구이도매', rank: null, out: '순위권 밖' },
          { kw: '업소용메로', rank: null, out: '순위권 밖' },
          { kw: '오만둥이', rank: null, out: '순위권 밖' },
          { kw: '오만둥이10kg', rank: null, out: '순위권 밖' },
          { kw: '절단쭈꾸미', rank: null, out: '순위권 밖' },
          { kw: '업소용쭈꾸미', rank: null, out: '순위권 밖' },
          { kw: '쭈꾸미도매', rank: null, out: '순위권 밖' },
          { kw: '낙지다리', rank: null, out: '순위권 밖' },
          { kw: '낙지다리도매', rank: null, out: '순위권 밖' },
          { kw: '바지락살', rank: null, out: '순위권 밖' },
          { kw: '바지락살10kg', rank: null, out: '순위권 밖' },
          { kw: '가오리날개', rank: null, out: '순위권 밖' },
          { kw: '냉동꽃게10kg', rank: null, out: '순위권 밖' },
          { kw: '업소용냉동꽃게', rank: 1, out: null, logNo: '224502210065', title: '업소용 냉동 꽃게(원물·절단), 수율 좋은 꽃게 선별부터 해동 노하우·간장게장 소스 황금레시피까지 총정리' },
          { kw: '냉동꽃게도매', rank: null, out: '순위권 밖' },
          { kw: '통꽃게4kg', rank: null, out: '순위권 밖' },
          { kw: '절단꽃게도매', rank: null, out: '순위권 밖' },
          { kw: '황게도매', rank: null, out: '순위권 밖' },
          { kw: '냉동아구', rank: 1, out: null, logNo: '224499125115', title: '아구찜·아구수육 업소용 냉동아귀, 중국산 선동이 유리한 이유 (해동·손질·포션 보관 총정리)' },
          { kw: '업소용아구', rank: 1, out: null, logNo: '224499125115', title: '아구찜·아구수육 업소용 냉동아귀, 중국산 선동이 유리한 이유 (해동·손질·포션 보관 총정리)' },
          { kw: '아구도매', rank: null, out: '순위권 밖' },
          { kw: '손질아구', rank: 5, out: null, logNo: '224499125115', title: '아구찜·아구수육 업소용 냉동아귀, 중국산 선동이 유리한 이유 (해동·손질·포션 보관 총정리)' },
          { kw: '아구찜용아구', rank: 1, out: null, logNo: '224499125115', title: '아구찜·아구수육 업소용 냉동아귀, 중국산 선동이 유리한 이유 (해동·손질·포션 보관 총정리)' },
          { kw: '순살아구', rank: null, out: '순위권 밖' },
          { kw: '업소용오징어', rank: 27, out: null, logNo: '224503821674', title: '업소용 선동오징어·포클랜드오징어 선별법, 할복오징어와 원물 수율·전처리 인건비 차이까지' },
          { kw: '냉동오징어', rank: null, out: '순위권 밖' },
          { kw: '할복오징어', rank: 14, out: null, logNo: '224503821674', title: '업소용 선동오징어·포클랜드오징어 선별법, 할복오징어와 원물 수율·전처리 인건비 차이까지' },
          { kw: '솔방울오징어', rank: null, out: '순위권 밖' },
          { kw: '원양오징어', rank: null, out: '순위권 밖' },
        ],
        sub: [],
      },
    },
  };

  /* ---------- 실제 체험단 (블로그 1차 DM 4명 · 2026-12-05 발송) ---------- */
  /* 방문 확정 전이므로 리스트에는 표시되지 않고 '답장 대기'로만 집계됩니다. */
  const DM_LOGS = [
    { id: 'dm1', account: 'yeahtree_', nick: '시오' },
    { id: 'dm2', account: 'hformula', nick: '쓰담쓰다담' },
    { id: 'dm3', account: 'dalji_log', nick: '달지어리' },
    { id: 'dm4', account: 'muksorong', nick: '소롱이의 먹투어 기록' },
  ];
  RP.SEED_EXPS = DM_LOGS.map((d) => ({
    id: d.id, storeId: 'srk', ch: 'blog', account: d.account, nick: d.nick,
    name: '', party: '', phone: '', provide: '',
    dm: '2026-12-05', reply: '', coord: '', visit: '', review: '',
    url: '', rating: null, phase: 'dm',
    followers: null, views: null, real: null, posts: null,
  }));

  /* ---------- 매장 피클에게 내리는 업무 지시 (시트 업무지시_매장피클용 초기값) ---------- */
  RP.SEED_TASKS = [
    {
      id: 'T-0001', date: '2026-12-06', storeId: 'srk', owner: '안세은 대리',
      kind: '순위 수집',
      title: '네이버 플레이스 20개 키워드 순위 매일 기록',
      body: '매일 09:00~10:00 사이에 플레이스 20개 키워드(메인 10·서브 10)의 광고 제외 진성 순위를 확인해 시트 [키워드_순위] 탭에 한 줄씩 기록합니다.',
      rule: '측정일 YYYY-MM-DD · 플랫폼 칸(place/blog/insta)을 반드시 구분해 각각 따로 측정·입력(합산·대체 금지) · 75위 밖은 "75위권 밖" · 추정값 금지',
      start: '2026-12-06', due: '', status: '진행중', memo: '12-06 최초 측정 완료',
    },
    {
      id: 'T-0002', date: '2026-12-06', storeId: 'srk', owner: '안세은 대리',
      kind: '순위 수집',
      title: '블로그·인스타 릴스 순위 측정 시작',
      body: '12/5~6 신규 발행분과 계정 연동이 끝나는 대로 블로그·릴스 키워드 순위를 측정해 [키워드_순위] 탭 플랫폼 칸을 "blog"·"insta"로 구분해 기록합니다.',
      rule: '측정 전에는 시트에 아무 행도 넣지 않습니다(빈칸 = 집계 대기로 표시됨)',
      start: '2026-12-06', due: '2026-12-10', status: '대기', memo: '',
    },
    {
      id: 'T-0004', date: '2026-12-06', storeId: 'srk', owner: '안세은 대리',
      kind: '순위 수집',
      title: '3대 플랫폼 순위 매일 개별 측정·입력',
      body: '네이버 플레이스·네이버 블로그·인스타그램 릴스 각각에서 같은 키워드 목록의 순위를 따로 측정해 [키워드_순위] 탭에 플랫폼별로 나눠 기록합니다.',
      rule: '탭 컬럼: 플랫폼 = place / blog / insta · 구분 = main / sub · 플랫폼 간 순위를 합치거나 대신 넣지 않습니다 · 측정 못 한 플랫폼은 행을 만들지 않습니다(앱은 측정 대기 표시)',
      start: '2026-12-06', due: '', status: '진행중', memo: '플레이스 20개 측정 완료 · 블로그/릴스는 발행·계정 연동 후 시작',
    },
    {
      id: 'T-0003', date: '2026-12-06', storeId: 'srk', owner: '안세은 대리',
      kind: '체험단',
      title: '블로그 1차 DM 4명 답장·방문 조율',
      body: '12/05 발송한 블로그 1차 DM(시오·쓰담쓰다담·달지어리·소롱이의 먹투어 기록) 답장을 확인하고, 방문일이 정해지면 [체험단_현황] 탭의 방문일·상태(방문확정)를 업데이트합니다.',
      rule: '상태 값: DM발송 / 답장 / 조율 / 방문확정 / 방문완료 / 후기완료 · 방문확정 전에는 앱 리스트에 표시되지 않습니다',
      start: '2026-12-05', due: '2026-12-12', status: '진행중', memo: '',
    },
  ];

  /* ---------- 공지 ---------- */
  function buildNotices() {
    return [
      {
        id: 'n1', tag: '필독', date: '2026-12-06', must: true,
        title: '[필독] 랭킹패스 실데이터 전환 및 가맹 계정 안내',
        body: '안녕하세요, 아성투에버 장사 마스터키입니다.\n\n랭킹패스가 시연용 샘플 데이터에서 실제 매장 데이터로 전환되었습니다. 반드시 가맹 등록된 Google 계정으로 로그인해야 내 매장의 순위와 체험단 현황이 보입니다.\n\n· 최초 로그인 시 사업자등록증 · 세금계산서 수취 이메일 · 점주 핸드폰 번호를 등록해 주세요.\n· 순위는 유료 광고를 제외한 진성 순위만 집계하며, 측정되지 않은 키워드는 숫자 대신 \'측정 대기\'로 표시됩니다.\n· 체험단은 방문이 확정된 건만 리스트에 표시됩니다.',
      },
      {
        id: 'n2', tag: '안내', date: '2026-12-05', must: false,
        title: '광고 제외 진성 순위 산정 기준 안내',
        body: '네이버 플레이스·블로그 순위 측정 시 파워링크·플레이스 광고·블로그 광고(비즈) 영역은 제외하고, 실제 유기적으로 노출되는 순위만 집계합니다.\n\n예를 들어 맛집 검색 상위 1~3위가 광고라면 그 아래 실제 순위를 1위부터 다시 계산해 표시합니다. 측정 결과가 75위 밖이면 \'75위권 밖\'으로 표기하며, 추정 숫자를 넣지 않습니다.',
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

  /* ---------- 목표 키워드 (플랫폼별 · 점주가 보드에서 직접 추가·삭제) ---------- */
  const TARGET_KW = {
    main: ['인계동 맛집', '수원 인계동 맛집', '수원시청역 맛집', '인계동 회식', '인계동 고기집',
           '나혜석거리 맛집', '수원 장어 맛집', '인계동 장어', '인계동 무한리필', '수원 장어 무한리필'],
    sub: ['인계동 가족모임', '수원 가족외식', '수원 회식장소', '인계동 저녁', '인계동 술집',
          '인계동 보양식', '수원 민물장어', '인계동 단체식당', '수원시청역 회식', '인계동 가성비 맛집'],
  };
  function kwSet() { return { main: TARGET_KW.main.slice(), sub: TARGET_KW.sub.slice() }; }

  /* 3대 플랫폼 공통 기본 키워드 — 순위는 플랫폼별로 따로 측정·저장합니다. */
  RP.SEED_KEYWORDS = { srk: { place: kwSet(), blog: kwSet(), insta: kwSet() } };

  /* 대표님 블로그 - 60개 키워드 (2열 30행 보드) */
  RP.BLOG_KEYWORDS = ['주류도매', '주류도매상', '주류업체', '주류배송', '수박주스', '수박주스1L', '수박주스원액', '업소용수박주스', '카페수박주스', '냉동수박주스', '수박주스베이스', '망고주스1L', '파인애플주스1L', '토마토주스1L', '라임주스1L', '용과주스1L', '냉동아보카도', '아보카도다이스', '아보카도다이스1kg', '업소용아보카도', '망고다이스', '냉동망고다이스', '아이스망고다이스', '업소용냉동망고', '생선까스', '업소용생선까스', '냉동생선까스', '대용량생선까스', '급식생선까스', '생선까스도매', '생선까스2.5kg', '메로구이도매', '업소용메로', '오만둥이', '오만둥이10kg', '절단쭈꾸미', '업소용쭈꾸미', '쭈꾸미도매', '낙지다리', '낙지다리도매', '바지락살', '바지락살10kg', '가오리날개', '냉동꽃게10kg', '업소용냉동꽃게', '냉동꽃게도매', '통꽃게4kg', '절단꽃게도매', '황게도매', '냉동아구', '업소용아구', '아구도매', '손질아구', '아구찜용아구', '순살아구', '업소용오징어', '냉동오징어', '할복오징어', '솔방울오징어', '원양오징어'];
  RP.SEED_KEYWORDS.aste = { blog: { main: RP.BLOG_KEYWORDS.slice(), sub: [] } };
  /* 키워드 그룹 — 보드에서 그룹 색과 추이 팝업에 표기 */
  RP.BLOG_GROUPS = {
    '주류도매': ['주류 도매', 1],
    '주류도매상': ['주류 도매', 1],
    '주류업체': ['주류 도매', 1],
    '주류배송': ['주류 도매', 1],
    '수박주스': ['수박주스·과일주스', 2],
    '수박주스1L': ['수박주스·과일주스', 2],
    '수박주스원액': ['수박주스·과일주스', 2],
    '업소용수박주스': ['수박주스·과일주스', 2],
    '카페수박주스': ['수박주스·과일주스', 2],
    '냉동수박주스': ['수박주스·과일주스', 2],
    '수박주스베이스': ['수박주스·과일주스', 2],
    '망고주스1L': ['수박주스·과일주스', 2],
    '파인애플주스1L': ['수박주스·과일주스', 2],
    '토마토주스1L': ['수박주스·과일주스', 2],
    '라임주스1L': ['수박주스·과일주스', 2],
    '용과주스1L': ['수박주스·과일주스', 2],
    '냉동아보카도': ['과일 다이스', 3],
    '아보카도다이스': ['과일 다이스', 3],
    '아보카도다이스1kg': ['과일 다이스', 3],
    '업소용아보카도': ['과일 다이스', 3],
    '망고다이스': ['과일 다이스', 3],
    '냉동망고다이스': ['과일 다이스', 3],
    '아이스망고다이스': ['과일 다이스', 3],
    '업소용냉동망고': ['과일 다이스', 3],
    '생선까스': ['업소용 생선까스', 4],
    '업소용생선까스': ['업소용 생선까스', 4],
    '냉동생선까스': ['업소용 생선까스', 4],
    '대용량생선까스': ['업소용 생선까스', 4],
    '급식생선까스': ['업소용 생선까스', 4],
    '생선까스도매': ['업소용 생선까스', 4],
    '생선까스2.5kg': ['업소용 생선까스', 4],
    '메로구이도매': ['초고마진 수산물', 5],
    '업소용메로': ['초고마진 수산물', 5],
    '오만둥이': ['초고마진 수산물', 5],
    '오만둥이10kg': ['초고마진 수산물', 5],
    '절단쭈꾸미': ['초고마진 수산물', 5],
    '업소용쭈꾸미': ['초고마진 수산물', 5],
    '쭈꾸미도매': ['초고마진 수산물', 5],
    '낙지다리': ['초고마진 수산물', 5],
    '낙지다리도매': ['초고마진 수산물', 5],
    '바지락살': ['초고마진 수산물', 5],
    '바지락살10kg': ['초고마진 수산물', 5],
    '가오리날개': ['초고마진 수산물', 5],
    '냉동꽃게10kg': ['꽃게·아구·오징어', 6],
    '업소용냉동꽃게': ['꽃게·아구·오징어', 6],
    '냉동꽃게도매': ['꽃게·아구·오징어', 6],
    '통꽃게4kg': ['꽃게·아구·오징어', 6],
    '절단꽃게도매': ['꽃게·아구·오징어', 6],
    '황게도매': ['꽃게·아구·오징어', 6],
    '냉동아구': ['꽃게·아구·오징어', 6],
    '업소용아구': ['꽃게·아구·오징어', 6],
    '아구도매': ['꽃게·아구·오징어', 6],
    '손질아구': ['꽃게·아구·오징어', 6],
    '아구찜용아구': ['꽃게·아구·오징어', 6],
    '순살아구': ['꽃게·아구·오징어', 6],
    '업소용오징어': ['꽃게·아구·오징어', 6],
    '냉동오징어': ['꽃게·아구·오징어', 6],
    '할복오징어': ['꽃게·아구·오징어', 6],
    '솔방울오징어': ['꽃게·아구·오징어', 6],
    '원양오징어': ['꽃게·아구·오징어', 6],
  };

  RP.buildSeed = function () {
    const ranks = {};
    Object.keys(RP.SEED_RANKS).forEach((sid) => {
      ranks[sid] = JSON.parse(JSON.stringify(RP.SEED_RANKS[sid]));
    });
    const kwConfig = {};
    Object.keys(RP.SEED_KEYWORDS).forEach((sid) => {
      kwConfig[sid] = JSON.parse(JSON.stringify(RP.SEED_KEYWORDS[sid]));
    });
    return {
      v: RP.VERSION,
      session: null,
      stores: STORES.map((s) => Object.assign({}, s)),
      onboard: {},
      banners: buildBanners(),
      notices: buildNotices(),
      ranks,                                   // { storeId: { place|blog|insta: {main,sub,measuredAt,pending,note} } }
      rankTrend: {},                           // { storeId: { plat: { kw: [{d, rank}] } } }
      exps: RP.SEED_EXPS.map((e) => Object.assign({}, e)),
      history: [],                             // 과거 방문 기록 — 수집 전
      sales: {},                               // { storeId: { 'YYYY-MM-DD': 매출(원) } }
      kwConfig,                                // { storeId: { plat: { main:[], sub:[] } } }
      tasks: RP.SEED_TASKS.map((t) => Object.assign({}, t)),
      seenNotice: '',
      seenBilling: '',
      sync: { lastAt: '', mode: 'local', dirty: false },
      ui: { platform: 'place', calMonth: '', completedOpen: true },
    };
  };
})();
