# 장사 마스터키 · 셀프 마케팅 아카데미 랜딩페이지

소기업·소상공인 대상 셀프 마케팅 교육(원데이 90분 → 정규 2일 6시간 → VIP 전담 대행)의 세일즈 랜딩페이지.
정적 페이지이며 GitHub Pages의 `gh-pages` 브랜치에서 `self-marketing/` 폴더로 배포된다.

- 공개 주소: https://aste3388.github.io/aste3388/self-marketing/
- 담당: 아성투에버 (대표 한성욱), 제작 김가온 대리

## 파일 구성

| 파일 | 역할 |
| --- | --- |
| `index.html` | 페이지 본문(전체 카피) |
| `style.css` | 디자인(네이비·크림·골드, 명조 헤드라인) |
| `app.js` | 스크롤 등장, 모바일 메뉴, 신청 폼 전송 |
| `assets/fonts/` | Pretendard(본문), Noto Serif KR(제목) 서브셋 woff2 |
| `assets/og.png`, `assets/favicon.png` | 공유 카드 이미지, 파비콘 |

## 섹션 구조 (2026-12-05 전면 개편)

1. **히어로 & 도입** — 확정 슬로건, 자영업 현실(수출 편중·양극화), 절대 하면 안 되는 2가지(어뷰징 / 매일 수동 운영), 해답(90% AI 자동화 → 노동력을 CS·주방·서비스로)
2. **원데이 90분 커리큘럼** — PART 1 15분 / PART 2 20분 / PART 3 20분 / PART 4 25분(업종 12대 사례) / PART 5 10분(Q&A·마스터패스 혜택)
3. **정규 교육 과정** — 2일 총 6시간(저녁 3시간×2일, 월·화 / 목·금, 수요일 휴강, 교차 보강), 정규 등록 시 10대 마스터 패스 전부 무료, VIP 우대 대행
4. **수강료 & 접수 폼** — 49,000 / 490,000 / 월 150만 원(VAT 별도)
5. **10대 마스터 패스 소개(맨 마지막)** — 비즈·랭킹·로컬·체크·워킹·인슈·아트·싸인·뮤직·마인드 1~10번

## 신청 접수 구조

- 폼 UI는 페이지 안에 있고, 전송은 **Google Forms `formResponse`** 로 바로 POST 한다.
- 접수 데이터는 대표님 Google 계정(aste3388@gmail.com)의 설문지에 저장된다.
  - 설문지: `장사 마스터키 셀프 마케팅 교육 신청서 (랜딩 접수)`
  - 편집: https://docs.google.com/forms/d/1eYiL6Xn20bu45jlSAFTBt83Hf7f1qJWc9zh3s49dhg0/edit
  - 응답 보기: 같은 화면의 `응답` 탭 (스프레드시트로 내보내려면 `응답 → 스프레드시트에 연결`)
- 필드 매핑 (`app.js` / `index.html`의 `name` 속성)

| 항목 | Google Form entry |
| --- | --- |
| 성함 | `entry.349047482` |
| 연락처 | `entry.969346464` |
| 업종 | `entry.1696382822` |
| 희망 과정 | `entry.1481893773` |
| 개인정보 동의 | `entry.1020951302` |

> 설문지를 새로 만들면 entry ID가 바뀐다. 그때는 `index.html`의 `name` 속성과 `app.js`의 `body.append(...)` 값을 함께 고칠 것.

## 자주 고치는 곳

- 슬로건·요약: `index.html`의 `.hero__h1`, `.hero__slogan`, `.hero__sum`
- 원데이 타임라인: `#oneday`의 `.tl__item` 5개 (`.tl__time` 시간, `.tlbar` 비율도 함께)
- 업종 12대 사례: `#oneday`의 `.cases` 안 `.case` 12개
- 정규 과정: `#regular`의 `.regular`, `.perk`
- 수강료: `#price` 섹션 (`49,000 / 490,000 / 월 150만`)
- 10대 패스: `#passes`의 `.pass` 10개 (번호·이름·`.pass__f` 기능·`.pass__d` 도움)
- 업종 목록: `index.html`의 `#f-industry` option과 위 설문지의 업종 문항을 **같이** 수정

## 배포

```bash
cd <gh-pages 작업트리>
cp -r self-marketing/* <repo>/self-marketing/
git add self-marketing && git commit -m "랜딩 수정" && git push origin HEAD:gh-pages
```

푸시 후 GitHub Pages 빌드에 30~60초 걸린다.
