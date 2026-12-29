# 아파트 매매 실거래가 API 안내

이 문서는 집결 앱이 사용하는 국토교통부 API와 앱 내부 조회 API를 설명한다. 공식 API의 계약과 이 프로젝트가 추가한 처리 규칙을 구분하며, 예시는 실제 신고 자료가 아닌 설명용 가상 데이터다.

## 1. 어떤 자료인가

국토교통부의 **아파트 매매 실거래가 상세 자료**는 신고된 아파트 매매 거래를 지역과 계약월로 조회하는 공공데이터다. 전월세·분양권 거래는 이 문서의 대상이 아니다. [공식 서비스 안내](https://www.data.go.kr/data/15126468/openapi.do)

자료에는 단지명, 거래금액, 전용면적, 계약일, 층, 준공연도, 거래유형, 해제 정보 등이 포함될 수 있다. 신고 지연·해제·정정에 따라 결과가 달라질 수 있으므로 현재 매물의 호가나 확정된 가격지수로 해석하지 않는다.

## 2. 앱에서 사용하는 흐름

브라우저 → `/api/trades` → Next.js 서버 → 국토교통부 API → XML 검증·정규화 → 거래 JSON → 화면

- 브라우저는 앱 서버에 지역·기준월·기간만 전달한다.
- 서버가 환경변수의 인증키로 외부 API를 호출하고 월별 모든 페이지를 수집한다.
- 서버는 응답을 검증하고 해제 거래를 제외한 결과를 반환한다.
- 검색어·읍면동·면적·가격 등은 받은 거래에서 필터링하며 목록·통계·차트·CSV에 반영한다.

## 3. 공식 API 요청

| 항목 | 값 |
| --- | --- |
| 제공기관 | 국토교통부 |
| 공공데이터포털 식별자 | `15126468` |
| 방식 | HTTP GET |
| 앱이 요청·처리하는 형식 | XML |
| 호출 주소 | `https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev` |

다음은 공식 안내의 요청 항목과 이 앱의 사용 방법이다. [요청변수 출처](https://www.data.go.kr/data/15126468/openapi.do)

| 이름 | 의미 | 앱의 전달 예시 |
| --- | --- | --- |
| `serviceKey` | 공공데이터포털 인증키 | 서버의 `MOLIT_API_KEY`에서 읽음 |
| `LAWD_CD` | 법정동 코드 앞 5자리인 시·군·구 조회 코드 | `11200` — 서울특별시 성동구 |
| `DEAL_YMD` | 계약년월 6자리 | `202603` — 2026년 3월 |
| `pageNo` | 페이지 번호 | `1`부터 순서대로 요청 |
| `numOfRows` | 한 페이지 결과 수 | 앱은 처음에 `1000`을 요청 |

지역 하나·계약월 하나가 기본 조회 단위다. 여러 달을 조회하면 서버가 계약월별로 요청한다. 실제 키를 붙인 전체 요청 URL을 브라우저·문서·로그에 남기지 않는다.

### 법정동 코드와 행정동 코드

- **법정동**은 토지·지번·부동산 소재지를 구분하는 기준이다.
- **행정동**은 주민센터 관할 등 행정서비스 운영 기준이다. 법정동과 행정동의 경계·이름은 일치하지 않을 수 있고 관계도 일대일이 아니다. [행정구역 분류 해설](https://sgis.mods.go.kr/html/attachFiles/한국행정구역분류%20해설서(2021.12.28.).pdf)
- 이 API의 `LAWD_CD`에는 **법정동 코드 10자리 중 앞 5자리**를 사용한다. 행정동 코드를 대신 넣지 않는다. [공식 조회 기준](https://www.data.go.kr/data/15126468/openapi.do)
- 앱은 도시와 일반구를 구분해 선택하게 한다. 일반구가 있는 도시는 선택한 구의 조회 코드를 사용한다. 읍·면·동별 표시는 해당 조회 지역의 자료를 받은 뒤 필터링한다.
- 현재 지역 목록은 `lib/shared/region-catalog.mjs`에 저장한다. 공식 자료로 갱신하며 과거 코드 이름도 별도로 유지한다. 행정동별 통계를 추가할 때는 대응 자료·적용 시점과 필요한 주소·위치 정보를 확인해야 한다.

### `numOfRows`를 크게 잡을 때

크게 설정하면 페이지 요청 수는 줄어들 수 있지만 응답 용량, 전송 시간, XML 파싱 비용과 메모리 사용량이 늘어난다. 실패한 큰 페이지를 다시 받는 비용도 커진다.

요청한 크기를 서버가 그대로 허용한다고 가정하지 않는다. 첫 응답의 `numOfRows`가 있으면 실제 페이지 크기로 사용하고 `pageNo`·`totalCount`·원본 행 수를 함께 검증한다. 해제·비정상 거래를 제외한 화면 표시 건수를 원본 수신 건수 대신 사용하지 않는다.

**현재 앱의 1,000건은 프로젝트 설정이며 공식 API의 최대 허용값으로 확인한 수치가 아니다.** 변경 시 요청값뿐 아니라 상한 검사·응답 크기·시간 제한·테스트도 함께 검토한다. 호출 한도는 별개이며 본인 계정의 최신 승인 조건을 확인한다.

## 4. 인증키 설정

공식 서비스의 활용 승인과 키 발급 후 프로젝트 루트 `.env`에 설정한다. 파일이 없다면 `.env.example`을 참고하고 기존 파일이나 키를 덮어쓰지 않는다.

```dotenv
MOLIT_API_KEY=
DEMO_MODE=false
```

`MOLIT_API_KEY=` 뒤에 본인 키를 입력하고 서버를 다시 시작한다. 일반 인증키의 Decoding 값을 권장하며 현재 서버는 Encoding 값도 처리한다. Encoding 값을 한 번 해석한 뒤 `URLSearchParams`로 요청을 구성해 중복 인코딩을 피한다. 기존 `.env.local`과 서버 환경변수의 Next.js 우선순위도 확인한다.

- 키는 `lib/server/trades.mjs`에서 실행 시 `process.env.MOLIT_API_KEY`로 읽는다. 배포 시에는 동일 이름의 서버 Secret을 사용한다.
- 키를 코드, `NEXT_PUBLIC_` 변수, Next.js 설정의 `env`, 클라이언트 props·저장소·응답·CSV에 넣지 않는다.
- `.env` 등 실제 비밀 파일은 Git에서 제외한다. `.env.example`에는 실제 키를 넣지 않는다.
- 키가 설정되어 있으면 실제 조회를 시도한다. 개발 환경에서 키가 없거나 운영 환경에서 키 없이 `DEMO_MODE=true`를 설정한 경우 가상 예시를 제공한다.
- 운영 환경에서 키가 없고 예시 모드도 아니면 `NOT_CONFIGURED`·HTTP 503이다. 인증 실패를 예시 자료로 대체하지 않는다. ‘실제 자료 조회 모드’ 표시는 인증 성공을 보장하지 않는다.

## 5. 외부 응답을 앱 거래로 바꾸는 규칙

XML의 `header` 처리 결과를 확인하고 `body`의 페이지 메타데이터와 `items/item`을 읽는다. 다음은 **현재 앱이 사용하는 필드**이며 공식 응답 전체 명세를 대체하지 않는다.

| 외부 XML 필드 | 앱 필드 | 처리 |
| --- | --- | --- |
| `aptNm` | `name` | 단지명. 누락된 행 제외 |
| `aptSeq` | `aptId`의 일부 | 단지 식별에 사용. 없으면 지역·동·지번·단지명으로 구성 |
| `umdNm` | `dong` | 읍·면·동 이름 |
| `jibun` | `jibun` | 지번 문자열 |
| `dealAmount` | `price` | 쉼표를 제거해 **만원 단위 숫자**로 변환 |
| `excluUseAr` | `area` | 전용면적, ㎡ 단위 숫자 |
| `dealYear`, `dealMonth`, `dealDay` | `date` | 실제로 존재하는 날짜인지 검증 후 `YYYY-MM-DD` |
| `floor` | `floor` | 정수. 미공개·비정상이면 `null` |
| `buildYear` | `buildYear` | 준공연도. 미공개·비정상이면 `null` |
| `dealingGbn` | `tradeType` | 거래유형. 없으면 `미공개` |
| `cdealType`, `cdealDay` | `cancelled`, `cancelDate` | 해제 여부·해제일 판단 |
| `sggCd` | 조회 지역 검증 | 값이 있으면 요청한 지역코드와 대조 |

금액 `"125,500"`은 숫자 `125500`으로 저장한다. 화면의 `money()`는 이를 **`12억 5,500만원`**으로 표시한다. 내부 정렬·평균과 CSV의 `거래금액(만원)`은 숫자 단위를 유지하며 원으로 바꾸지 않는다.

필수 금액·면적·계약일이 비정상인 행은 제외한다. 해제 표시 또는 해제일이 있는 거래는 서버의 최종 결과에서 제외한다. 따라서 원본 `totalCount`와 앱의 표시 건수는 다를 수 있다. 서로 다른 원본 행을 임의로 합치지 않는다.

### 상세 화면의 한글 라벨과 Swagger 근거

한글 라벨은 아래 공식 Swagger Model의 거래 필드 `description`을 그대로 사용한다. 우선 근거는 사용자가 지정한 **기본 API(15126469)**다. 현재 앱이 호출하는 **상세 API(15126468)**는 유지하며, 기본 Model에 없는 필드만 상세 Model로 보완한다. 확인 시각은 2026-12-29T05:24:22.543Z(UTC)이다.

- [기본 Model: getRTMSDataSvcAptTrade](https://www.data.go.kr/data/15126469/openapi.do#/API%20%EB%AA%A9%EB%A1%9D/getRTMSDataSvcAptTrade) — 페이지가 Swagger UI에 주입하는 `swaggerJson`의 `paths["/getRTMSDataSvcAptTrade"].get.responses["200"].schema.properties.body.properties.items.properties.item.properties`에서 확인했다.
- [상세 Model: getRTMSDataSvcAptTradeDev](https://www.data.go.kr/data/15126468/openapi.do#/API%20%EB%AA%A9%EB%A1%9D/getRTMSDataSvcAptTradeDev) — 같은 경로에서 메서드명만 `getRTMSDataSvcAptTradeDev`로 바꿔 확인했다.

아래 표의 `item.<키>.description`은 해당 Model 경로의 필드 설명을 뜻한다. '계약년도', '건축년도' 등의 표현도 공식 설명을 유지한다. 이 매핑은 필드의 이름표이며 원본 키·값·자료형이나 조회 API를 변경하지 않는다.

| 원본 XML 키 | 한글 라벨 = Model description | 근거 |
| --- | --- | --- |
| `sggCd` | 지역코드 | 기본 Model · `item.sggCd.description` |
| `umdNm` | 법정동 | 기본 Model · `item.umdNm.description` |
| `aptNm` | 단지명 | 기본 Model · `item.aptNm.description` |
| `jibun` | 지번 | 기본 Model · `item.jibun.description` |
| `excluUseAr` | 전용면적 | 기본 Model · `item.excluUseAr.description` |
| `dealYear` | 계약년도 | 기본 Model · `item.dealYear.description` |
| `dealMonth` | 계약월 | 기본 Model · `item.dealMonth.description` |
| `dealDay` | 계약일 | 기본 Model · `item.dealDay.description` |
| `dealAmount` | 거래금액(만원) | 기본 Model · `item.dealAmount.description` |
| `floor` | 층 | 기본 Model · `item.floor.description` |
| `buildYear` | 건축년도 | 기본 Model · `item.buildYear.description` |
| `cdealType` | 해제여부 | 기본 Model · `item.cdealType.description` |
| `cdealDay` | 해제사유발생일 | 기본 Model · `item.cdealDay.description` |
| `dealingGbn` | 거래유형(중개 및 직거래 여부) | 기본 Model · `item.dealingGbn.description` |
| `estateAgentSggNm` | 중개사소재지(시군구 단위) | 기본 Model · `item.estateAgentSggNm.description` |
| `rgstDate` | 등기일자 | 기본 Model · `item.rgstDate.description` |
| `aptDong` | 아파트 동명 | 기본 Model · `item.aptDong.description` |
| `slerGbn` | 거래주체정보_매도자(개인/법인/공공기관/기타) | 기본 Model · `item.slerGbn.description` |
| `buyerGbn` | 거래주체정보_매수자(개인/법인/공공기관/기타) | 기본 Model · `item.buyerGbn.description` |
| `landLeaseholdGbn` | 토지임대부 아파트 여부 | 기본 Model · `item.landLeaseholdGbn.description` |
| `umdCd` | 법정동읍면동코드 | 상세 Model 보완 · `item.umdCd.description` |
| `landCd` | 법정동지번코드 | 상세 Model 보완 · `item.landCd.description` |
| `bonbun` | 법정동본번코드 | 상세 Model 보완 · `item.bonbun.description` |
| `bubun` | 법정동부번코드 | 상세 Model 보완 · `item.bubun.description` |
| `roadNm` | 도로명 | 상세 Model 보완 · `item.roadNm.description` |
| `roadNmSggCd` | 도로명시군구코드 | 상세 Model 보완 · `item.roadNmSggCd.description` |
| `roadNmCd` | 도로명코드 | 상세 Model 보완 · `item.roadNmCd.description` |
| `roadNmSeq` | 도로명일련번호코드 | 상세 Model 보완 · `item.roadNmSeq.description` |
| `roadNmbCd` | 도로명지상지하코드 | 상세 Model 보완 · `item.roadNmbCd.description` |
| `roadNmBonbun` | 도로명건물본번호코드 | 상세 Model 보완 · `item.roadNmBonbun.description` |
| `roadNmBubun` | 도로명건물부번호코드 | 상세 Model 보완 · `item.roadNmBubun.description` |
| `aptSeq` | 단지 일련번호 | 상세 Model 보완 · `item.aptSeq.description` |

공통 키라도 두 Model의 표현이 다르면 지정한 기본 Model을 우선한다. `sggCd`의 라벨은 기본 Model의 “지역코드”를 사용한다. 상세 Model의 설명은 “법정동시군구코드”다. `aptNm`의 라벨은 기본 Model의 “단지명”을 사용한다. 상세 Model의 설명은 “아파트명”이다. 이 차이는 의미를 추측해 병합하지 않고 출처별 표현으로 기록한다.

상세 화면에는 **한글 라벨과 원본 키를 함께 표시**한다. 예: `거래금액(만원) / dealAmount`, `법정동 / umdNm`, `아파트 동명 / aptDong`. `umdNm`의 법정동과 `aptDong`의 건물 동명은 서로 구분한다. `sggCd`는 Model 표현인 '지역코드'를 사용하며, 앞 절의 요청·검증 규칙에서 시·군·구 범위를 설명한다.

위 Model에 없는 새 필드·중첩 경로·속성은 임의 번역하지 않고 **추가 항목 + 원본 키**로 표시한다. 단순 네임스페이스 접두사가 있는 필드는 접두사를 제외한 키로 라벨을 찾되 화면의 원본 키는 그대로 보존한다. 라벨을 찾지 못해도 필드와 빈 값은 생략하지 않는다. 현재 예시 데이터의 15개 필드 중 14개는 기본 Model, `aptSeq`는 상세 Model이 근거다. 예시의 15개가 공식 Model 전체 필드 수를 의미하지는 않는다.

구현은 [lib/shared/molit-fields.mjs](lib/shared/molit-fields.mjs)에 있고, 거래 정규화용 `name`·`price` 등의 앱 키를 XML 키로 오인해 이 라벨 표에 추가하지 않는다.

## 6. 브라우저가 호출하는 앱 API

### 거래 조회

```http
GET /api/trades?region=11200&end=2026-03&months=1
```

이 주소는 국토교통부 주소가 아닌 **실행 중인 집결 앱 서버의 경로**다. 인증키를 요청에 넣지 않는다.

| 항목 | 형식·기본값 | 설명 |
| --- | --- | --- |
| `region` | 5자리 문자열, 생략 시 `11200` | 시·군·구 조회 코드 |
| `end` | 필수, `YYYY-MM` | 조회 마지막 계약월 |
| `months` | `1`, `3`, `6`, `12`, 생략 시 `6` | 마지막 월을 포함한 조회 개월 수 |

조회 범위 전체가 2006년 1월부터 현재월 사이여야 한다. 허용되지 않은 매개변수와 중복 매개변수는 거절한다. 동 이름·인증키·외부 URL은 이 API의 요청 항목이 아니다.

성공 응답의 구조를 보여주는 가상 예시다. 실제 응답의 값과 건수를 보장하지 않는다.

```json
{
  "mode": "demo",
  "status": "success",
  "months": ["202603"],
  "trades": [
    {
      "id": "11200-202603-0",
      "aptId": "11200-demo-0",
      "name": "예시 아파트",
      "dong": "성수동1가",
      "jibun": "20-1",
      "regionCode": "11200",
      "region": "서울특별시 성동구",
      "area": 84.98,
      "floor": 12,
      "price": 125500,
      "date": "2026-03-05",
      "buildYear": 2015,
      "tradeType": "중개거래",
      "cancelled": false,
      "cancelDate": ""
    }
  ],
  "fetchedAt": "2026-04-01T00:00:00.000Z"
}
```

`mode`는 실제 조회 성공 결과에서 `live`, 예시 자료에서 `demo`다. 표시할 거래가 없으면 HTTP 200, `status: "empty"`, `trades: []`로 반환한다. 원본이 0건이거나 해제·비정상 거래 제외 후 0건일 수 있다.

`fetchedAt`은 서버가 자료를 확보한 시각을 설명하는 값이며 공식 자료의 최종 수정 시각이 아니다. 여러 달의 캐시를 조합한 실제 결과에서는 가장 이른 수집 시각을 사용한다.

### 공개 설정

`GET /api/config`는 `{ mode, regions }`를 반환한다. `mode`는 `live`·`demo`·`unavailable` 중 하나이며 지역 목록에는 시·도·도시·일반구·읍면동 메타데이터가 들어간다. 키는 포함하지 않는다. 초기 화면은 서버 페이지에서도 같은 공개 설정을 전달받는다.

### 선택 거래의 XML 상세 페이지

목록의 거래 행·단지명·상세 링크는 `/trades/[region]/[month]/[id]`로 이동한다. `region`은 5자리 코드, `month`는 `YYYY-MM`, `id`는 목록에서 받은 거래 ID다. ID는 임의로 조립하지 않는다. 같은 단지의 다른 거래도 각자 구분한다.

상세 서버 페이지는 선택한 월의 캐시를 재사용하고 해당 거래의 `xmlFields: [{ key, value }]`를 표시한다. `/api/trades` 목록 JSON에는 이 원본 필드 배열을 넣지 않는다. 모든 XML item 필드의 이름·값·순서를 보존하며 빈 값과 반복 필드도 생략하지 않는다. 중첩 경로는 `/`, 속성은 `@`로 표시한다. 단지명·가격 등의 요약은 정규화 값을 사용하고 원본 `dealAmount`는 만원 단위 문자열을 유지한다.

새 필드는 표시 목록을 수정하지 않아도 나타난다. 필드 값은 HTML로 실행하지 않고 텍스트로 표시한다. 인증정보는 키 이름을 남기고 값을 마스킹한다. 직접 접근과 새로고침을 지원하되 조회 시점에 해당 거래가 없으면 404 화면으로 안내한다. 예시 모드의 필드는 화면 체험용으로 만든 값이며 실제 수신 XML이라고 표현하지 않는다.

## 7. 빈 결과와 오류 구분

다음 HTTP 상태와 코드는 **앱 서버가 반환하는 규칙**이다. 외부 서버의 원래 HTTP 상태를 그대로 전달하는 것이 아니다.

| 상황 | 앱 상태 / 코드 |
| --- | --- |
| 정상 완료, 표시할 거래 없음 | 200 / `status: empty`, `trades: []` |
| 외부 본문이 비어 있거나 공백뿐임 | 502 / `UPSTREAM_EMPTY_RESPONSE` |
| 외부 인증키·활용 승인 오류 | 503 / `UPSTREAM_AUTH_FAILED` |
| 외부 API가 파라미터를 거절 | 400 / `UPSTREAM_PARAMETER_ERROR` |
| 앱 요청 형식·기간 오류 | 400 / `INVALID_QUERY`, `INVALID_PERIOD` |
| 상세에서 선택한 거래를 찾을 수 없음 | `TRADE_NOT_FOUND` / 404 화면 |
| 운영 인증키 누락 | 503 / `NOT_CONFIGURED` |
| 외부 호출 한도 초과 | 429 / `UPSTREAM_LIMIT_REACHED` |
| 앱의 조회 대기열 한도 초과 | 429 / `BUSY` |
| 외부 요청 시간 초과 | 504 / `UPSTREAM_TIMEOUT` |
| 외부 연결 실패 | 502 / `UPSTREAM_NETWORK` |
| 잘못된 XML·구조·과도한 응답 크기 | 502 / `UPSTREAM_INVALID_RESPONSE` |
| 페이지 누락·총건수·지역·계약월 불일치 | 502 / `UPSTREAM_INCOMPLETE` |
| 그 밖의 외부 조회 실패 | 502 / `UPSTREAM_FAILED` |

오류 응답 형식은 다음과 같다. 안내 문구는 예시이며 실제 문구는 `lib/server/errors.mjs`가 관리한다.

```json
{
  "error": "조회 조건을 확인해 주세요.",
  "code": "UPSTREAM_PARAMETER_ERROR"
}
```

현재 XML 파서는 성공 코드 0 계열과 데이터 없음 코드 03을 구분하며, 공식 오류 코드 10·11은 파라미터 오류, 20·21·30·31·32는 인증·접근 설정 오류, 22는 호출 한도 오류로 분류한다. 오류 메시지 식별자도 함께 검사한다. 외부 HTTP 오류도 같은 앱 코드 체계로 매핑한다.

물리적으로 빈 응답을 정상 0건으로 바꾸거나 인증 오류를 결과 없음으로 표시하지 않는다. 원본 예외·인증키·전체 외부 요청 URL은 오류 응답에 포함하지 않는다.

## 8. 현재 프로젝트의 수집 제한과 검증

아래는 공식 서비스의 보장이나 상한이 아닌 **현재 구현의 설정**이다.

| 항목 | 현재 설정 |
| --- | --- |
| 최초 요청 페이지 크기 / 앱이 허용하는 페이지 크기 상한 | 1,000건 |
| 외부 요청·본문 수신 제한시간 | 페이지당 20초 |
| 응답 크기 | 페이지당 최대 5MiB |
| 수집 페이지 | 계약월당 최대 100페이지 |
| 성공 자료 캐시 | 지역·계약월별 10분, 한 프로세스 내 메모리 |
| 동시 외부 페이지 수집 작업 | 한 프로세스에서 최대 3개 |
| 동시 작업이 찼을 때 대기열 | 최대 30개 작업 |

첫 응답과 이후 응답의 페이지 크기·총건수를 대조하고 원본 수신 건수를 누적한다. 한도 초과나 일부 월·페이지의 실패는 전체 조회 오류로 처리하며, 받은 자료 일부만 잘라 성공으로 반환하지 않는다. 실패 결과는 정상 캐시로 남기지 않는다.

영속적인 일일 호출 예산과 여러 서버의 공용 제한은 별도 구현이 필요하다. 한 프로세스의 동시성 제한만으로 계정 전체의 호출 한도를 보장하지 않는다.

## 9. 관련 코드와 확인 방법

| 파일 | 역할 |
| --- | --- |
| [app/api/trades/route.js](app/api/trades/route.js) | 앱의 GET 조회 API |
| [app/api/config/route.js](app/api/config/route.js) | 공개 모드·지역 설정 |
| [lib/server/trades.mjs](lib/server/trades.mjs) | 키·모드·조건·캐시·동시성·최종 결과 |
| [lib/server/molit.mjs](lib/server/molit.mjs) | 공식 API 요청과 모든 페이지 수집 |
| [lib/server/molit-response.mjs](lib/server/molit-response.mjs) | XML 검증과 정규화 |
| [lib/server/errors.mjs](lib/server/errors.mjs) | 안전한 오류 매핑 |
| [lib/shared/trades.mjs](lib/shared/trades.mjs) | 금액 표시·필터·통계·CSV |
| [tests/molit-response.test.mjs](tests/molit-response.test.mjs) | XML·페이지·외부 오류 회귀 검증 |
| [tests/nationwide-rules.test.mjs](tests/nationwide-rules.test.mjs) | 지역·동 필터·금액·환경변수 검증 |
| [tests/server.test.mjs](tests/server.test.mjs) | 서버 계약·키 비노출·캐시·동시성 검증 |

프로젝트 루트의 Windows PowerShell에서 실행한다.

```powershell
npm.cmd test
npm.cmd run build
node scripts/check-browser-build.mjs
npm.cmd run test:production
```

자동 테스트는 가짜 키와 통제된 응답을 사용한다. 테스트 통과와 실제 인증키로 공식 자료를 조회한 성공은 구분한다. 실제 연동 확인 시에는 서버에 키를 설정하고 결과 모드·조회 지역·계약월·금액 단위·오류 안내를 확인하되 키와 외부 요청 URL은 출력하지 않는다. 화면 검증 방법은 [AGENTS.md](AGENTS.md)의 ‘변경 후 검증’을 참고한다.

## 10. 공식 참고자료

- [공공데이터포털: 국토교통부_아파트 매매 실거래가 상세 자료](https://www.data.go.kr/data/15126468/openapi.do) — 활용 신청, 최신 요청 명세와 이용 조건
- [행정안전부 행정표준코드관리시스템](https://www.code.go.kr/stdcode/regCodeL.do) — 법정동 코드 조회·전체자료

제공 조건·호출 한도·항목은 바뀔 수 있다. 이 문서의 프로젝트 설정과 공식 서비스의 최신 조건을 혼동하지 말고 변경 시 실제 코드와 문서를 함께 갱신한다.
