export function money(value, full = false) {
  if (!Number.isFinite(value)) return '—';
  const rounded = Math.round(value);
  const billion = Math.floor(rounded / 10000);
  const rest = rounded % 10000;
  if (!billion) return `${rest.toLocaleString('ko-KR')}만원`;
  return `${billion}억${rest ? ` ${rest.toLocaleString('ko-KR')}만원` : full ? ' 원' : ''}`;
}
export function tradeDetailHref(trade) {
  return `/trades/${encodeURIComponent(trade.regionCode)}/${trade.date.slice(0, 7)}/${encodeURIComponent(trade.id)}`;
}
export function filterTrades(trades, filters, favorites = []) {
  const query = (filters.query || '').toLocaleLowerCase().trim();
  return trades.filter(trade => {
    if (trade.cancelled) return false;
    if (filters.dong && trade.dong !== filters.dong && !(/[읍면]$/.test(filters.dong) && trade.dong.startsWith(filters.dong))) return false;
    if (query && !`${trade.name} ${trade.dong} ${trade.region}`.toLocaleLowerCase().includes(query)) return false;
    if (filters.area === 'small' && trade.area > 60) return false;
    if (filters.area === 'medium' && (trade.area <= 60 || trade.area > 85)) return false;
    if (filters.area === 'large' && trade.area <= 85) return false;
    if (filters.price && trade.price > Number(filters.price)) return false;
    if (filters.favoritesOnly && !favorites.includes(trade.aptId)) return false;
    return true;
  });
}
export function summary(trades) {
  if (!trades.length) return { count: 0, average: null, max: null, min: null, complexes: 0 };
  const prices = trades.map(trade => trade.price);
  return { count: trades.length, average: prices.reduce((a, b) => a + b, 0) / prices.length, max: prices.reduce((a, b) => Math.max(a, b)), min: prices.reduce((a, b) => Math.min(a, b)), complexes: new Set(trades.map(trade => trade.aptId)).size };
}
export function monthly(trades, months) {
  return months.map(month => {
    const rows = trades.filter(trade => trade.date.slice(0, 7).replace('-', '') === month);
    return { month, ...summary(rows) };
  });
}
export function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text.trimStart())) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
