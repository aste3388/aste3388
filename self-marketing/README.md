# 장사 마스터키 · 셀프 마케팅 아카데미 랜딩페이지

소기업·소상공인 대상 셀프 마케팅 교육(원데이 입문 90분 / 정규 2일 6시간 / VIP 전담 대행)의 세일즈 랜딩페이지.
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
- 수강료: `index.html`의 `#price` 섹션 (`49,000 / 490,000 / 월 150만`)
- 커리큘럼: `index.html`의 `.curri` (`.curri__grp` 블록 3개 + `.curri__row` 9개 행)
- 업종 목록: `index.html`의 `#f-industry` option과 위 설문지의 업종 문항을 **같이** 수정

## 배포

```bash
cd <gh-pages 작업트리>
cp -r self-marketing/* <repo>/self-marketing/
git add self-marketing && git commit -m "랜딩 수정" && git push origin HEAD:gh-pages
```

푸시 후 GitHub Pages 빌드에 30~60초 걸린다.
