import test from 'node:test';
import assert from 'node:assert/strict';
import { getPublicConfig, createTradeService, validateQuery } from '../lib/server/trades.mjs';
import { errorResponse } from '../lib/server/errors.mjs';
import { GET as configGet } from '../app/api/config/route.js';
import { GET as tradesGet } from '../app/api/trades/route.js';

const NOW = new Date('2026-11-20T00:00:00Z');
const params = (extra = {}) => new URLSearchParams({ region: '11200', end: '2026-10', months: '1', ...extra });
const xml = '<response><header><resultCode>000</resultCode></header><body><items><item><aptNm>테스트 단지</aptNm><aptSeq>11200-1</aptSeq><dealAmount>100,000</dealAmount><excluUseAr>84</excluUseAr><floor>3</floor><dealYear>2026</dealYear><dealMonth>10</dealMonth><dealDay>3</dealDay></item></items><totalCount>1</totalCount></body></response>';
const validResponse = () => ({ ok: true, text: async () => xml });
const sentinel = 'ONLY_SERVER_TEST_SENTINEL_8392';

test('서로 다른 서버 번들의 오류도 허용된 코드로만 응답하고 원본 메시지는 버린다', async () => {
  const foreignError = Object.assign(new Error(sentinel), { code: 'INVALID_QUERY', status: 500 });
  const response = errorResponse(foreignError);
  assert.equal(response.status, 400);
  assert.equal((await response.text()).includes(sentinel), false);
  const unknown = errorResponse(Object.assign(new Error(sentinel), { code: '__proto__' }));
  assert.equal(unknown.status, 502);
  assert.equal((await unknown.text()).includes(sentinel), false);
});

test('공개 API 계약은 키·외부 URL·중복 매개변수를 거절하고 날짜 경계를 검사한다', () => {
  assert.equal(validateQuery(params(), NOW).months[0], '202610');
  for (const name of ['serviceKey', 'url', 'host', 'MOLIT_API_KEY']) assert.throws(() => validateQuery(params({ [name]: sentinel }), NOW), { code: 'INVALID_QUERY' });
  const duplicates = params(); duplicates.append('region', '11680');
  assert.throws(() => validateQuery(duplicates, NOW), { code: 'INVALID_QUERY' });
  assert.throws(() => validateQuery(params({ end: '2026-12' }), NOW), { code: 'INVALID_PERIOD' });
  assert.throws(() => validateQuery(params({ end: '2006-01', months: '12' }), NOW), { code: 'INVALID_PERIOD' });
});
test('실제 자료 키는 서버의 고정 외부 요청에만 사용하고 응답·캐시에는 포함하지 않는다', async () => {
  const calls = [];
  const service = createTradeService({ settings: () => ({ mode: 'live', key: sentinel }), now: () => NOW, fetcher: async (url, options) => {
    calls.push(new URL(url));
    assert.equal(options.redirect, 'error'); assert.equal(options.cache, 'no-store');
    return validResponse();
  } });
  const [a, b] = await Promise.all([service(params()), service(params())]);
  const c = await service(params());
  assert.equal(calls.length, 1);
  assert.equal(calls[0].origin, 'https://apis.data.go.kr');
  assert.equal(calls[0].searchParams.get('serviceKey'), sentinel);
  assert.equal(a.trades.length, 1);
  for (const result of [a, b, c]) { assert.equal(JSON.stringify(result).includes(sentinel), false); assert.equal(JSON.stringify(result).includes('serviceKey'), false); }
});
test('한 요청이 실패해도 비밀값을 담은 예외는 안전한 오류로 치환된다', async () => {
  const service = createTradeService({ settings: () => ({ mode: 'live', key: sentinel }), now: () => NOW, fetcher: async () => ({ ok: true, text: async () => { throw new Error(`url?serviceKey=${sentinel}`); } }) });
  try { await service(params()); assert.fail('failure expected'); }
  catch (error) { const response = errorResponse(error); assert.equal(response.status, 502); assert.equal((await response.text()).includes(sentinel), false); }
  assert.equal((await errorResponse(new Error(sentinel)).text()).includes(sentinel), false);
});
test('인증키가 없는 운영 설정은 예시 결과로 바꾸지 않고 서비스 불가를 반환한다', async () => {
  const service = createTradeService({ settings: () => ({ mode: 'unavailable' }), now: () => NOW, fetcher: () => assert.fail('외부 호출 금지') });
  await assert.rejects(service(params()), { code: 'NOT_CONFIGURED', status: 503 });
});
test('공개 설정과 Next.js Route Handler에는 비밀값이 나타나지 않는다', async () => {
  const previousKey = process.env.MOLIT_API_KEY;
  try {
    process.env.MOLIT_API_KEY = sentinel;
    const config = getPublicConfig();
    assert.equal(config.mode, 'live');
    assert.deepEqual(Object.keys(config).sort(), ['mode', 'regions']);
    assert.equal(JSON.stringify(config).includes(sentinel), false);
    assert.equal((await configGet().text()).includes(sentinel), false);
    const invalid = await tradesGet(new Request(`http://localhost/api/trades?end=2026-10&months=1&serviceKey=${sentinel}`));
    assert.equal(invalid.status, 400);
    assert.equal((await invalid.text()).includes(sentinel), false);
  } finally { if (previousKey === undefined) delete process.env.MOLIT_API_KEY; else process.env.MOLIT_API_KEY = previousKey; }
});
test('여러 사용자 요청도 같은 프로세스에서는 외부 동시 실행 3건을 넘지 않는다', async () => {
  let active = 0, maximum = 0;
  const service = createTradeService({ settings: () => ({ mode: 'live', key: sentinel }), now: () => NOW, fetcher: async () => {
    active++; maximum = Math.max(maximum, active);
    await new Promise(resolve => setTimeout(resolve, 5)); active--;
    return validResponse();
  } });
  await Promise.all(['11200', '11680', '11650', '11710', '11440', '11170'].map(region => service(params({ region }))));
  assert.ok(maximum <= 3);
});
