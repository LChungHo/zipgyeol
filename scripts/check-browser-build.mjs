import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';

// 실제 키를 출력하거나 검사 파일에 복사하지 않습니다. 빌드용 가짜 값만 사용합니다.
const sentinel = 'ZIPGYEOL_BUILD_ONLY_TEST_SECRET_8392';
const roots = [path.resolve('.next/static'), path.resolve('public')];
let checked = 0;
async function inspect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) { await inspect(filename); continue; }
    if (!/\.(?:js|mjs|map|json|html|css|svg)$/.test(entry.name)) continue;
    const content = await readFile(filename, 'utf8'); checked++;
    assert.equal(content.includes(sentinel), false, `테스트 비밀값이 공개 파일에 포함됨: ${path.relative(process.cwd(), filename)}`);
    assert.equal(content.includes('MOLIT_API_KEY'), false, `서버 키 참조가 공개 파일에 포함됨: ${path.relative(process.cwd(), filename)}`);
    assert.equal(content.includes('RTMSDataSvcAptTradeDev'), false, `서버 외부 API 호출이 공개 파일에 포함됨: ${path.relative(process.cwd(), filename)}`);
  }
}
for (const root of roots) await inspect(root);
console.log(`공개 빌드·정적 파일 ${checked}개: 테스트 비밀값과 서버 API 코드 비노출 확인`);
