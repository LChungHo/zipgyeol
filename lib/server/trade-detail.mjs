import 'server-only';
import { queryTrades } from './trades.mjs';
import { AppError } from './errors.mjs';

export function getTradeDetail({ region, month, id }, service = queryTrades) {
  if (!/^\d{5}$/.test(region || '') || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month || '') || typeof id !== 'string' || !id || id.length > 1000) throw new AppError('INVALID_QUERY');
  return service(new URLSearchParams({ region, end: month, months: '1' }), { tradeId: id });
}
