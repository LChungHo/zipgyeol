import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const port = Number(process.env.PRODUCTION_TEST_PORT || 3017);
const base = `http://127.0.0.1:${port}`;
const sentinel = 'ZIPGYEOL_RUNTIME_ONLY_TEST_SECRET_4271';
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

async function verify(key, expectedMode) {
  let logs = '';
  const fixture = new URL('./fixtures/molit-fetch.mjs', import.meta.url).href;
  const child = spawn(process.execPath, ['--import', fixture, require.resolve('next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', String(port)], { windowsHide: true, env: { ...process.env, MOLIT_API_KEY: key, DEMO_MODE: 'false', NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', data => { logs += data; }); child.stderr.on('data', data => { logs += data; });
  try {
    for (let index = 0; index < 150; index++) {
      if (child.exitCode !== null) throw new Error('검증용 운영 서버가 시작되지 않았습니다. 테스트 포트를 확인하세요.');
      if (logs.includes('Ready')) break;
      if (index === 149) throw new Error('검증용 운영 서버 시작 시간이 초과되었습니다.');
      await wait(100);
    }
    const configResponse = await fetch(`${base}/api/config`);
    assert.equal(configResponse.status, 200);
    const config = await configResponse.json();
    assert.equal(config.mode, expectedMode);
    assert.deepEqual(Object.keys(config).sort(), ['mode', 'regions']);
    assert.equal(JSON.stringify(config).includes(sentinel), false);
    const htmlResponse = await fetch(base);
    const html = await htmlResponse.text();
    assert.equal(htmlResponse.status, 200);
    assert.equal(html.includes(sentinel), false);
    assert.equal(html.includes('ZIPGYEOL_BUILD_ONLY_TEST_SECRET_8392'), false);
    assert.ok(htmlResponse.headers.get('content-security-policy')?.includes("'nonce-"));
    for (const filename of ['/.env', '/.env.local', '/lib/server/trades.mjs', '/server.mjs', '/data.mjs', '/app.js', '/index.html']) {
      assert.equal((await fetch(`${base}${filename}`)).status, 404, filename);
    }
    const invalid = await fetch(`${base}/api/trades?region=bad&end=2026-01&months=1`);
    assert.equal(invalid.status, 400);
    assert.equal((await invalid.json()).code, 'INVALID_QUERY');
    const untrustedKey = await fetch(`${base}/api/trades?region=11200&end=2026-01&months=1&serviceKey=${sentinel}`);
    assert.equal(untrustedKey.status, 400);
    assert.equal((await untrustedKey.text()).includes(sentinel), false);
    assert.equal((await fetch(`${base}/api/trades`, { method: 'POST' })).status, 405);
    if (!key) {
      const unavailable = await fetch(`${base}/api/trades?region=11200&end=2026-01&months=1`);
      assert.equal(unavailable.status, 503);
      const error = await unavailable.json();
      assert.equal(error.code, 'NOT_CONFIGURED');
      assert.equal(Object.hasOwn(error, 'trades'), false);
    } else {
      const list = await (await fetch(`${base}/api/trades?region=11200&end=2026-03&months=1`)).json();
      assert.equal(list.trades.length, 1);
      assert.equal(Object.hasOwn(list.trades[0], 'xmlFields'), false);
      const detailUrl = `${base}/trades/11200/2026-03/${encodeURIComponent(list.trades[0].id)}`;
      const detailResponse = await fetch(detailUrl);
      const detail = await detailResponse.text();
      assert.equal(detailResponse.status, 200);
      for (const name of ['aptNm', 'aptSeq', 'sggCd', 'umdNm', 'jibun', 'dealAmount', 'excluUseAr', 'floor', 'buildYear', 'dealYear', 'dealMonth', 'dealDay', 'dealingGbn', 'aptDong', 'rgstDate', 'buyerGbn', 'slerGbn', 'cdealType', 'cdealDay', 'addedFutureField', 'serviceKey', 'unsafeText']) assert.ok(detail.includes(`data-xml-key="${name}"`), name);
      assert.ok(detail.includes('새 필드도 표시'));
      assert.ok(detail.includes('class="xml-field-label">거래금액(만원)</span>'));
      assert.ok(detail.includes('class="xml-field-key">dealAmount</code>'));
      assert.ok(detail.includes('class="xml-field-label">단지 일련번호</span>'));
      assert.ok(detail.includes('class="xml-field-label">추가 항목</span>'));
      assert.ok(detail.includes('빈 값'));
      assert.ok(detail.includes('12억 5,500만원'));
      assert.ok(detail.includes('&lt;script&gt;'));
      assert.equal(detail.includes('<script>alert("xml")</script>'), false);
      assert.equal(detail.includes(sentinel), false);
      assert.equal((await fetch(`${base}/trades/11200/2026-03/not-a-trade`)).status, 404);
    }
    assert.equal(logs.includes(sentinel), false);
  } finally {
    if (child.exitCode === null) { const exited = once(child, 'exit'); child.kill(); await Promise.race([exited, wait(5000)]); }
  }
}

await verify('', 'unavailable');
await verify(sentinel, 'live');
console.log('PASS: 운영 키·응답·로그 비노출, 비밀 파일 404, 잘못된 요청 400, 미지원 메서드 405, nonce CSP, 거래 상세 전체 XML·빈 값·새 필드·HTML 이스케이프·없는 거래 404');
