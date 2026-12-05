# 아성투에버 · 장마키 통합 공개 자사몰

누구나 링크로 접속해 상품을 둘러보고 **무통장 계좌이체**로 주문하는 공개 자사몰.
정적 페이지이며 GitHub Pages `gh-pages` 브랜치의 `mall/` 폴더로 배포된다.

- 공개 주소: https://aste3388.github.io/aste3388/mall/
- 결제: 무통장 계좌이체 전용 (NH농협 355-0053-2515-23 / 예금주 유한회사 아성투에버)
- 담당: 아성투에버 (대표 한성욱), 제작 김가온 대리
- 최초 제작: 2026-12-05

## 파일 구성

| 파일 | 역할 |
| --- | --- |
| `index.html` | 페이지 본문·상품 카드(정적 마크업)·주문서·문의 모달 |
| `style.css` | 디자인 토큰·레이아웃 (WHITE / 딥그린 `#1B4332` / 버건디 `#8C1D40`) |
| `app.js` | 카테고리 탭, 장바구니(localStorage), 주문 폼 전송, 문의 모달 |
| `assets/fonts/` | Pretendard 3종 + 명조 서브셋 woff2 |
| `assets/logo-a2.webp` | 아성투에버 정식 A2 로고 (헤더) |
| `assets/jangsa-symbol.webp` | 장마키 심볼 (헤더·푸터) |
| `assets/og.png` | 공유 카드 이미지 |
| `assets/img/*.webp` | 수산물 카드 사진 (760px, 웹프 변환) |

## 카테고리 (5)

| 탭 | 키 | 구성 |
| --- | --- | --- |
| 01 아카데미 · 마케팅 교육 | `edu` | 원데이 49,000원 / 정규 4일 12시간 990,000원 + 수료생 특전 안내 카드 |
| 02 장마키 10대 마스터 패스 | `pass` | 올인원 월 150,000 / 수료생 월 43,000 / 개별 10종(마인드패스 무료) |
| 03 프리미엄 수산물 · 갑각류 | `sea` | 황금꽃게·연평도 꽃게·간장·양념게장 — **준비 중 · 견적 문의** |
| 04 업소용 벌크 수산 | `bulk` | 통아귀·아귀꼬리·명란·명태곤이·페루새우·절단황게·덴뿌라새우 — **준비 중** |
| 05 식자재 · 음료 · 소스 OEM | `food` | 느루 과일주스·60여 종 소스 OEM·삼성웰스토리 2만 품목 — **준비 중** |

- `바로 주문`(data-mode="order") 상품은 장바구니 담기 → 주문서 작성 → 주문번호 발급 → 계좌 안내로 이어진다.
- `준비 중`(data-mode="inquiry") 상품은 `견적·입고 문의` 모달에서 성함·연락처·수량/규격을 받아 **같은 Google Form**으로 접수된다(`Q…` 접수번호).

## 접수 구조 (Google Forms)

- 설문지: **아성투에버·장마키 자사몰 주문서 (mall 접수)**
  - ID `1sO_TwQUSrXF-S6RCUNDoUAl2rNBdxMxE0W4em4elPp8`
  - 편집 https://docs.google.com/forms/d/1sO_TwQUSrXF-S6RCUNDoUAl2rNBdxMxE0W4em4elPp8/edit
  - 응답은 같은 화면 `응답` 탭에서 확인 (필요하면 `응답 → 스프레드시트에 연결`)
- 랜딩페이지(`self-marketing/`)의 기존 설문지 `1eYiL6Xn…`와는 **별개**이며 서로 건드리지 않는다.
- `app.js` 상단 `E` 객체가 필드 매핑이다.

| 항목 | entry |
| --- | --- |
| 주문번호 | `entry.437482165` |
| 주문 상품 | `entry.1572455164` |
| 결제 금액 합계 | `entry.542430162` |
| 성함 / 상호 | `entry.1944783277` |
| 연락처 | `entry.241723706` |
| 입금자명 | `entry.1415277545` |
| 세금계산서 발행 여부 | `entry.775812555` (`발행 필요` / `발행 불필요`) |
| 사업자등록번호 | `entry.981541653` |
| 세금계산서 수령 이메일 | `entry.193170423` |
| 요청사항 | `entry.1579948861` |
| 주문 일시 | `entry.1154244939` |
| 개인정보 수집 동의 | `entry.1401617298` (`동의합니다`) |

> 설문지 문항을 추가·수정하면 responder HTML의 `FB_PUBLIC_LOAD_DATA_`에서 entry 번호를 다시 확인해 `E`에 반영해야 한다.

## 자주 고치는 곳

- 상품 추가/수정: `index.html`의 `.card` — `data-id`(고유), `data-cat`, `data-cat-label`, `data-price`(원, 숫자만), `data-unit`, `data-mode`(`order`/`inquiry`)
- 가격 표기: 카드 안 `.price` 텍스트와 `data-price`를 **같이** 수정
- 카테고리 안내문: `#catdesc`의 `data-all` / `data-edu` / `data-pass` / `data-sea` / `data-bulk` / `data-food`
- 계좌: `app.js`의 `ACCOUNT` + `index.html`의 계좌 표기 3곳(히어로·주문요약·완료화면·푸터)
- 파비콘/OG: `assets/favicon.png`, `assets/og.png`
- CSS·JS를 수정하면 `index.html`의 `?v=` 값을 함께 올린다(캐시).

## 배포

```bash
cd work/aste3388-ghp          # gh-pages 작업트리
git add mall && git commit -m "자사몰: ..." && git push origin HEAD:gh-pages
```
