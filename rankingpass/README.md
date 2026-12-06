# 랭킹패스 (RANKING PASS)

아성투에버가 만든 AI 자동화 시스템 — **네이버 플레이스 · 네이버 블로그 · 인스타그램 릴스의 광고 제외 진성 순위**와
**체험단 방문·후기**를 한 화면에서 관리하는 점주용 웹앱입니다.

- 서비스 주소 : https://aste3388.github.io/aste3388/rankingpass/
- 배포 위치 : `aste3388/aste3388` 저장소 `gh-pages` 브랜치의 `rankingpass/`
- 폰트 : Pretendard (로컬 woff2 포함)
- 팔레트 : 딥그린 `#123124` · 버건디 `#6B1D2F` · 금색 `#C9A449` · 화이트 · 블랙

## 파일 구성

| 경로 | 설명 |
| --- | --- |
| `index.html` | 로그인 · 매장 · 마스터 콘솔 3개 화면의 골격 |
| `style.css` | 5색 팔레트, 모바일(360~480) · PC(960~1200+) 반응형 |
| `js/data.js` | 데모 시드 데이터(가맹점 142곳, 순위 키워드, 체험단 기록, 공지) |
| `js/app.js` | 렌더링·상태(localStorage)·팝업·CSV·PWA 설치 |
| `manifest.webmanifest`, `sw.js` | 홈 화면 설치(PWA) + 오프라인 최소 캐시 |
| `assets/` | 로고 아이콘(192·512·apple-touch), OG 이미지, 상단 배너, Pretendard |
| `tools/make_icons.py` | 아이콘 · OG · 배너 리사이즈 생성 스크립트 |
| `tools/verify.py`, `tools/verify_extra.py` | Playwright 화면·동작 검증 스크립트 |

## 화면

1. **로그인 & 최초 온보딩** — 상단 고정 배너 ①, 왕관 로고, Google 계정 선택(대표님·송림복 인계점 빠른 전환),
   사업자등록증(사진/PDF)·세금계산서 이메일·점주 핸드폰 필수 등록, 필독 공지 팝업, 앱 설치 안내
2. **매장 메인** — 상단 배너 ②, 결제/계좌 슬림 박스(계좌 복사), 결제일 안내·D-3 빨간 경고·D-3 팝업·미결제 잠금,
   3대 플랫폼 순위 보드(10+10 키워드, 클릭 시 월별 SVG 추이), 월별 방문 달력 + 기간·방문자 검색 + AI 총평,
   4칸 KPI, 체험단 리스트(5칸 진행표·계정 분석 토글·후기 상세 팝업)
3. **마스터 콘솔** — 매출 3지표, 세금계산서 CSV(UTF-8 BOM), 상태 필터 4종·검색·월별 결제 달력,
   2줄 가맹점 리스트(결제일 변경·계산서 발행 토글·입금확인/잠금해제·사업자증·화면↗·신규 매장),
   상단 배너 2종 슬롯 관리, 공지 관리

## 데이터 · 데모 기준

- 모든 상태는 브라우저 `localStorage` 키 `rankingpass.v1` 에 저장됩니다. 초기화는 개발자도구에서
  `localStorage.removeItem('rankingpass.v1')` 후 새로고침.
- 기본 가맹점 142곳(정상 134 · 결제 임박 5 · 미결제 3)과 순위·체험단 기록은 **화면 시연용 샘플 데이터**입니다.
  실제 계약 정보로 교체할 때는 `js/data.js` 의 `BASE_STORES` · `KW` · `buildExperiences()` 를 수정하세요.
- 결제일 기본값(송림복 인계점 9일)은 오늘 날짜 기준 D-3 팝업이 보이도록 잡아 둔 값이며, 마스터 콘솔에서 바로 바꿀 수 있습니다.
- 사업자등록증·배너 이미지는 서버로 전송되지 않고 브라우저에만 보관됩니다(정적 사이트).

## 한계 (실서비스 전환 시)

- 실제 Google OAuth가 아닌 **계정 선택 UI 기반 데모 로그인**입니다. 실서비스에는 Google Identity Services 연동이 필요합니다.
- 서버가 없어 매장·마스터 간 데이터가 기기별로 따로 저장됩니다. 다중 매장 동기화·결제 확인 자동화는
  Google Apps Script(시트) 또는 별도 백엔드 연동이 필요합니다.
- 입금 확인은 Gmail 알림을 사람이 확인해 `입금확인`을 누르는 구조이며, 자동 연동은 구현되어 있지 않습니다.

## 배포

```bash
cd work/aste3388-ghp
git add rankingpass && git commit -m "랭킹패스: 점주용 순위·체험단 관리 웹앱 배포"
git push origin gh-pages-deploy:gh-pages
gh api repos/aste3388/aste3388/pages/builds/latest --jq '.status'
```
