// 운영 빌드 검증용 프로세스에서만 --import로 읽습니다. 실제 API는 호출하지 않습니다.
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, options) => {
  const url = new URL(String(input));
  if (url.origin !== 'https://apis.data.go.kr') return originalFetch(input, options);
  const month = url.searchParams.get('DEAL_YMD');
  const fields = { aptNm: '운영검증 단지', aptSeq: 'fixture-complex', sggCd: url.searchParams.get('LAWD_CD'), umdNm: '성수동1가', jibun: '20-1', dealAmount: '125,500', excluUseAr: '84.980', floor: '12', buildYear: '2015', dealYear: month.slice(0, 4), dealMonth: String(Number(month.slice(4))), dealDay: '5', dealingGbn: '중개거래', aptDong: '', rgstDate: '26.03.20', buyerGbn: '개인', slerGbn: '법인', cdealType: '', cdealDay: '', addedFutureField: '새 필드도 표시', serviceKey: process.env.MOLIT_API_KEY };
  const item = Object.entries(fields).map(([key, value]) => `<${key}>${value}</${key}>`).join('') + '<unsafeText><![CDATA[<script>alert("xml")</script>]]></unsafeText>';
  return new Response(`<response><header><resultCode>000</resultCode></header><body><items><item>${item}</item></items><totalCount>1</totalCount><pageNo>1</pageNo><numOfRows>1000</numOfRows></body></response>`);
};
