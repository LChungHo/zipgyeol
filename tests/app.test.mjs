import test from 'node:test';
import assert from 'node:assert/strict';
import { monthRange, demoTrades, parseTrades, fetchMonth } from '../lib/server/molit.mjs';
import { money, filterTrades, summary, monthly, csvCell } from '../lib/shared/trades.mjs';

const item = '<item><aptNm>한빛&amp;숲</aptNm><aptSeq>11200-123</aptSeq><umdNm>성수동</umdNm><jibun>1-2</jibun><dealAmount>125,500</dealAmount><excluUseAr>84.98</excluUseAr><floor>12</floor><buildYear>2015</buildYear><dealYear>2026</dealYear><dealMonth>3</dealMonth><dealDay>5</dealDay><dealingGbn>중개거래</dealingGbn><cdealType> </cdealType><cdealDay> </cdealDay></item>';
const xml = (items = item, total = 1) => `<response><header><resultCode>000</resultCode><resultMsg>OK</resultMsg></header><body><items>${items}</items><totalCount>${total}</totalCount></body></response>`;

test('조회 기간은 연도를 넘어도 정확하며 잘못된 입력은 거부한다', () => {
  assert.deepEqual(monthRange('2026-02', 3), ['202512', '202601', '202602']);
  assert.deepEqual(monthRange('2026-12', 1), ['202612']);
  for (const [end, months] of [['2026-13', 6], ['2026-00', 6], ['2026-2', 6], ['2005-01', 6], ['2026-01', 120]]) assert.throws(() => monthRange(end, months));
});
test('공식 XML 금액·날짜·단지 식별자와 문자 엔티티를 변환한다', () => {
  const parsed = parseTrades(xml(), '11200');
  assert.equal(parsed.total, 1);
  assert.equal(parsed.trades[0].name, '한빛&숲');
  assert.equal(parsed.trades[0].date, '2026-03-05');
  assert.equal(parsed.trades[0].price, 125500);
  assert.equal(parsed.trades[0].area, 84.98);
  assert.equal(parsed.trades[0].aptId, '11200-11200-123');
  assert.equal(parsed.trades[0].cancelled, false);
});
test('해제 거래 표시 및 비정상 자료·인증 오류 처리', () => {
  assert.equal(parseTrades(xml(item.replace('<cdealType> </cdealType>', '<cdealType>O</cdealType>')), '11200').trades[0].cancelled, true);
  assert.equal(parseTrades(xml(item.replace('<cdealDay> </cdealDay>', '<cdealDay>20260310</cdealDay>')), '11200').trades[0].cancelled, true);
  assert.equal(parseTrades(xml(item.replace('125,500', 'invalid')), '11200').trades.length, 0);
  assert.deepEqual(parseTrades(xml('', 0), '11200'), { total: 0, rawCount: 0, trades: [] });
  assert.throws(() => parseTrades('<OpenAPI_ServiceResponse><errMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</errMsg></OpenAPI_ServiceResponse>', '11200'), /인증키/);
});
test('API의 다음 페이지까지 읽고 Encoding 인증키를 중복 인코딩하지 않는다', async () => {
  const calls = [];
  const result = await fetchMonth({ regionCode: '11200', month: '202603', key: 'test%2Bkey%3D', fetcher: async url => {
    calls.push(new URL(url));
    return { ok: true, text: async () => xml(calls.length === 1 ? item.repeat(1000) : item, 1001) };
  } });
  assert.equal(calls.length, 2);
  assert.equal(calls[1].searchParams.get('pageNo'), '2');
  assert.equal(calls[0].searchParams.get('serviceKey'), 'test+key=');
  assert.equal(calls[0].searchParams.get('LAWD_CD'), '11200');
  assert.equal(result.length, 1001);
  assert.notEqual(result[0].id, result[1].id);
});
test('API 연결 실패·HTTP 오류·부분 페이지 누락은 결과로 위장하지 않는다', async () => {
  await assert.rejects(fetchMonth({ regionCode: '11200', month: '202603', key: 'secret', fetcher: async () => { throw new Error('secret'); } }), error => !error.message.includes('secret'));
  await assert.rejects(fetchMonth({ regionCode: '11200', month: '202603', key: 'secret', fetcher: async () => ({ ok: false }) }), { code: 'UPSTREAM_FAILED' });
  await assert.rejects(fetchMonth({ regionCode: '11200', month: '202603', key: 'secret', fetcher: async () => ({ ok: true, text: async () => xml('', 1001) }) }), /모두/);
});
test('검색·면적·상한가격·관심 조건을 함께 적용하고 해제 거래는 제외한다', () => {
  const original = parseTrades(xml(), '11200').trades[0];
  const rows = [original, { ...original, id: '2', area: 59, price: 90000 }, { ...original, id: '3', cancelled: true }];
  assert.equal(filterTrades(rows, {}).length, 2);
  assert.equal(filterTrades(rows, { query: '성수동', area: 'medium', price: '150000', favoritesOnly: true }, [original.aptId]).length, 1);
  assert.equal(filterTrades(rows, { area: 'small', price: '100000' })[0].id, '2');
  assert.equal(filterTrades(rows, { query: '없는 단지' }).length, 0);
  assert.equal(filterTrades(rows, { favoritesOnly: true }).length, 0);
});
test('요약과 월별 통계는 빈 달을 0원 거래로 만들지 않는다', () => {
  const rows = parseTrades(xml(), '11200').trades;
  assert.equal(summary(rows).average, 125500);
  assert.equal(summary(rows).complexes, 1);
  assert.equal(summary([]).average, null);
  const series = monthly(rows, ['202602', '202603']);
  assert.equal(series[0].average, null);
  assert.equal(series[1].average, 125500);
});
test('예시 데이터는 재현 가능하고 모든 식별자가 고유하다', () => {
  const rows = demoTrades('11200', ['202601', '202602']);
  assert.deepEqual(rows, demoTrades('11200', ['202601', '202602']));
  assert.equal(new Set(rows.map(row => row.id)).size, rows.length);
  assert.ok(rows.every(row => row.price > 0 && row.aptId.includes('demo')));
});
test('원화 표시와 CSV 따옴표 및 스프레드시트 수식 보호', () => {
  assert.equal(money(125500), '12억 5,500만원');
  assert.equal(money(100000), '10억');
  assert.equal(money(null), '—');
  assert.equal(money(9999.9), '1억');
  assert.equal(csvCell('한빛"숲'), '"한빛""숲"');
  assert.equal(csvCell('=1+1'), '"\'=1+1"');
  assert.equal(csvCell(' @formula'), '"\' @formula"');
});
