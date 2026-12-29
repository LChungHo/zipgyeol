import 'server-only';
import { REGIONS, monthRange, demoTrades, fetchMonth } from './molit.mjs';
import { AppError } from './errors.mjs';

// 실행 시 읽습니다. Next.js env 설정 또는 브라우저 props에 비밀값을 복사하지 않습니다.
function runtimeSettings() {
  const key = process.env.MOLIT_API_KEY?.trim();
  if (key) return { mode: 'live', key };
  if (process.env.DEMO_MODE === 'true' || process.env.NODE_ENV !== 'production') return { mode: 'demo' };
  return { mode: 'unavailable' };
}

export function getPublicConfig() {
  return { mode: runtimeSettings().mode, regions: REGIONS.map(({ code, name, provinceCode, provinceName, districtName, cityCode, cityName, wardName, dongs }) => ({ code, name, provinceCode, provinceName, districtName, cityCode, cityName, wardName, dongs })) };
}

export function validateQuery(params, now = new Date()) {
  const allowed = new Set(['region', 'end', 'months']);
  for (const name of params.keys()) if (!allowed.has(name) || params.getAll(name).length !== 1) throw new AppError('INVALID_QUERY');
  const region = params.get('region') || '11200';
  const end = params.get('end') || '';
  const count = Number(params.get('months') || 6);
  if (!/^\d{5}$/.test(region)) throw new AppError('INVALID_QUERY');
  let months;
  try { months = monthRange(end, count); } catch { throw new AppError('INVALID_QUERY'); }
  if (months[0] < '200601' || end > now.toISOString().slice(0, 7)) throw new AppError('INVALID_PERIOD');
  return { region, months };
}

export function createTradeService({ settings = runtimeSettings, fetcher = fetch, now = () => new Date() } = {}) {
  const cache = new Map(), inflight = new Map(), queue = [];
  let active = 0;
  async function slot(operation) {
    if (active >= 3) {
      if (queue.length >= 30) throw new AppError('BUSY');
      await new Promise(resolve => queue.push(resolve));
    } else active++;
    try { return await operation(); }
    finally { const next = queue.shift(); if (next) next(); else active--; }
  }
  async function monthTrades(region, month, key) {
    const id = `${region}-${month}`;
    const cached = cache.get(id);
    if (cached && now().getTime() - cached.time < 600000) return cached;
    if (inflight.has(id)) return inflight.get(id);
    const promise = slot(async () => {
      const trades = await fetchMonth({ regionCode: region, month, key, fetcher });
      const entry = { time: now().getTime(), trades };
      if (cache.size >= 120) cache.delete(cache.keys().next().value);
      cache.set(id, entry);
      return entry;
    }).finally(() => inflight.delete(id));
    inflight.set(id, promise);
    return promise;
  }
  function result(mode, months, trades, fetchedAt, tradeId, key) {
    if (tradeId !== undefined) {
      if (typeof tradeId !== 'string' || !tradeId || tradeId.length > 1000) throw new AppError('INVALID_QUERY');
      const trade = trades.find(trade => trade.id === tradeId);
      if (!trade) throw new AppError('TRADE_NOT_FOUND');
      const hideSecret = value => key ? [key, encodeURIComponent(key)].reduce((text, secret) => text.replaceAll(secret, '[인증정보 숨김]'), value) : value;
      return { mode, trade: { ...trade, xmlFields: trade.xmlFields.map(({ key: name, value }) => ({ key: hideSecret(name), value: hideSecret(value) })) }, fetchedAt };
    }
    return { mode, status: trades.length ? 'success' : 'empty', months, trades: trades.map(({ xmlFields, ...trade }) => trade), fetchedAt };
  }
  return async (params, { tradeId } = {}) => {
    const { region, months } = validateQuery(params, now());
    const configuration = settings();
    if (configuration.mode === 'unavailable' || (configuration.mode === 'live' && !configuration.key)) throw new AppError('NOT_CONFIGURED');
    if (configuration.mode === 'demo') {
      const trades = demoTrades(region, months).filter(trade => !trade.cancelled);
      return result('demo', months, trades, now().toISOString(), tradeId);
    }
    try {
      const entries = [];
      for (let index = 0; index < months.length; index += 3) entries.push(...await Promise.all(months.slice(index, index + 3).map(month => monthTrades(region, month, configuration.key))));
      const trades = entries.flatMap(entry => entry.trades).filter(trade => !trade.cancelled);
      return result('live', months, trades, new Date(Math.min(...entries.map(entry => entry.time))).toISOString(), tradeId, configuration.key);
    } catch (error) { throw new AppError(error?.code); }
  };
}

// 같은 Node 프로세스의 Route Handler 간에 캐시와 대기열을 공유합니다.
const serviceId = Symbol.for('zipgyeol.trade-service');
export const queryTrades = globalThis[serviceId] ||= createTradeService();
