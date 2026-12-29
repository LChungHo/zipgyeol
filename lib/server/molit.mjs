import 'server-only';
import { createHash } from 'node:crypto';
import { REGIONS, findRegion } from '../shared/regions.mjs';
import { parseTrades, MAX_RESPONSE_BYTES } from './molit-response.mjs';
import { AppError } from './errors.mjs';

export { REGIONS, parseTrades };

export function monthRange(end, count) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(end) || +end.slice(0, 4) < 2006 || +end.slice(0, 4) > 2100) throw new Error('올바른 계약월을 선택해 주세요.');
  if (![1, 3, 6, 12].includes(Number(count))) throw new Error('조회 기간이 올바르지 않습니다.');
  const [year, month] = end.split('-').map(Number);
  return Array.from({ length: Number(count) }, (_, index) => {
    const date = new Date(Date.UTC(year, month - Number(count) + index, 1));
    return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}

// 실제 단지나 신고 자료와 무관한, 재현 가능한 화면 체험용 데이터입니다.
export function demoTrades(regionCode, months) {
  const presets = { '11200': ['성수동', 145000], '11680': ['역삼동', 230000], '11650': ['서초동', 250000], '11710': ['잠실동', 190000], '11440': ['아현동', 140000], '11170': ['이촌동', 195000], '41135': ['정자동', 130000] };
  const [fallbackDong, base] = presets[regionCode] || ['예시동', 100000];
  const known = findRegion(regionCode);
  const dongs = known?.dongs?.length ? known.dongs : [fallbackDong];
  const region = { name: known?.name || `지역 ${regionCode}`, base };
  const names = ['한빛숲 리버파크', '그린하임 센트럴', '온유 더테라스', '포레나루', '라온 가든뷰', '푸른뜰 레지던스'];
  return months.flatMap(ym => {
    const seed = Number(ym) + Number(regionCode);
    return Array.from({ length: 18 + seed % 9 }, (_, index) => {
      const aptIndex = (index * 5 + seed) % names.length;
      const area = [59.94, 84.98, 114.72, 84.96, 59.87, 135.12][index % 6];
      const day = String(1 + (index * 7 + seed) % 28).padStart(2, '0');
      const trade = {
        id: `${regionCode}-${ym}-${index}`, aptId: `${regionCode}-demo-${aptIndex}`,
        name: names[aptIndex], dong: dongs[aptIndex % dongs.length], jibun: `${20 + aptIndex}-1`,
        regionCode, region: region.name, area, floor: 2 + (index * 3 + seed) % 31,
        price: Math.round((region.base * (area / 85) * (0.86 + aptIndex * 0.05) + (seed % 13) * 800 + (index % 5) * 1300) / 100) * 100,
        date: `${ym.slice(0, 4)}-${ym.slice(4)}-${day}`, buildYear: 2005 + aptIndex * 3,
        tradeType: index % 9 === 0 ? '직거래' : '중개거래', cancelled: index === 7,
        cancelDate: index === 7 ? `${ym.slice(0, 4)}-${ym.slice(4)}-28` : '',
      };
      const fields = { aptNm: trade.name, aptSeq: trade.aptId, sggCd: regionCode, umdNm: trade.dong, jibun: trade.jibun, dealAmount: trade.price.toLocaleString('en-US'), excluUseAr: String(trade.area), floor: String(trade.floor), buildYear: String(trade.buildYear), dealYear: ym.slice(0, 4), dealMonth: String(Number(ym.slice(4))), dealDay: String(Number(day)), dealingGbn: trade.tradeType, cdealType: trade.cancelled ? 'O' : '', cdealDay: trade.cancelDate };
      return { ...trade, xmlFields: Object.entries(fields).map(([key, value]) => ({ key, value })) };
    });
  });
}

async function readBody(response) {
  if (Number(response.headers?.get('content-length')) > MAX_RESPONSE_BYTES) {
    await response.body?.cancel().catch(() => {});
    throw new AppError('UPSTREAM_INVALID_RESPONSE');
  }
  if (!response.body?.getReader) return response.text();
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const parts = [];
  let bytes = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_RESPONSE_BYTES) {
        await reader.cancel().catch(() => {});
        throw new AppError('UPSTREAM_INVALID_RESPONSE');
      }
      try { parts.push(decoder.decode(value, { stream: true })); }
      catch { throw new AppError('UPSTREAM_INVALID_RESPONSE'); }
    }
    try { parts.push(decoder.decode()); } catch { throw new AppError('UPSTREAM_INVALID_RESPONSE'); }
    return parts.join('');
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally { reader.releaseLock(); }
}

export async function fetchMonth({ regionCode, month, key, fetcher = fetch }) {
  if (!/^\d{5}$/.test(regionCode) || !/^\d{4}(?:0[1-9]|1[0-2])$/.test(month)) throw new AppError('INVALID_QUERY');
  if (typeof key !== 'string' || !key.trim()) throw new AppError('NOT_CONFIGURED');
  const all = [];
  const occurrences = new Map();
  let received = 0, total, pageSize = 1000;
  let normalizedKey = key.trim();
  try { normalizedKey = decodeURIComponent(normalizedKey); } catch { /* Decoding 키는 그대로 사용 */ }
  for (let page = 1; ; page++) {
    const url = new URL('https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev');
    url.search = new URLSearchParams({ serviceKey: normalizedKey, LAWD_CD: regionCode, DEAL_YMD: month, pageNo: String(page), numOfRows: String(pageSize) });
    const signal = AbortSignal.timeout(20000);
    let parsed;
    try {
      const response = await fetcher(url, { signal, redirect: 'error', cache: 'no-store' });
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        const code = response.status === 401 || response.status === 403 ? 'UPSTREAM_AUTH_FAILED' : [400, 422].includes(response.status) ? 'UPSTREAM_PARAMETER_ERROR' : response.status === 429 ? 'UPSTREAM_LIMIT_REACHED' : [408, 504].includes(response.status) ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_FAILED';
        throw new AppError(code);
      }
      parsed = parseTrades(await readBody(response), regionCode);
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(error?.name === 'TimeoutError' || signal.reason?.name === 'TimeoutError' ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_NETWORK');
    }
    if (page === 1) { total = parsed.total; pageSize = parsed.numOfRows ?? pageSize; }
    if (pageSize > 1000 || parsed.total !== total || (parsed.pageNo !== undefined && parsed.pageNo !== page) || (parsed.numOfRows !== undefined && parsed.numOfRows !== pageSize)) throw new AppError('UPSTREAM_INCOMPLETE');
    const expected = Math.min(pageSize, total - received);
    if (parsed.rawCount !== expected || parsed.trades.some(trade => trade.date.slice(0, 7).replace('-', '') !== month)) throw new AppError('UPSTREAM_INCOMPLETE');
    received += parsed.rawCount;
    all.push(...parsed.trades.map(trade => {
      const fingerprint = createHash('sha256').update(JSON.stringify(trade.xmlFields)).digest('hex');
      const occurrence = occurrences.get(fingerprint) || 0;
      occurrences.set(fingerprint, occurrence + 1);
      return { ...trade, id: `${regionCode}-${month}-${fingerprint}-${occurrence}` };
    }));
    if (received === total) break;
    if (page >= 100 || !parsed.rawCount) throw new AppError('UPSTREAM_INCOMPLETE');
  }
  return all;
}
