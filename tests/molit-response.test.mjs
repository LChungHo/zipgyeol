import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTrades, fetchMonth } from '../lib/server/molit.mjs';
import { MAX_RESPONSE_BYTES } from '../lib/server/molit-response.mjs';
import { createTradeService } from '../lib/server/trades.mjs';
import { errorResponse } from '../lib/server/errors.mjs';

const fields = { aptNm: '응답검증 단지', aptSeq: '11200-123', umdNm: '성수동', jibun: '1-2', dealAmount: '125,500', excluUseAr: '84.980', floor: '12', buildYear: '2015', dealYear: '2026', dealMonth: '3', dealDay: '5', dealingGbn: '중개거래', cdealType: '', cdealDay: '' };
const row = (changes = {}) => '<item>' + Object.entries({ ...fields, ...changes }).map(([name, value]) => `<${name}>${value}</${name}>`).join('') + '</item>';
const envelope = (items = row(), total = 1, metadata = '', code = '000') => `<response><header><resultCode>${code}</resultCode><resultMsg>OK</resultMsg></header><body><items>${items}</items><totalCount>${total}</totalCount>${metadata}</body></response>`;
const response = text => new Response(text, { headers: { 'Content-Type': 'application/xml' } });
const args = { regionCode: '11200', month: '202603', key: 'ONLY_SERVER_TEST_KEY_3928' };

test('XML 구조·네임스페이스·CDATA·숫자 문자 참조를 읽고 공개 거래 필드만 만든다', () => {
  const xml = envelope(row({ aptNm: '<![CDATA[한빛 &amp; 숲]]>', umdNm: '&#xC131;&#49688;동', floor: '미공개', buildYear: 'unknown', serviceKey: args.key }));
  const parsed = parseTrades(xml, '11200');
  assert.equal(parsed.trades[0].name, '한빛 &amp; 숲');
  assert.equal(parsed.trades[0].dong, '성수동');
  assert.equal(parsed.trades[0].price, 125500);
  assert.equal(parsed.trades[0].area, 84.98);
  assert.equal(parsed.trades[0].date, '2026-03-05');
  assert.equal(parsed.trades[0].floor, null);
  assert.equal(parsed.trades[0].buildYear, null);
  assert.equal(JSON.stringify(parsed).includes(args.key), false);
  const namespaced = envelope().replace('<response>', '<m:response xmlns:m="urn:molit">').replace('</response>', '</m:response>').replaceAll('<item>', '<m:item>').replaceAll('</item>', '</m:item>');
  assert.equal(parseTrades(namespaced, '11200').trades.length, 1);
});

test('빈 응답과 단일·복수 item을 처리하며 동일해 보이는 별도 거래를 임의로 합치지 않는다', () => {
  assert.equal(parseTrades(envelope('', 0), '11200').trades.length, 0);
  assert.equal(parseTrades(envelope().replace('<items>', '<items source="test">'), '11200').rawCount, 1);
  assert.equal(parseTrades(envelope(row().repeat(2), 2), '11200').trades.length, 2);
});

test('필수 필드의 잘못된 값은 원본 수신 건수와 구분해 제외한다', () => {
  const invalid = [
    { dealAmount: '' }, { dealAmount: '0' }, { dealAmount: '-100' }, { dealAmount: '1,,000' }, { dealAmount: '1e5' }, { dealAmount: 'Infinity' }, { dealAmount: '9007199254740992' },
    { excluUseAr: '' }, { excluUseAr: '0' }, { excluUseAr: '-1' }, { excluUseAr: '1e3' }, { excluUseAr: '0x40' },
    { dealMonth: '2', dealDay: '30' }, { dealDay: '1.5' }, { dealYear: '20e2' }, { aptNm: '  ' },
  ];
  for (const values of invalid) {
    const parsed = parseTrades(envelope(row(values)), '11200');
    assert.equal(parsed.rawCount, 1);
    assert.equal(parsed.trades.length, 0, JSON.stringify(values));
  }
  const basement = parseTrades(envelope(row({ floor: '-2', buildYear: '' })), '11200').trades[0];
  assert.equal(basement.floor, -2);
  assert.equal(basement.buildYear, null);
});

test('잘못된 XML·응답 구조·총건수·DTD는 안전한 응답 오류로 처리한다', () => {
  const invalid = ['<html>gateway error</html>', envelope() + '<other/>', envelope().replace('</items>', ''), envelope().replace('<body>', '<other>').replace('</body>', '</other>'), envelope().replace('<totalCount>1</totalCount>', ''), envelope(row(), '-1'), envelope(row(), '1.5'), envelope(row(), 'NaN'), '<!DOCTYPE response [<!ENTITY custom "value">]>' + envelope(), envelope(row({ aptNm: '&unknown;' })), envelope(row({ aptNm: '&#x110000;' })), envelope(row(), 1, '<pageNo>0</pageNo>')];
  for (const xml of invalid) assert.throws(() => parseTrades(xml, '11200'), { code: 'UPSTREAM_INVALID_RESPONSE' });
});

test('정상 데이터 없음과 인증 실패·호출 한도 초과를 구분한다', () => {
  assert.deepEqual(parseTrades(envelope('', 0, '', '03'), '11200').trades, []);
  assert.throws(() => parseTrades(envelope(row(), 1, '', '03'), '11200'), { code: 'UPSTREAM_INVALID_RESPONSE' });
  assert.throws(() => parseTrades(envelope('', 0, '', '30'), '11200'), { code: 'UPSTREAM_AUTH_FAILED' });
  const gateway = code => `<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE ERROR ${args.key}</errMsg><returnAuthMsg>ERROR</returnAuthMsg><returnReasonCode>${code}</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>`;
  assert.throws(() => parseTrades(gateway('30'), '11200'), { code: 'UPSTREAM_AUTH_FAILED' });
  assert.throws(() => parseTrades(gateway('22'), '11200'), { code: 'UPSTREAM_LIMIT_REACHED' });
});

test('응답 페이지 크기를 반영해 전 페이지를 받고, 원본과 총건수를 대조한다', async () => {
  const calls = [];
  const result = await fetchMonth({ ...args, fetcher: async url => {
    calls.push(new URL(url));
    const page = calls.length;
    return response(envelope(page === 1 ? row().repeat(2) : row({ floor: '14' }), 3, `<pageNo>${page}</pageNo><numOfRows>2</numOfRows>`));
  } });
  assert.equal(result.length, 3);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].searchParams.get('numOfRows'), '2');
});

test('누락·반복 페이지·총건수 변경·다른 계약월은 부분 성공으로 반환하지 않는다', async () => {
  for (const invalidSecond of [
    envelope('', 3, '<pageNo>2</pageNo><numOfRows>2</numOfRows>'),
    envelope(row(), 3, '<pageNo>1</pageNo><numOfRows>2</numOfRows>'),
    envelope(row(), 4, '<pageNo>2</pageNo><numOfRows>2</numOfRows>'),
    envelope(row({ dealMonth: '4' }), 3, '<pageNo>2</pageNo><numOfRows>2</numOfRows>'),
  ]) {
    let page = 0;
    await assert.rejects(fetchMonth({ ...args, fetcher: async () => response(++page === 1 ? envelope(row().repeat(2), 3, '<pageNo>1</pageNo><numOfRows>2</numOfRows>') : invalidSecond) }), { code: 'UPSTREAM_INCOMPLETE' });
  }
});

test('필수값이 잘못된 행과 해제 거래는 서버의 최종 거래 결과에서 제외한다', async () => {
  const service = createTradeService({ settings: () => ({ mode: 'live', key: args.key }), now: () => new Date('2026-04-01T00:00:00Z'), fetcher: async () => response(envelope(row() + row({ cdealType: 'O' }) + row({ cdealDay: '20260308' }) + row({ dealAmount: '' }), 4)) });
  const result = await service(new URLSearchParams({ region: '11200', end: '2026-03', months: '1' }));
  assert.equal(result.trades.length, 1);
  assert.equal(result.trades[0].price, 125500);
});

test('HTTP 오류·본문 읽기 실패·시간 초과는 비밀값 없이 구분해 반환한다', async () => {
  const cases = [
    [async () => new Response(args.key, { status: 401 }), 'UPSTREAM_AUTH_FAILED', 503],
    [async () => new Response(args.key, { status: 400 }), 'UPSTREAM_PARAMETER_ERROR', 400],
    [async () => new Response(args.key, { status: 429 }), 'UPSTREAM_LIMIT_REACHED', 429],
    [async () => new Response(args.key, { status: 504 }), 'UPSTREAM_TIMEOUT', 504],
    [async () => { throw Object.assign(new Error(args.key), { name: 'TimeoutError' }); }, 'UPSTREAM_TIMEOUT', 504],
    [async () => { throw new Error(args.key); }, 'UPSTREAM_NETWORK', 502],
    [async () => ({ ok: true, text: async () => { throw Object.assign(new Error(args.key), { name: 'TimeoutError' }); } }), 'UPSTREAM_TIMEOUT', 504],
  ];
  for (const [fetcher, code, status] of cases) {
    await assert.rejects(fetchMonth({ ...args, fetcher }), asyncError => { assert.equal(asyncError.code, code); assert.equal(asyncError.message.includes(args.key), false); return true; });
    const safe = errorResponse({ code, message: args.key });
    assert.equal(safe.status, status);
    assert.equal((await safe.text()).includes(args.key), false);
  }
});

test('페이지 수신 건수와 다른 지역 응답을 검증하며 잘못된 필수값은 전부 성공처럼 표시하지 않는다', async () => {
  await assert.rejects(fetchMonth({ ...args, fetcher: async () => response(envelope(row({ sggCd: '11680' }))) }), { code: 'UPSTREAM_INCOMPLETE' });
  const invalid = row({ dealAmount: '' });
  const rows = await fetchMonth({ ...args, fetcher: async () => response(envelope(row() + invalid, 2)) });
  assert.equal(rows.length, 1);
});

test('너무 큰 응답은 명확히 거절하고 스트림을 닫는다', async () => {
  await assert.rejects(fetchMonth({ ...args, fetcher: async () => new Response('not read', { headers: { 'Content-Length': String(MAX_RESPONSE_BYTES + 1) } }) }), { code: 'UPSTREAM_INVALID_RESPONSE' });
  let cancelled = false;
  const body = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(MAX_RESPONSE_BYTES + 1)); }, cancel() { cancelled = true; } });
  await assert.rejects(fetchMonth({ ...args, fetcher: async () => new Response(body) }), { code: 'UPSTREAM_INVALID_RESPONSE' });
  assert.equal(cancelled, true);
});

test('실패 응답은 정상 캐시로 남기지 않고 재시도 성공 자료만 공유한다', async () => {
  let calls = 0;
  const service = createTradeService({ settings: () => ({ mode: 'live', key: args.key }), now: () => new Date('2026-04-01T00:00:00Z'), fetcher: async () => response(++calls === 1 ? '<broken>' : envelope()) });
  const query = new URLSearchParams({ region: '11200', end: '2026-03', months: '1' });
  await assert.rejects(service(query), { code: 'UPSTREAM_INVALID_RESPONSE' });
  assert.equal((await service(query)).trades.length, 1);
  assert.equal((await service(query)).trades.length, 1);
  assert.equal(calls, 2);
});
