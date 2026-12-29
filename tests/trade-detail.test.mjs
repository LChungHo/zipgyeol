import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTrades } from '../lib/server/molit-response.mjs';
import { createTradeService } from '../lib/server/trades.mjs';
import { getTradeDetail } from '../lib/server/trade-detail.mjs';
import { tradeDetailHref } from '../lib/shared/trades.mjs';

const item = (extra = '', floor = '12') => `<item marker="sample"><aptNm>같은 단지</aptNm><aptSeq>complex-1</aptSeq><dealAmount> 125,500 </dealAmount><excluUseAr>84.980</excluUseAr><floor>${floor}</floor><dealYear>2026</dealYear><dealMonth>3</dealMonth><dealDay>5</dealDay><cdealDay/>${extra}</item>`;
const xml = (rows, total = 1) => `<response><header><resultCode>000</resultCode></header><body><items>${rows}</items><totalCount>${total}</totalCount></body></response>`;
const params = new URLSearchParams({ region: '11200', end: '2026-03', months: '1' });
const now = () => new Date('2026-04-01T00:00:00Z');

test('전체 XML 필드는 미지정 항목·빈 값·원본 숫자 문자열·반복·속성·중첩·CDATA를 보존한다', () => {
  const extra = '<newField/><newField>둘째 값</newField><x:detail xmlns:x="urn:test" unit="m"><x:value><![CDATA[<img src=x onerror=alert(1)> &amp;]]></x:value></x:detail><space>  </space><numeric>000123</numeric>';
  const trade = parseTrades(xml(item(extra)), '11200').trades[0];
  assert.equal(trade.price, 125500);
  const fields = trade.xmlFields;
  assert.deepEqual(fields.filter(field => field.key === 'newField').map(field => field.value), ['', '둘째 값']);
  for (const [key, value] of [['@marker', 'sample'], ['dealAmount', ' 125,500 '], ['cdealDay', ''], ['x:detail/@unit', 'm'], ['x:detail/@xmlns:x', 'urn:test'], ['x:detail/x:value', '<img src=x onerror=alert(1)> &amp;'], ['space', '  '], ['numeric', '000123']]) assert.ok(fields.some(field => field.key === key && field.value === value), key);
});

test('같은 단지의 서로 다른 거래를 ID로 구분하고 목록은 가볍게, 상세는 모든 필드로 반환한다', async () => {
  let calls = 0;
  const service = createTradeService({ now, settings: () => ({ mode: 'live', key: 'PRIVATE_TEST_KEY' }), fetcher: async () => { calls++; return new Response(xml(item('<firstOnly>A</firstOnly>') + item('<secondOnly>B</secondOnly>', '15'), 2)); } });
  const list = await service(params);
  assert.equal(list.trades.length, 2);
  assert.equal(list.trades[0].aptId, list.trades[1].aptId);
  assert.notEqual(list.trades[0].id, list.trades[1].id);
  assert.match(list.trades[0].id, /^[a-z0-9-]+$/i, '한글 단지명과 무관하게 URL에 안전한 ID를 사용한다');
  assert.ok(list.trades.every(trade => !Object.hasOwn(trade, 'xmlFields')));
  const selected = await getTradeDetail({ region: '11200', month: '2026-03', id: list.trades[1].id }, service);
  assert.equal(selected.trade.id, list.trades[1].id);
  assert.equal(selected.trade.floor, 15);
  assert.ok(selected.trade.xmlFields.some(field => field.key === 'secondOnly' && field.value === 'B'));
  assert.equal(selected.trade.xmlFields.some(field => field.key === 'firstOnly'), false);
  assert.equal(calls, 1, '목록과 상세는 같은 월 캐시를 공유한다');
  await assert.rejects(getTradeDetail({ region: '11200', month: '2026-03', id: 'missing' }, service), { code: 'TRADE_NOT_FOUND' });
});

test('예시 상세도 선택한 거래와 빈 XML 필드를 제공하고 새로고침 시 다시 찾는다', async () => {
  const service = createTradeService({ now, settings: () => ({ mode: 'demo' }) });
  const list = await service(params);
  const trade = list.trades[1];
  const href = tradeDetailHref(trade);
  assert.equal(decodeURIComponent(href.split('/').at(-1)), trade.id);
  assert.ok(href.startsWith('/trades/11200/2026-03/'));
  const refreshedService = createTradeService({ now, settings: () => ({ mode: 'demo' }) });
  const detail = await getTradeDetail({ region: '11200', month: '2026-03', id: trade.id }, refreshedService);
  assert.equal(detail.mode, 'demo');
  assert.equal(detail.trade.price, trade.price);
  assert.ok(detail.trade.xmlFields.some(field => field.key === 'cdealDay' && field.value === ''));
});

test('원본 필드에 인증정보가 섞여도 키 이름은 유지하고 값은 숨긴다', async () => {
  const secret = 'PRIVATE_TEST_KEY';
  const rows = item(`<serviceKey>${secret}</serviceKey><unexpected>echo ${secret}</unexpected><authorization><token>${secret}</token></authorization>`);
  const service = createTradeService({ now, settings: () => ({ mode: 'live', key: secret }), fetcher: async () => new Response(xml(rows)) });
  const list = await service(params);
  const detail = await getTradeDetail({ region: '11200', month: '2026-03', id: list.trades[0].id }, service);
  assert.equal(JSON.stringify(detail).includes(secret), false);
  for (const key of ['serviceKey', 'unexpected', 'authorization/token']) assert.ok(detail.trade.xmlFields.some(field => field.key === key && field.value.includes('[인증정보 숨김]')));
});

test('잘못된 상세 경로는 외부 조회 전에 거절한다', () => {
  for (const args of [{ region: 'bad', month: '2026-03', id: 'x' }, { region: '11200', month: '2026-13', id: 'x' }, { region: '11200', month: '2026-03', id: '' }]) assert.throws(() => getTradeDetail(args, () => assert.fail('외부 조회 금지')), { code: 'INVALID_QUERY' });
});
