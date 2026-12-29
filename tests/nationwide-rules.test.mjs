import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { REGIONS, PROVINCES, findRegion, REGION_SOURCE } from '../lib/shared/regions.mjs';
import { money, filterTrades } from '../lib/shared/trades.mjs';
import { parseTrades, fetchMonth, demoTrades } from '../lib/server/molit.mjs';
import { createTradeService, getPublicConfig } from '../lib/server/trades.mjs';
import { errorResponse } from '../lib/server/errors.mjs';

const xml = (items = '', total = 0, code = '000') => `<response><header><resultCode>${code}</resultCode></header><body><items>${items}</items><totalCount>${total}</totalCount></body></response>`;
const row = '<item><aptNm>단위 검증</aptNm><dealAmount>125,500</dealAmount><excluUseAr>84.98</excluUseAr><dealYear>2026</dealYear><dealMonth>3</dealMonth><dealDay>1</dealDay></item>';
const query = new URLSearchParams({ region: '26350', end: '2026-03', months: '1' });

test('공식 코드로 전국 시도·조회 가능한 시군구를 구성하고 개편 전 이름도 조회한다', () => {
  assert.ok(REGIONS.length >= 240);
  assert.ok(PROVINCES.length >= 15);
  assert.equal(new Set(REGIONS.map(region => region.code)).size, REGIONS.length);
  assert.ok(PROVINCES.every(province => REGIONS.some(region => region.provinceCode === province.code)));
  for (const code of ['11200', '26350', '36110', '50110', '51110', '52111']) assert.ok(findRegion(code)?.name);
  assert.ok(findRegion('26350').name.includes('해운대'));
  assert.ok(findRegion('50110').name.includes('제주'));
  assert.ok(findRegion('29110').name.includes('광주'));
  assert.equal(REGIONS.some(region => region.code === '41110'), false);
  assert.equal(REGIONS.some(region => region.code === '41111'), true);
  assert.ok(REGION_SOURCE.url.startsWith('https://www.code.go.kr/'));
  assert.equal(getPublicConfig().regions.length, REGIONS.length);
});

test('일반구가 있는 도시의 이름을 유지하고 실제 조회는 해당 구 코드로 연결한다', () => {
  const suwon = REGIONS.filter(region => region.cityCode === '41110');
  assert.equal(suwon.length, 4);
  assert.ok(suwon.every(region => region.cityName === '수원시' && region.provinceCode === '41'));
  assert.deepEqual(suwon.map(region => region.wardName).sort(), ['권선구', '영통구', '장안구', '팔달구']);
  for (const code of ['11200', '26350', '36110', '50110', '41830']) {
    const region = findRegion(code);
    assert.equal(region.cityCode, code);
    assert.equal(region.wardName, '전체');
    assert.ok(region.cityName);
  }
});

test('전국 읍면동 이름은 거래 유무와 관계없이 공식 목록에 포함된다', () => {
  assert.ok(REGIONS.reduce((sum, region) => sum + region.dongs.length, 0) > 4500);
  for (const region of REGIONS) {
    assert.ok(region.dongs.length > 0, region.name);
    assert.equal(new Set(region.dongs).size, region.dongs.length);
    assert.ok(region.dongs.every(name => name && !name.includes(region.provinceName)));
  }
  assert.ok(findRegion('11200').dongs.includes('성수동1가'));
  assert.ok(findRegion('11200').dongs.includes('성수동2가'));
  assert.ok(findRegion('50110').dongs.includes('애월읍'));
  assert.ok(findRegion('41830').dongs.includes('양서면'));
  assert.deepEqual(getPublicConfig().regions.find(region => region.code === '11200').dongs, findRegion('11200').dongs);
});

test('예시 거래는 여러 동에 분산하고 같은 예시 단지의 동은 유지한다', () => {
  for (const code of ['11200', '26350', '41111', '36110', '50110', '41830']) {
    const trades = demoTrades(code, ['202601', '202602']);
    assert.ok(new Set(trades.map(trade => trade.dong)).size > 1);
    assert.ok(trades.every(trade => findRegion(code).dongs.includes(trade.dong)));
    for (const aptId of new Set(trades.map(trade => trade.aptId))) assert.equal(new Set(trades.filter(trade => trade.aptId === aptId).map(trade => trade.dong)).size, 1);
  }
});

test('전체 동은 모든 정상 거래를 유지하고 특정 동과 읍면 하위 리를 구분해 필터링한다', () => {
  const trades = [
    { dong: '중동', name: '예시', region: '지역', area: 84, price: 10000 },
    { dong: '상중동', name: '예시', region: '지역', area: 59, price: 9000 },
    { dong: '화도읍 마석우리', name: '예시', region: '지역', area: 84, price: 10000 },
    { dong: '중동', cancelled: true },
    { dong: '화도읍창현리', name: '예시', region: '지역', area: 84, price: 10000 },
  ];
  assert.equal(filterTrades(trades, { dong: '' }).length, 4);
  assert.deepEqual(filterTrades(trades, { dong: '중동' }), [trades[0]]);
  assert.deepEqual(filterTrades(trades, { dong: '화도읍' }), [trades[2], trades[4]]);
  assert.equal(filterTrades(trades, { dong: '거래없는동' }).length, 0);
  assert.equal(filterTrades(trades, { dong: '중동', area: 'small' }).length, 0);
});

test('거래 금액은 만원 숫자로 유지하고 억·만원으로 표시한다', () => {
  const trade = parseTrades(xml(row, 1), '26350').trades[0];
  assert.equal(trade.price, 125500);
  assert.equal(typeof trade.price, 'number');
  assert.equal(money(trade.price), '12억 5,500만원');
  assert.equal(money(9500), '9,500만원');
  assert.equal(money(10000), '1억');
  assert.equal(money(0), '0만원');
  assert.equal(money(null), '—');
});

test('정상 0건은 HTTP 오류와 구분되는 empty 상태이며 물리적인 빈 본문은 별도 오류다', async () => {
  const service = createTradeService({ settings: () => ({ mode: 'live', key: 'TEST_ONLY_KEY' }), now: () => new Date('2026-04-01T00:00:00Z'), fetcher: async () => new Response(xml()) });
  const result = await service(query);
  assert.equal(result.status, 'empty');
  assert.deepEqual(result.trades, []);
  for (const body of ['', '  \n']) assert.throws(() => parseTrades(body, '26350'), { code: 'UPSTREAM_EMPTY_RESPONSE' });
  await assert.rejects(fetchMonth({ regionCode: '26350', month: '202603', key: 'TEST_ONLY_KEY', fetcher: async () => new Response(null, { status: 204 }) }), { code: 'UPSTREAM_EMPTY_RESPONSE' });
  assert.equal(errorResponse({ code: 'UPSTREAM_EMPTY_RESPONSE' }).status, 502);
});

test('공식 API 파라미터 오류는 인증 오류와 별도의 안전한 코드·상태로 반환한다', async () => {
  for (const code of ['10', '11']) assert.throws(() => parseTrades(xml('', 0, code), '26350'), { code: 'UPSTREAM_PARAMETER_ERROR' });
  const parameter = errorResponse({ code: 'UPSTREAM_PARAMETER_ERROR', message: 'secret' });
  const authentication = errorResponse({ code: 'UPSTREAM_AUTH_FAILED', message: 'secret' });
  assert.equal(parameter.status, 400);
  assert.equal(authentication.status, 503);
  assert.equal((await parameter.json()).code, 'UPSTREAM_PARAMETER_ERROR');
  assert.equal((await authentication.json()).code, 'UPSTREAM_AUTH_FAILED');
});

test('Next.js의 .env 로더로 등록된 키를 서버만 읽고 공개 설정에 포함하지 않는다', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'zipgyeol-env-'));
  const filename = path.join(directory, '.env');
  const sentinel = 'DOT_ENV_TEST_ONLY_29483';
  await writeFile(filename, `MOLIT_API_KEY=${sentinel}\nDEMO_MODE=false\n`);
  try {
    const require = createRequire(import.meta.url);
    const nextRequire = createRequire(require.resolve('next/package.json'));
    const script = `import {createRequire} from 'node:module'; import assert from 'node:assert/strict'; const require=createRequire(import.meta.url); const {loadEnvConfig}=require(${JSON.stringify(nextRequire.resolve('@next/env'))}); loadEnvConfig(${JSON.stringify(directory)},true,{info(){},error(){}}); const {getPublicConfig}=await import(${JSON.stringify(new URL('../lib/server/trades.mjs', import.meta.url).href)}); assert.equal(process.env.MOLIT_API_KEY,${JSON.stringify(sentinel)}); assert.equal(getPublicConfig().mode,'live'); assert.equal(JSON.stringify(getPublicConfig()).includes(${JSON.stringify(sentinel)}),false);`;
    const env = { ...process.env };
    delete env.MOLIT_API_KEY; delete env.__NEXT_PROCESSED_ENV;
    const result = spawnSync(process.execPath, ['--conditions=react-server', '--input-type=module', '-e', script], { cwd: process.cwd(), env, encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 0, result.stderr);
  } finally { await unlink(filename); await rmdir(directory); }
});
