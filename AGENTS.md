# 집결 프로젝트 작업 규칙

## 1. 앱 개요와 프로젝트 구조

집결은 전국 아파트 **매매 실거래 내역**을 조회하는 한국어 웹 앱이다. Next.js App Router, React, Node.js 22 이상을 사용하며 소스는 JavaScript와 ESM(`.mjs`)으로 구성한다.

시·도 → 시·군·구 / 도시 → 일반구 → 읍·면·동을 선택해 거래를 검색한다. 기간·단지명·면적·가격 필터, 거래 목록, 평균·최고·최저 금액, 월별 차트, 상세 내역, 관심 단지와 CSV 저장을 제공한다.

데이터 흐름은 **브라우저 → 앱의 `/api/trades` → Next.js 서버 → 국토교통부 API → 서버 검증·정규화 → 화면**이다. 외부 API 호출과 인증키 사용은 서버가 담당한다.

| 경로 | 역할 |
| --- | --- |
| `PRD.md` | 제품 요구사항, 데이터 규칙과 완료 기준 |
| `README.md` | 설치·실행, 환경 설정, 데이터 기준과 검증 안내 |
| `package.json`, `package-lock.json` | 의존성, 실행·검증 명령과 설치 버전 고정 |
| `app/layout.jsx` | 공통 레이아웃과 한국어 메타데이터 |
| `app/page.jsx` | 서버 페이지. 공개 설정과 기준월만 클라이언트에 전달 |
| `app/trades/[region]/[month]/[id]/page.jsx` | 선택한 거래의 전체 XML 필드를 표시하는 서버 상세 페이지 |
| `app/globals.css` | 공통 스타일과 PC·모바일 반응형 화면 |
| `app/error.jsx`, `app/not-found.jsx` | 페이지 오류와 존재하지 않는 경로 안내 |
| `app/api/config/route.js` | 데이터 모드·지역 목록 등 공개 설정 반환 |
| `app/api/trades/route.js` | 서버 조회 서비스 호출과 안전한 JSON 응답 반환 |
| `components/dashboard.jsx` | 지역 선택·검색·목록·통계·관심 단지·상세·CSV UI |
| `components/price-chart.jsx` | 월별 평균 거래가 SVG 차트 |
| `components/modal.jsx` | 키보드 조작을 지원하는 대화상자 |
| `lib/server/trades.mjs` | 실행 시 환경변수 읽기, 조건 검사, 데이터 모드, 캐시·동시 조회 관리 |
| `lib/server/trade-detail.mjs` | 상세 경로 검증과 거래 ID별 단건 조회 |
| `lib/server/molit.mjs` | 공식 API의 계약월별 모든 페이지 수집과 가상 예시 거래 생성 |
| `lib/server/molit-response.mjs` | XML 검증, 거래 객체 정규화와 공식 API 오류 분류 |
| `lib/server/errors.mjs` | 오류 코드·HTTP 상태·안전한 안내 문구의 공통 매핑 |
| `lib/shared/trades.mjs` | 금액 표시, 필터, 통계·월별 계산과 CSV 셀 처리 |
| `lib/shared/molit-fields.mjs` | 공식 Swagger Model에 근거한 한글 라벨·보완 출처와 미확인 필드의 기본 표시 |
| `lib/shared/regions.mjs` | 지역 목록·출처와 지역코드별 이름 조회 |
| `lib/shared/region-catalog.mjs` | 공식 법정동 자료로 생성한 전국 지역 목록과 과거 코드 이름 |
| `scripts/update-regions.mjs` | 공식 법정동 전체자료 TXT로 지역 카탈로그 갱신 |
| `scripts/check-browser-build.mjs` | 공개 빌드에 서버 키 참조·테스트 비밀값·외부 조회 코드가 섞였는지 검사 |
| `scripts/start-app.mjs`, `start-app.cmd` | Windows 개발 서버 실행 도우미 |
| `tests/*.test.mjs` | 금액·XML·오류·지역·서버 동작의 자동 테스트 |
| `tests/browser-smoke.mjs` | Chrome/Edge로 화면·지역 선택·CSV·모바일 검증 |
| `tests/production-smoke.mjs` | 별도 서버에서 운영 설정·키 비노출·보안 응답 검증 |
| `proxy.js`, `next.config.mjs` | 요청별 nonce CSP, 보안 헤더와 Next.js 설정 |
| `public/` | 브라우저에 공개되는 정적 자산 |
| `.env`, `.env.example`, `.gitignore` | 로컬 서버 설정, 비밀값 없는 설정 예시와 비밀 파일 제외 규칙 |

`lunch.cmd`·`lunch.ps1`은 별도로 남아 있는 점심 메뉴 콘솔 앱이다. 실거래가 앱 작업 시 관련 없는 파일은 유지한다.

## 2. 작업 방식과 서버 경계

- 변경 전 `PRD.md`와 관련 구현·테스트를 확인한다. 제품 동작이나 실행 방법이 바뀌면 PRD와 README도 맞춘다.
- Next.js 코드를 수정하기 전에 설치된 버전의 `node_modules/next/dist/docs/`에서 관련 가이드를 읽는다. 하단 자동 생성 안내도 따른다.
- 외부 조회·인증키·XML 처리는 `lib/server/`에 두고 `import 'server-only'` 경계를 유지한다. 클라이언트 컴포넌트에서 서버 모듈을 가져오지 않는다.
- 브라우저는 같은 출처의 `/api/trades`에 조회 조건만 보낸다. 서버는 고정된 공식 API 주소로 요청하고 클라이언트가 임의 외부 URL을 지정하게 하지 않는다.
- 공개 설정에는 모드와 지역 메타데이터 등 필요한 공개 정보만 포함한다. 기존 nonce CSP와 보안 헤더를 유지한다.
- `.next/`·`node_modules/` 등 생성 결과를 직접 고치지 않는다. 지역 카탈로그는 공식 자료와 생성 스크립트로 갱신한다.

## 3. 거래 금액과 거래 데이터

- API의 `dealAmount`는 **만원 단위 숫자**로 파싱해 `price`에 저장한다. 문자열 `"125,500"` → 숫자 `125500`. 저장·비교·정렬·평균 계산에서 단위를 원으로 바꾸거나 표시 문자열을 사용하지 않는다.
- 화면에는 **억/만원 단위**로 표시한다. `125500` → `12억 5,500만원`, `9500` → `9,500만원`, `10000` → `1억`. 표·카드·상세의 금액 표시는 `lib/shared/trades.mjs`의 `money()`를 사용하고 차트 축에도 단위를 명시한다.
- 금액이 없거나 유효하지 않으면 0원으로 만들어 계산하지 않는다. 잘못된 필수 금액·면적·계약일이 있는 행은 제외하고 표시할 값이 없으면 `—`를 사용한다.
- CSV 금액은 화면 문자열 대신 **만원 단위 숫자**로 내보내고 열 제목에 단위를 표시한다. `csvCell()`의 따옴표·수식 보호를 유지한다.
- 해제 여부 또는 해제일이 있는 거래는 목록·통계에서 제외한다. 서로 다른 원본 행을 임의로 합치지 않는다.
- 모든 API 페이지를 받고 원본 건수·지역·계약월을 검증한다. 일부 페이지 실패나 누락을 성공으로 표시하지 않고 실패 결과를 정상 캐시로 저장하지 않는다.
- 거래가 없는 달을 0원 거래로 계산하지 않고 차트 선도 이어 그리지 않는다.

## 4. API 키와 환경변수

- 실제 키는 루트 `.env`의 `MOLIT_API_KEY`에 설정하고 서버에서 실행 시 `process.env.MOLIT_API_KEY`로 읽는다. 배포에서는 같은 이름의 서버 Secret을 사용한다. 기존 `.env.local`이 있으면 Next.js 환경변수 우선순위를 고려한다.
- 키를 코드에 직접 쓰거나 `NEXT_PUBLIC_` 변수, `next.config.mjs`의 `env`, 클라이언트 props·HTML·JSON 응답·CSV·브라우저 저장소에 넣지 않는다.
- 키가 포함된 외부 URL·원본 예외·환경변수를 로그나 사용자 답변에 출력하지 않는다. 검증에는 가짜 키와 통제된 응답을 사용한다.
- 실제 비밀 파일은 Git에서 제외하고 `.env.example`에는 빈 값 또는 명확한 가짜 예시만 둔다. 기존 `.env`와 사용자 키를 덮어쓰지 않는다.
- 개발 환경에서 키가 없거나 운영 환경에서 `DEMO_MODE=true`를 명시한 경우에만 가상 예시를 제공한다. 키가 설정되어 있으면 실제 조회를 우선하고 예시 여부는 화면과 CSV에 표시한다.
- 운영 환경에서 키가 없고 예시 모드도 아니면 `NOT_CONFIGURED`·HTTP 503으로 처리한다. 실제 조회 실패를 가상 거래로 대체하지 않는다.

## 5. 빈 응답·인증·파라미터 오류 구분

오류 분류는 `lib/server/molit-response.mjs`와 `lib/server/errors.mjs`를 기준으로 유지하고 화면에서도 서로 다른 상태로 안내한다.

| 상황 | 코드 / HTTP 상태 | 처리 규칙 |
| --- | --- | --- |
| 정상 조회지만 거래 0건 | `status: 'empty'` / 200 | `trades: []`와 결과 없음 안내. 오류로 취급하지 않는다. |
| 외부 서버의 본문이 비어 있거나 공백뿐임 | `UPSTREAM_EMPTY_RESPONSE` / 502 | 서버 빈 응답 안내. 정상 0건으로 바꾸지 않는다. |
| 공식 API 인증키·활용 승인 오류 | `UPSTREAM_AUTH_FAILED` / 503 | 인증 설정 확인 안내. 거래 없음으로 표시하지 않는다. |
| 공식 API가 조회 파라미터를 거절 | `UPSTREAM_PARAMETER_ERROR` / 400 | 지역코드·기준월 등 조건 확인 안내. 인증 오류와 구분한다. |
| 앱 요청 자체가 잘못됨 | `INVALID_QUERY` 또는 `INVALID_PERIOD` / 400 | 외부 API를 호출하기 전에 검증한다. |
| 호출 한도 초과 | `UPSTREAM_LIMIT_REACHED` / 429 | 한도 안내. 무제한 재시도하지 않는다. |
| 응답 시간 초과 | `UPSTREAM_TIMEOUT` / 504 | 시간 초과 안내. |
| XML·구조 오류 또는 페이지 누락 | `UPSTREAM_INVALID_RESPONSE` 또는 `UPSTREAM_INCOMPLETE` / 502 | 불완전한 자료를 성공으로 반환하지 않는다. |

- 오류 응답은 `{ error: '안전한 안내 문구', code: '허용된 코드' }` 형식을 사용한다. 원본 예외의 메시지·상태값을 그대로 반환하지 않는다.
- 오류 화면과 정상 0건 화면을 동시에 표시하지 않는다. 키를 넣었다는 모드 표시만으로 인증 성공을 선언하지 않는다.

## 6. 전국 지역 선택과 화면 동작

- 전국 시·도·도시·시군구·일반구·읍면동을 유지하고 특정 지역이나 한 동으로 고정하지 않는다. 공식 법정동 카탈로그를 사용하고 개편 시 출처와 함께 갱신한다. 지역 수를 고정 상수로 가정하지 않는다.
- 일반구가 있는 도시는 도시 이름을 별도로 선택하게 하고 실제 API에는 선택한 구 코드를 전달한다. 상위 지역 변경 시 하위 지역·읍면동 선택을 초기화한다.
- 기본값 ‘전체 읍·면·동’은 선택한 조회 지역의 모든 동 거래를 표시한다. 특정 읍·면·동은 받은 자료에서 필터링하며 읍·면의 하위 리도 포함한다. 거래 없는 법정동도 목록에 둔다.
- 지역·기간 변경 시 서버에서 조회한다. 검색어·동·면적·가격·정렬 변경은 받은 자료에 적용한다. 목록·통계·차트·CSV가 같은 필터 조건을 사용하게 한다.
- 거래 선택 시 거래 ID별 상세 페이지로 이동한다. 선택한 거래의 XML item 필드를 빈 값·반복·중첩·속성·새 필드까지 빠짐없이 표시하고 인증정보만 마스킹한다. 원본 값은 보존하고 금액 단위를 명시한다. 목록 API에 모든 거래의 원본 필드를 붙이지 않는다. 새로고침·직접 접근과 같은 단지의 서로 다른 거래 식별을 검증한다.
- 전국 전체를 한 번에 외부 조회하지 않는다. 캐시와 동시 조회 제한을 유지하고 무료 운영 한도에 도달하면 신규 조회를 제한하는 방향을 따른다. 여러 서버를 위한 공용 한도 관리와 공개 배포는 현재 구현과 구분해 보고한다.
- 예시 거래는 여러 동에 분산하고 실제 단지·가격이라고 표현하지 않는다.
- 한국어 안내, 키보드 조작, 입력·버튼의 접근 가능한 이름을 유지한다. 390px 모바일 화면에서 주요 내용과 거래 금액이 잘리지 않게 확인한다.

## 7. 변경 후 검증

Windows PowerShell에서 프로젝트 루트를 기준으로 실행한다. 관련 기능을 수정하면 해당 테스트를 실행하고, 앱 코드 변경 후에는 아래 검증을 수행한다. 문서만 바꾼 경우에는 경로·명령·설명과 실제 코드의 일치를 확인한다.

### 기본 데이터·서버·빌드 검증

```powershell
npm.cmd test
npm.cmd run build
node scripts/check-browser-build.mjs
npm.cmd run test:production
```

- `npm.cmd test`: 금액 단위·표시, XML, 해제 거래, 오류 구분, 전국 지역·필터와 서버 키 비노출·조회 동작을 검사한다.
- `npm.cmd run build`: Next.js 운영 빌드를 확인한다. 성공한 최신 빌드로 이후 검사를 실행한다.
- `node scripts/check-browser-build.mjs`: 공개 파일의 서버 키 참조·테스트 비밀값·외부 조회 코드 혼입을 검사한다. 이 검사만으로 실제 키 누출 가능성이 전혀 없다고 단정하지 않는다.
- `npm.cmd run test:production`: 가짜 키로 운영 키 누락 시 503, 실행 시 키 읽기, 비밀 파일 접근 차단과 안전한 오류·보안 헤더를 확인한다. 실제 국토교통부 API는 호출하지 않는다.

### 화면·지역 선택·반응형 검증

Chrome 또는 Edge가 필요하다. 위 빌드 후 별도 테스트 터미널에서 예시 서버를 실행한다. 환경변수는 해당 터미널의 테스트 프로세스에만 설정하고 비밀 파일은 수정하지 않는다. 3002가 사용 중이면 빈 포트로 바꾼다.

```powershell
$env:DEMO_MODE = 'true'
$env:MOLIT_API_KEY = ''
npm.cmd start -- --port 3002
```

다른 터미널에서 같은 주소로 검증한다.

```powershell
$env:BASE_URL = 'http://127.0.0.1:3002'
npm.cmd run test:browser
```

전국 지역 선택, 여러 동 거래·특정 동 필터와 전체 복귀, 상위 지역 변경 시 초기화, 검색·관심·상세·CSV, 정상 0건과 오류 구분, 모바일 가로 넘침을 확인한다. 결과와 스크린샷은 `.browser-test/`에 저장된다.

검증 결과를 보고할 때 실행한 명령과 성공·실패, 실행하지 못한 항목을 구분한다. 가짜 응답 테스트 통과, 실제 인증키를 사용한 API 연동 성공, 외부 공개 배포 완료를 서로 구분한다.

## 8. Next.js 자동 생성 안내

아래 블록은 Next.js가 관리하는 기존 안내 원문이다. 프로젝트의 한국어 규칙과 함께 유지한다.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
