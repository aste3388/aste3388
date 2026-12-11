/* ==========================================================================
   싸인패스 (Sign Pass) v2 — 계약 데이터
   --------------------------------------------------------------------------
   · 1호 정본 : 「제주푸른바다 황금꽃게 보리밥」 송산그린시티 새솔동본점 전수창업 계약서
                (2026-12-11 작성 · 문서번호 ASE-CT-2026-1220-01 · A4 2장 정본 그대로)
   · 조항 전문은 표준 전수창업 계약서 템플릿이며, 매장·금액·일정만 계약별 값으로 바뀝니다.
   · 링크 : ?c=saesol-20261211  (1호)  /  ?d=<base64url>  (관리자 화면에서 만든 계약)
   ========================================================================== */
(function (global) {
  "use strict";

  /* ---------------------------------------------------------------- 갑(공급자)
     관리자 화면에서 사업자를 골라 바꿀 수 있습니다(기본값 = 법인 아성투에버). */
  var SUPPLIERS = {
    corp: {
      name: "유한회사 아성투에버",
      ceo: "한성욱 (대표이사)",
      bizNo: "769-81-00734",
      corpNo: "110114-0215291",
      addr: "인천광역시 연수구 컨벤시아대로 165, 26층 브이514호(송도동, 포스코타워-송도)",
      tel: "010-2829-2837",
      email: "aste3388@naver.com",
      bank: "농협 355-0053-2515-23 (예금주 유한회사 아성투에버)",
      seal: "assets/seal.png"
    },
    trade: {
      name: "아성투에버 무역",
      ceo: "한성욱",
      bizNo: "413-20-02352",
      corpNo: "",
      addr: "인천광역시 연수구 하모니로178번길 22, 7층 707-차5호",
      tel: "010-2829-2837",
      email: "aste3388@naver.com",
      bank: "신협 132-100-980257 (예금주 한성욱)",
      seal: "assets/seal_trade.png"
    }
  };

  var SUPPLIER = SUPPLIERS.corp;

  var BRAND = "제주푸른바다 황금꽃게 보리밥";

  /* 제1조 ① 목적 — 관리자 화면에서 문구를 바꿀 수 있습니다({{brand}}는 브랜드명으로 치환). */
  var PURPOSE = "① 본 계약은 갑이 을에게 「{{brand}}」(이하 “브랜드”라 한다)의 전수창업에 필요한 창업 컨설팅, 인테리어 컨셉·디자인, 주방·홀 기물의 컨셉 및 구매처 가이드, 레시피와 운영의 전수, 초기 마케팅 방향을 제공하고, 그 대가로 을이 용역비를 지급함에 있어 양 당사자의 권리·의무와 책임의 범위를 정함을 목적으로 한다.";

  /* ---------------------------------------------------------------- 조항 템플릿
     원문(A4 2장 정본)의 문장을 그대로 옮겼습니다. 숫자·당사자만 굵게 표시합니다. */
  var CLAUSES = [
    {
      no: "제1조",
      t: "목적",
      p: [
        "{{purpose}}",
        "② 본 계약은 가맹계약이 아닌 전수창업 계약으로서, 갑이 을에게 제공하는 브랜드의 사용은 본 계약의 목적 범위 안에서만 인정된다.",
        "③ 브랜드의 상표권·브랜드명·모든 레시피 및 운영 노하우는 개인사업자 「아성투에버 무역」(대표 한성욱, 사업자등록번호 413-20-02352)의 소유이며, 갑은 그로부터 정당한 권한을 위임받아 본 전수창업 계약을 수행한다. 을은 본 계약에 따라 그 사용을 허락받는 자이다."
      ]
    },
    {
      no: "제2조",
      t: "전수창업의 범위",
      p: ["① 갑은 다음 각 호의 업무를 수행한다."],
      table: {
        num: true,
        head: ["업무", "세부 내용"],
        rows: [
          ["창업 컨설팅", "상권 분석, 메뉴 구성·가격 정책, 객단가·손익 구조 설계, 인력·오픈 준비 일정에 관한 자문"],
          ["인테리어 컨셉·디자인", "매장 컨셉 확정, 공간 구성·동선·조명·사인물·메뉴판의 디자인 시안 제시 및 시공사 협의 자문"],
          ["주방·홀 기물 컨셉 및 구매처 가이드", "주방 기물·홀 집기·비품·테이블·의자의 품목별 사양과 구매처 비교표 제공 및 선정 자문"],
          ["레시피·운영 전수", "브랜드 레시피·조리법, 위생·응대·재고 관리 등 운영 매뉴얼의 전수·교육 및 오픈 세팅 점검"],
          ["초기 마케팅 방향", "오픈 프로모션과 네이버 플레이스·블로그·SNS·체험단 등 초기 유입 방향의 설계 (집행은 별도 계약)"]
        ]
      },
      after: [
        "② 을은 갑의 업무 수행을 위하여 현장 출입, 시공·집기 의사결정, 매장 자료의 제공, 직원 채용 면접 참여 등 필요한 협조를 한다.",
        "③ 인테리어 시공비, 주방 기물·홀 집기·비품의 구입비, 인건비, 광고 실비 등 실비는 본 계약의 용역비에 포함되지 아니하며, 을의 명의로 을이 직접 계약·결제한다. 갑은 구매처 결정과 사양 확정에 관한 자문을 제공한다."
      ]
    },
    {
      no: "제3조",
      t: "업무 착수 및 추진 일정",
      p: ["① 본 계약에 따른 업무의 착수 및 추진 일정은 다음 각 호와 같다."],
      table: {
        head: ["일자", "구분", "주요 내용"],
        rows: [
          ["{{startDate}}", "착수", "계약금 입금과 동시에 창업 컨설팅, 인테리어 컨셉·디자인, 주방·홀 기물 구매처 가이드, 레시피·운영 전수를 일괄 착수한다."],
          ["{{startDate}} ~ 오픈 전", "전수 진행", "레시피·조리 실습과 운영 교육, 메뉴·가격 확정, 인테리어·기물 세팅의 확인과 보완, 오픈 준비 점검을 진행한다."],
          ["오픈 전 (협의 확정)", "전수 완료 + 오픈 지원", "레시피·운영 전수를 마쳐 전수를 완료하고(오픈 전), 오픈 당일 현장을 지원하며 초기 마케팅 세팅을 확인한다."]
        ]
      },
      after: [
        "② 제1항의 일정은 현장 공정, 인허가, 자재 수급 상황에 따라 변경될 수 있으며, 변경이 필요한 경우 양 당사자가 협의하여 조정한다. 오픈일은 을의 시설 공정 완료와 영업신고 등 인허가 완료를 전제로 을이 지정하고 양 당사자가 서면으로 확인한다."
      ]
    },
    {
      no: "제4조",
      t: "계약금액 및 지급방법",
      p: [
        "① 본 계약에 따른 용역비는 공급가액 <b>금 {{supplyWon}}원</b>(부가가치세 별도)으로 하며, 부가가치세 {{vatWon}}원을 포함한 총액은 <b>금 {{totalWon}}원</b>으로 한다.",
        "② 을은 위 용역비를 다음의 일정에 따라 갑에게 지급한다."
      ],
      pay: true,
      after: [
        "③ 을은 제2항의 각 기일에 갑의 계좌(농협 355-0053-2515-23, 예금주 유한회사 아성투에버)로 입금하며, 갑은 입금 확인 후 전자세금계산서를 발행한다. 제2항의 2차 잔금은 전수를 완료한 후 지급하며, 구체적인 지급일은 양 당사자가 협의하여 정한다.",
        "④ 을이 제2항의 지급을 지체하는 경우, 갑은 상당한 기간을 정하여 이행을 최고할 수 있고, 그 기간 내에 이행되지 아니하면 본 계약을 해지할 수 있다."
      ]
    },
    {
      no: "제5조",
      t: "브랜드 자산의 귀속·보호 및 비밀유지",
      p: [
        "① 브랜드의 상호·상표·서비스표·로고·메뉴 구성·레시피·조리법·영업 노하우·홍보물·디자인·상품 기획 등 일체의 지식재산권과 무형 자산(이하 “브랜드 자산”이라 한다)은 개인사업자 「아성투에버 무역」(대표 한성욱, 사업자등록번호 413-20-02352)의 소유이다. 갑은 브랜드 자산의 소유자로부터 정당한 권한을 위임받아 을에게 본 계약의 목적 범위 안에서 그 사용을 허락하며, 을은 이에 관하여 어떠한 권리도 주장하지 아니한다.",
        "② 을은 브랜드 자산을 본 계약에 따른 매장 1개소의 운영 목적 범위 안에서만 사용하며, 다음 각 호의 행위를 하지 아니한다."
      ],
      list: [
        "본 매장 외의 장소에서 브랜드의 명칭·로고·메뉴를 사용하는 행위",
        "브랜드 자산을 제3자에게 양도·대여·복제·공개하거나 재판매하는 행위",
        "브랜드의 상표·서비스표·지식재산권을 출원·등록하거나 제3자에게 양도·담보로 제공하는 행위",
        "레시피·조리법·영업 노하우를 제3자에게 제공하거나 유출하는 행위"
      ],
      after: [
        "③ 을이 제2항을 위반한 경우, 갑은 즉시 본 계약을 해지할 수 있으며 이로 인하여 갑 또는 브랜드 자산의 소유자에게 발생한 손해의 배상을 청구할 수 있다. 본 계약이 종료된 경우, 을은 브랜드 자산의 사용을 즉시 중지하고 갑의 요청에 따라 간판·사인물·홍보물 등을 철거한다.",
        "④ 양 당사자는 본 계약의 체결·이행 중 알게 된 상대방의 레시피·거래처·매출 등 영업 정보를 제3자에게 제공하거나 본 계약의 목적 외로 사용하지 아니하며, 이 의무는 본 계약이 종료된 후에도 유지된다."
      ]
    },
    {
      no: "제6조",
      t: "계약의 해지 및 위약금",
      p: [
        "① 갑의 업무 착수 후 을의 단순한 변심으로 본 계약을 해지하는 경우, 갑은 기수령한 금액을 반환하지 아니한다. 다만 업무 착수 전에 해지하는 경우에는 기수령액 전액을 반환한다.",
        "② 갑의 귀책 사유로 본 계약의 목적을 달성할 수 없게 된 경우, 갑은 기수령한 금액 중 미이행 부분에 상당하는 금액을 일할 계산하여 을에게 반환한다.",
        "③ 을이 정당한 사유 없이 제2조 제2항의 협조 의무를 이행하지 아니하여 업무의 진행이 곤란하게 된 경우, 갑은 서면으로 시정을 요구하고 그 요구에도 불구하고 시정되지 아니하면 본 계약을 해지할 수 있으며, 이 경우 기수행분은 정산한다.",
        "④ 천재지변, 인허가 지연, 공사 공정의 지연 등 양 당사자의 책임 없는 사유로 일정이 지연된 경우에는 그 기간만큼 일정을 연장하며, 위약금은 발생하지 아니한다."
      ]
    },
    {
      no: "제7조",
      t: "기타 및 분쟁의 해결",
      p: [
        "① 본 계약의 체결·이행과 관련한 의사표시는 서면에 의하며, 「전자문서 및 전자서명법」에 따른 전자계약·전자서명도 서면과 동일한 효력을 가진다.",
        "② 본 계약에 정하지 아니한 사항은 갑과 을이 협의하여 정하고, 협의가 이루어지지 아니한 경우에는 관계 법령 및 상관례에 따른다.",
        "③ 본 계약과 관련한 분쟁은 갑의 본점 소재지를 관할하는 법원을 제1심 전속 관할 법원으로 한다.",
        "④ 【특약 1】 갑의 의무는 제2조의 컨설팅·가이드·전수 제공이며, 갑은 매출·수익의 달성을 보장하지 아니한다. 마케팅 운영의 대행과 오픈 이후의 운영 관리는 별도의 계약으로 정한다.",
        "⑤ 【특약 2】 매장의 인테리어 공정과 기물의 발주·설치는 을이 진행하며, 갑은 이에 관한 자문과 가이드를 제공한다."
      ]
    }
  ];

  var CLOSING = "위와 같이 합의하고 본 계약의 성립을 증명하기 위하여 본 계약서 2부를 작성하여, 갑과 을이 기명날인한 후 각 1부씩 보관한다.";
  var CLOSING_NOTE = "※ 위 인감 날인란은 계약 체결 시 갑·을이 각각 법인인감 또는 사용인감을 날인한다.";

  /* ---------------------------------------------------------------- 1호 계약 */
  var CONTRACTS = [
    {
      id: "saesol-20261211",
      docNo: "ASE-CT-2026-1220-01",
      no: 1,
      kind: "전수창업",
      kicker: "BRAND TRANSFER · OPENING CONSULTING AGREEMENT",
      title: "전수창업 계약서",
      brand: BRAND,
      store: "송산그린시티 새솔동본점",
      shortName: "송산그린시티 새솔동본점 · 제주푸른바다 황금꽃게 보리밥 전수창업 계약서",
      subtitle: "「제주푸른바다 황금꽃게 보리밥」 송산그린시티 새솔동본점 전수창업",
      written: "2026. 12. 11.",
      period: "2026. 12. 20. ~ 전수 완료 시",
      startDate: "2026. 12. 20.",
      supply: 4500000,
      vat: 450000,
      total: 4950000,
      deposit: 3300000,
      balance: 1650000,
      balanceDue: "전수 완료 시 (오픈 전)",
      addr: "경기도 화성시 만세구 꽃내음2길 12-2, 111~113호 (송산그린시티 새솔동본점 · 상가 3칸)",
      scope: ["전수창업", "위탁경영 제외"],
      extra: "",
      note: ""
    }
  ];

  /* ---------------------------------------------------------------- helpers */
  function won(n) {
    return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function vatOf(total) {
    var supply = Math.round((Number(total) || 0) / 1.1);
    return { supply: supply, vat: (Number(total) || 0) - supply, total: Number(total) || 0 };
  }

  /** 계약 객체의 지급 일정(2회)을 계산해 돌려줍니다. */
  function paysOf(c) {
    if (c.pays && c.pays.length) return c.pays;
    var total = Number(c.total) || 0;
    var deposit = Number(c.deposit) || 0;
    var balance = Number(c.balance != null ? c.balance : total - deposit) || 0;
    var d1 = vatOf(deposit);
    var d2 = vatOf(balance);
    var out = [];
    if (deposit) {
      out.push({
        label: "1차 착수금",
        due: c.startDate || "",
        dueSub: "",
        desc: "전수창업 착수금 (업무 착수일)",
        supply: d1.supply, vat: d1.vat, total: d1.total
      });
    }
    if (balance) {
      out.push({
        label: "2차 잔금",
        due: c.balanceDue || "전수 완료 시",
        dueSub: "",
        desc: "레시피·운영 전수 완료 잔금",
        supply: d2.supply, vat: d2.vat, total: d2.total
      });
    }
    return out;
  }

  function withComputed(c) {
    var out = {};
    for (var k in c) if (Object.prototype.hasOwnProperty.call(c, k)) out[k] = c[k];
    out.pays = paysOf(c);
    out.supplyWon = won(c.supply);
    out.vatWon = won(c.vat);
    out.totalWon = won(c.total);
    out.depositWon = won(c.deposit);
    out.balanceWon = won(c.balance != null ? c.balance : Number(c.total) - Number(c.deposit));
    out.brand = c.brand || BRAND;
    out.supplier = supplierOf(c);
    var custom = (c.purpose && String(c.purpose).trim()) || "";
    out.purposeText = custom || rep(PURPOSE, out);
    return out;
  }

  /** 계약별 갑 정보 — 지정이 없으면 기본(법인 아성투에버) */
  function supplierOf(c) {
    var s = (c && c.supplier) || {};
    var out = {};
    for (var k in SUPPLIER) if (Object.prototype.hasOwnProperty.call(SUPPLIER, k)) out[k] = SUPPLIER[k];
    for (var j in s) if (Object.prototype.hasOwnProperty.call(s, j) && s[j] != null && s[j] !== "") out[j] = s[j];
    if (out.bizNo === SUPPLIERS.trade.bizNo && !s.seal) out.seal = SUPPLIERS.trade.seal;
    else if (!s.seal) out.seal = SUPPLIERS.corp.seal;
    return out;
  }

  function getContract(id) {
    for (var i = 0; i < CONTRACTS.length; i++) {
      if (CONTRACTS[i].id === id) return withComputed(CONTRACTS[i]);
    }
    return null;
  }

  /* ---------------------------------------------------- 링크 인코딩(관리자 → 을) */
  function b64e(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function b64d(str) {
    var s = String(str).replace(/-/g, "+").replace(/_/g, "/").replace(/[\s\r\n]/g, "");
    while (s.length % 4) s += "=";
    var bin = atob(s);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8").decode(bytes);
  }

  /** 관리자 화면에서 만든 계약을 링크용 짧은 문자열로 (기본값은 생략해 링크를 줄입니다) */
  function encode(c) {
    var o = { s: c.store, t: c.total, d: c.deposit, o: c.startDate, r: c.addr, w: c.docNo, dt: c.written };
    var brand = c.brand || BRAND;
    if (brand !== BRAND) o.b = brand;
    if (c.extra) o.x = c.extra;
    if (c.balanceDue && c.balanceDue !== "전수 완료 시 (오픈 전)") o.q = c.balanceDue;
    if (c.shortName && c.shortName !== (c.store + " · " + brand + " 전수창업 계약서")) o.n = c.shortName;
    var purpose = (c.purpose && String(c.purpose).trim()) || "";
    if (purpose && purpose !== PURPOSE) o.p = purpose;
    var g = supplierDiff(c.supplier);
    if (g) o.g = g;
    return b64e(JSON.stringify(o));
  }

  /** 기본 갑 정보와 다를 때만 [상호, 대표자, 사업자번호, 법인번호, 주소, 연락처, 이메일, 계좌] */
  function supplierDiff(s) {
    if (!s) return null;
    var keys = ["name", "ceo", "bizNo", "corpNo", "addr", "tel", "email", "bank"];
    var out = [], diff = false;
    for (var i = 0; i < keys.length; i++) {
      var a = s[keys[i]] == null ? "" : String(s[keys[i]]);
      var b = SUPPLIER[keys[i]] == null ? "" : String(SUPPLIER[keys[i]]);
      if (a !== b) diff = true;
      out.push(a);
    }
    return diff ? out : null;
  }

  function supplierFrom(g) {
    if (!g || !g.length) return null;
    var keys = ["name", "ceo", "bizNo", "corpNo", "addr", "tel", "email", "bank"];
    var o = {};
    for (var i = 0; i < keys.length && i < g.length; i++) {
      if (g[i] != null && g[i] !== "") o[keys[i]] = String(g[i]);
    }
    return o;
  }

  /** 링크 문자열 → 계약 객체 */
  function decode(payload) {
    var o = JSON.parse(b64d(payload));
    var total = Number(o.t) || 0;
    var deposit = Number(o.d) || 0;
    var v = vatOf(total);
    var brand = o.b || BRAND;
    var c = {
      id: o.i || o.w || "ct-" + String(payload).slice(0, 10),
      docNo: o.w || "",
      kind: "전수창업",
      kicker: "BRAND TRANSFER · OPENING CONSULTING AGREEMENT",
      title: "전수창업 계약서",
      brand: brand,
      store: o.s || "",
      shortName: o.n || (o.s + " · " + brand + " 전수창업 계약서"),
      subtitle: "「" + brand + "」 " + (o.s || "") + " 전수창업",
      written: o.dt || o.o || "",
      period: (o.o || "") + " ~ 전수 완료 시",
      startDate: o.o || "",
      supply: v.supply, vat: v.vat, total: total,
      deposit: deposit, balance: total - deposit,
      balanceDue: o.q || "전수 완료 시 (오픈 전)",
      addr: o.r || "",
      scope: ["전수창업", "위탁경영 제외"],
      extra: o.x || "",
      purpose: o.p || "",
      supplier: supplierFrom(o.g),
      note: "",
      custom: true
    };
    return withComputed(c);
  }

  /** 체결본 보관용 텍스트(조항 전문 그대로, 태그 제거) */
  function contractText(c) {
    var w = withComputed(c);
    var S = w.supplier || SUPPLIER;
    var lines = [];
    lines.push(w.title + " [" + (c.docNo || "") + "]");
    lines.push(w.subtitle);
    lines.push("작성일 " + (c.written || "") + " / 계약기간 " + (c.period || ""));
    lines.push("");
    lines.push("갑(계약 당사자·전수 수행): " + S.name + " / 대표자 " + S.ceo + " / 사업자등록번호 " + S.bizNo);
    lines.push("  주소 " + S.addr);
    lines.push("  연락처 " + S.tel + " · " + S.email);
    lines.push("  입금계좌 " + S.bank);
    lines.push("브랜드 소유자: 개인사업자 「아성투에버 무역」 / 대표 한성욱 / 사업자등록번호 413-20-02352");
    lines.push("  (브랜드 자산의 상표권·브랜드명·레시피·운영 노하우 소유 · 갑은 정당한 권한을 위임받아 수행)");
    lines.push("");
    lines.push(S.name + "(이하 “갑”이라 한다)와 ____________(이하 “을”이라 한다)는, 갑이 보유한 「" + w.brand + "」 브랜드의 전수창업에 관하여 양 당사자가 신의성실의 원칙에 따라 다음과 같이 계약(이하 “본 계약”이라 한다)을 체결한다.");
    lines.push("");
    lines.push("[계약 개요]");
    lines.push("총 계약금액: 공급가액 금 " + w.supplyWon + "원 + 부가가치세 " + w.vatWon + "원 = 합계 금 " + w.totalWon + "원 (VAT 포함)");
    lines.push("지급 일정: 1차 착수금 " + w.depositWon + "원 (" + (w.startDate || "") + ") / 2차 잔금 " + w.balanceWon + "원 (" + (w.balanceDue || "") + ")");
    lines.push("대상 매장: " + (w.addr || "") + " 「" + w.brand + "」 " + w.store);
    lines.push("");
    CLAUSES.forEach(function (cl) {
      lines.push(cl.no + " (" + cl.t + ")");
      lines.push(rep(cl.p.join("\n"), w).replace(/<[^>]+>/g, ""));
      if (cl.table) {
        cl.table.rows.forEach(function (r) {
          lines.push(" - " + rep(r.join(" | "), w));
        });
      }
      if (cl.pay) {
        w.pays.forEach(function (p) {
          lines.push(" - " + p.label + " / " + p.due + " / " + p.desc + " / 공급가액 " + won(p.supply) + " / 부가세 " + won(p.vat) + " / 합계 " + won(p.total));
        });
      }
      if (cl.list) cl.list.forEach(function (t, i) { lines.push(" " + (i + 1) + ". " + t); });
      if (cl.after) lines.push(rep(cl.after.join("\n"), w).replace(/<[^>]+>/g, ""));
      if (cl.no === "제7조" && c.extra) lines.push("⑥ 【특약 3】 " + c.extra);
      lines.push("");
    });
    lines.push(CLOSING);
    lines.push("");
    lines.push(c.written + "  (갑) " + S.name + "  (을) ______________");
    return lines.join("\n");
  }

  function rep(str, w) {
    return String(str)
      .replace(/\{\{brand\}\}/g, w.brand || BRAND)
      .replace(/\{\{purpose\}\}/g, w.purposeText || "")
      .replace(/\{\{startDate\}\}/g, w.startDate || "")
      .replace(/\{\{supplyWon\}\}/g, w.supplyWon)
      .replace(/\{\{vatWon\}\}/g, w.vatWon)
      .replace(/\{\{totalWon\}\}/g, w.totalWon)
      .replace(/\{\{depositWon\}\}/g, w.depositWon)
      .replace(/\{\{balanceWon\}\}/g, w.balanceWon);
  }

  global.SignPass = {
    SUPPLIER: SUPPLIER,
    SUPPLIERS: SUPPLIERS,
    BRAND: BRAND,
    PURPOSE: PURPOSE,
    CLAUSES: CLAUSES,
    CLOSING: CLOSING,
    CLOSING_NOTE: CLOSING_NOTE,
    CONTRACTS: CONTRACTS,
    DEFAULT_ID: "saesol-20261211",
    won: won,
    vatOf: vatOf,
    paysOf: paysOf,
    withComputed: withComputed,
    supplierOf: supplierOf,
    getContract: getContract,
    encode: encode,
    decode: decode,
    contractText: contractText,
    rep: rep
  };
})(window);
