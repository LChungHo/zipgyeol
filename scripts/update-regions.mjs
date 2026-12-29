import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const filename = process.argv[2];
if (!filename) throw new Error('사용법: node scripts/update-regions.mjs <공식 법정동코드 전체자료.txt>');
const buffer = await readFile(filename);
let source;
for (const encoding of ['euc-kr', 'utf-8']) {
  try {
    const decoded = new TextDecoder(encoding, { fatal: true }).decode(buffer).replace(/^\uFEFF/, '');
    if (decoded.startsWith('법정동코드\t')) { source = decoded; break; }
  } catch { /* 공식 파일 인코딩을 확인합니다. */ }
}
if (!source) throw new Error('공식 법정동코드 자료의 헤더·인코딩을 확인해 주세요.');
const records = source.split(/\r?\n/).map(line => line.split('\t')).filter(([code]) => /^\d{10}$/.test(code));
const active = records.filter(([, , status]) => status?.trim() === '존재');
const provinceNames = new Map(active.filter(([code]) => /^\d{2}0{8}$/.test(code)).map(([code, name]) => [code.slice(0, 2), name.trim()]));
const districts = active.filter(([code]) => /^\d{5}0{5}$/.test(code) && !/^\d{2}0{8}$/.test(code));
const leaves = districts.filter(([, name]) => !districts.some(([, other]) => other.startsWith(`${name} `)));
const neighborhoods = new Map();
for (const [code, fullName] of active) {
  if (!/^\d{8}00$/.test(code) || code.slice(5, 8) === '000') continue;
  const regionCode = code.slice(0, 5);
  const names = neighborhoods.get(regionCode) || [];
  names.push(fullName.trim());
  neighborhoods.set(regionCode, names);
}
const regions = leaves.map(([fullCode, fullName]) => {
  const provinceCode = fullCode.slice(0, 2);
  const provinceName = provinceNames.get(provinceCode) || fullName.split(' ')[0];
  const parent = districts.find(([, name]) => fullName.startsWith(`${name} `));
  const cityCode = (parent?.[0] || fullCode).slice(0, 5);
  const cityName = (parent?.[1] || fullName).slice(provinceName.length).trim() || provinceName;
  const wardName = parent ? fullName.slice(parent[1].length).trim() : '전체';
  const dongs = [...new Set((neighborhoods.get(fullCode.slice(0, 5)) || []).map(name => name.slice(fullName.length).trim()))];
  return { code: fullCode.slice(0, 5), name: fullName.trim(), provinceCode, provinceName, districtName: fullName.slice(provinceName.length).trim() || '전체', cityCode, cityName, wardName, dongs };
});
const known = new Map();
for (const [fullCode, name] of records.filter(([code]) => /^\d{5}0{5}$/.test(code) && !/^\d{2}0{8}$/.test(code))) known.set(fullCode.slice(0, 5), { code: fullCode.slice(0, 5), name: name.trim() });
const provinces = [...new Map(regions.map(region => [region.provinceCode, { code: region.provinceCode, name: region.provinceName }])).values()];
if (provinces.length < 15 || regions.length < 240 || new Set(regions.map(region => region.code)).size !== regions.length) throw new Error('전국 지역코드 건수·중복 검증에 실패했습니다.');
const catalog = { source: '행정안전부 행정표준코드관리시스템 법정동코드 전체자료', sourceUrl: 'https://www.code.go.kr/stdcode/regCodeL.do', downloadedAt: new Date().toISOString(), provinces, regions, knownRegions: [...known.values()] };
await writeFile(fileURLToPath(new URL('../lib/shared/region-catalog.mjs', import.meta.url)), '// 행정안전부 공개 법정동코드에서 생성합니다. 갱신: scripts/update-regions.mjs\nexport const REGION_CATALOG = ' + JSON.stringify(catalog, null, 2) + ';\n');
console.log(`전국 지역코드 생성: 시·도 ${provinces.length}개 / 시·군·구·도시 ${new Set(regions.map(region => region.cityCode)).size}개 / 조회 지역 ${regions.length}개 / 읍·면·동 ${regions.reduce((sum, region) => sum + region.dongs.length, 0)}개 / 과거 코드 포함 ${known.size}개`);
