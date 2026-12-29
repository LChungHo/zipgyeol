'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { csvCell, filterTrades, money, monthly, summary, tradeDetailHref } from '../lib/shared/trades.mjs';
import PriceChart from './price-chart.jsx';
import Modal from './modal.jsx';

const count = value => Number(value).toLocaleString('ko-KR');
const formatMonth = value => `${value.slice(0, 4)}.${value.slice(4)}`;
const FAVORITES_KEY = 'zipgyeol-favorites';
const PAGE_SIZE = 8;
const SOURCE_URL = 'https://www.data.go.kr/data/15126468/openapi.do';
const ERROR_TITLES = {
  INVALID_QUERY: '조회 조건 오류', INVALID_PERIOD: '조회 기간 오류',
  UPSTREAM_PARAMETER_ERROR: '조회 파라미터 오류', UPSTREAM_AUTH_FAILED: '실거래가 API 인증 오류',
  UPSTREAM_EMPTY_RESPONSE: '서버의 빈 응답', NOT_CONFIGURED: '데이터 연결 점검 중',
};

function StatCard({ title, value, unit, children, icon }) {
  return <article className="stat-card"><div className="stat-top">{title}<span className="stat-icon" aria-hidden="true">{icon}</span></div><div className="stat-value">{value}<small>{unit}</small></div><div className="stat-foot">{children}</div></article>;
}

export default function Dashboard({ initialConfig, initialMonth, currentMonth }) {
  const [regions, setRegions] = useState(initialConfig.regions);
  const [region, setRegion] = useState('11200');
  const [province, setProvince] = useState('11');
  const [city, setCity] = useState('11200');
  const [dong, setDong] = useState('');
  const [end, setEnd] = useState(initialMonth);
  const [period, setPeriod] = useState('6');
  const [query, setQuery] = useState('');
  const [area, setArea] = useState('');
  const [price, setPrice] = useState('');
  const [sort, setSort] = useState('latest');
  const [favorites, setFavorites] = useState([]);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ mode: initialConfig.mode, trades: [], months: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);
  const router = useRouter();
  const [customRegion, setCustomRegion] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const toastTimer = useRef(null);
  const transactions = useRef(null);

  function toast(message) {
    setToastMessage(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMessage(''), 3200);
  }
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]');
      if (Array.isArray(stored)) setFavorites(stored.filter(value => typeof value === 'string'));
    } catch { /* 저장소를 쓸 수 없어도 조회 기능은 유지합니다. */ }
    setStorageReady(true);
    return () => clearTimeout(toastTimer.current);
  }, []);
  useEffect(() => {
    if (!storageReady) return;
    try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites)); }
    catch { toast('이번 실행 동안 관심 단지를 기억해요. 브라우저 저장소를 사용할 수 없습니다.'); }
  }, [favorites, storageReady]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true); setError(''); setErrorCode(''); setPage(1);
    setData(previous => ({ mode: previous.mode, trades: [], months: [] }));
    async function load() {
      try {
        const response = await fetch(`/api/trades?${new URLSearchParams({ region, end, months: period })}`, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(180000)]) });
        const body = await response.json();
        if (!response.ok) throw Object.assign(new Error(body.error || '자료를 불러오지 못했습니다.'), { code: body.code });
        if (active) setData(body);
      } catch (failure) {
        if (!active) return;
        setErrorCode(failure.code || '');
        setError(failure.name === 'TimeoutError' ? '조회 시간이 오래 걸리고 있어요. 기간을 줄여 다시 조회해 주세요.' : failure.message === 'Failed to fetch' ? '앱 서버에 연결할 수 없어요. 잠시 후 다시 조회해 주세요.' : failure.message);
      } finally { if (active) setLoading(false); }
    }
    load();
    return () => { active = false; controller.abort(); };
  }, [region, end, period, refresh]);

  const mode = data.mode;
  useEffect(() => { document.body.classList.toggle('live', mode === 'live'); return () => document.body.classList.remove('live'); }, [mode]);
  const selectedRegion = regions.find(item => item.code === region);
  const regionLabel = selectedRegion?.name || `지역코드 ${region}`;
  const provinces = [...new Map(regions.map(item => [item.provinceCode, { code: item.provinceCode, name: item.provinceName }])).values()];
  const cityOptions = [...new Map(regions.filter(item => item.provinceCode === province).map(item => [item.cityCode, { code: item.cityCode, name: item.cityName }])).values()];
  const districtOptions = regions.filter(item => item.provinceCode === province && item.cityCode === city);
  const dongOptions = [...new Set([...(selectedRegion?.dongs || []), ...data.trades.filter(trade => trade.regionCode === region).map(trade => trade.dong).filter(Boolean)])];
  const errorTitle = ERROR_TITLES[errorCode] || '거래 자료를 조회하지 못했어요';
  const filters = useMemo(() => ({ query, dong, area, price, favoritesOnly }), [query, dong, area, price, favoritesOnly]);
  const filtered = useMemo(() => {
    const rows = filterTrades(data.trades, filters, favorites);
    return rows.sort((a, b) => sort === 'highest' ? b.price - a.price : sort === 'lowest' ? a.price - b.price : sort === 'area' ? b.area - a.area : b.date.localeCompare(a.date) || b.price - a.price);
  }, [data.trades, filters, favorites, sort]);
  const stats = summary(filtered);
  const latest = [...monthly(filtered, data.months)].reverse().find(point => point.count);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const start = (currentPage - 1) * PAGE_SIZE;
  const rows = filtered.slice(start, start + PAGE_SIZE);
  const pageNumbers = [...new Set([1, currentPage - 1, currentPage, currentPage + 1, pages])].filter(value => value > 0 && value <= pages).sort((a, b) => a - b);
  function resetFilters() { setQuery(''); setDong(''); setArea(''); setPrice(''); setPage(1); }
  function selectProvince(code) {
    setProvince(code);
    const first = regions.find(item => item.provinceCode === code);
    if (first) { setCity(first.cityCode); setRegion(first.code); }
    setDong(''); setPage(1);
  }
  function selectCity(code) {
    setCity(code);
    const first = regions.find(item => item.provinceCode === province && item.cityCode === code);
    if (first) setRegion(first.code);
    setDong(''); setPage(1);
  }
  function selectRegion(code) {
    setRegion(code); setDong(''); setPage(1);
  }
  function applyCustomRegion(event) {
    event.preventDefault();
    if (!/^\d{5}$/.test(customRegion)) return;
    const known = regions.find(item => item.code === customRegion);
    const provinceCode = known?.provinceCode || customRegion.slice(0, 2);
    if (!known) setRegions(previous => [...previous, { code: customRegion, name: `지역코드 ${customRegion}`, provinceCode, provinceName: previous.find(item => item.provinceCode === provinceCode)?.provinceName || `직접 입력 (${provinceCode})`, districtName: customRegion, cityCode: customRegion, cityName: `지역코드 ${customRegion}`, wardName: '전체', dongs: [] }]);
    setProvince(provinceCode); setCity(known?.cityCode || customRegion); selectRegion(customRegion); setHelpOpen(false);
  }
  function setFilter(setter, value) { setter(value); setPage(1); }
  function toggleFavorite(id) {
    const exists = favorites.includes(id);
    setFavorites(previous => exists ? previous.filter(value => value !== id) : [...previous, id]);
    toast(exists ? '관심 단지에서 해제했어요.' : '관심 단지에 담았어요. ♡');
  }
  function exportCsv() {
    const header = ['데이터 구분', '아파트', '지역', '동', '지번', '계약일', '전용면적(㎡)', '층', '거래금액(만원)', '거래유형'];
    const records = filtered.map(trade => [mode === 'demo' ? '가상 예시' : '국토교통부 신고 자료', trade.name, trade.region, trade.dong, trade.jibun, trade.date, trade.area, trade.floor, trade.price, trade.tradeType]);
    const blob = new Blob(['\uFEFF', [header, ...records].map(record => record.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = `집결_${mode === 'demo' ? '가상예시_' : ''}${regionLabel}_${end}.csv`;
    document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`${filtered.length}건의 거래를 CSV로 저장했어요.`);
  }

  return <>
    <aside className="sidebar">
      <a className="brand" href="/" aria-label="집결 홈"><span className="brand-mark">⌂</span><span>집결<span className="brand-en">ZIPGYEOL</span></span></a>
      <div className="nav-caption">MY REAL ESTATE</div>
      <nav aria-label="주 메뉴"><button className={`nav-item ${!favoritesOnly ? 'active' : ''}`} id="nav-explore" aria-pressed={!favoritesOnly} onClick={() => setFilter(setFavoritesOnly, false)}><span aria-hidden="true">▦</span> 실거래가 탐색 <span className="nav-arrow">↗</span></button><button className={`nav-item ${favoritesOnly ? 'active' : ''}`} id="nav-favorites" aria-pressed={favoritesOnly} onClick={() => setFilter(setFavoritesOnly, true)}><span aria-hidden="true">♡</span> 관심 단지 <span className="nav-count" id="favorite-count">{favorites.length}</span></button></nav>
      <div className="sidebar-card"><span className="mini-house" aria-hidden="true">⌂</span><strong>좋은 집을 찾는<br />나만의 기준.</strong><p>한 번의 거래보다<br />꾸준한 흐름을 살펴보세요.</p><button id="sidebar-help" onClick={() => setHelpOpen(true)}>데이터 이용 안내 <span>↗</span></button></div>
      <div className="sidebar-bottom"><span className="avatar">집</span><div>나의 부동산 노트<small>차곡차곡 모으는 우리 동네</small></div></div>
    </aside>
    <div className="app-shell">
      <header className="topbar"><div className="breadcrumb">부동산 인사이트 <span>/</span> <strong id="breadcrumb-current">{favoritesOnly ? '관심 단지' : '실거래가 탐색'}</strong></div><button className="help-button" id="connection-help" onClick={() => setHelpOpen(true)}><span className="status-dot" /><span id="connection-label">{mode === 'demo' ? '가상 예시 데이터' : mode === 'live' ? '실제 자료 조회 모드' : '데이터 연결 점검'}</span><span aria-hidden="true">↗</span></button></header>
      <main>
        <section className="page-heading"><div><div className="eyebrow">A CLEARER VIEW OF HOME</div><h1>우리 동네, 얼마에 거래됐을까<span>?</span></h1><p>전국 시·군·구의 아파트 실거래 내역과 가격 흐름을 살펴보세요.</p></div><div className="heading-note"><span>집을 보는 새로운 시선</span><strong>숫자로 발견하는 가능성 ↗</strong></div></section>
        <div className={`data-notice ${mode === 'live' ? 'live-notice' : ''}`} id="data-notice" role="status"><span className="notice-icon">i</span><p>{mode === 'demo' ? <><strong>가상 예시 데이터로 둘러보고 있어요.</strong> 단지명과 가격은 실제 거래 자료가 아닙니다.</> : mode === 'live' ? <><strong>국토교통부 실거래 자료</strong> · 신고·정정에 따라 달라질 수 있어요. 해제 거래는 제외했어요.</> : <><strong>데이터 연결을 점검하고 있어요.</strong> 잠시 후 다시 조회해 주세요.</>}</p><button id="notice-help" onClick={() => setHelpOpen(true)}>이용 안내 ↗</button></div>
        <form className="search-panel" id="search-form" onSubmit={event => { event.preventDefault(); setRefresh(previous => previous + 1); }}>
          <div className="location-fields">
            <label className="region-field"><span>시·도</span><select id="province" aria-label="조회 시·도" value={province} onChange={event => selectProvince(event.target.value)}>{provinces.map(item => <option value={item.code} key={item.code}>{item.name}</option>)}</select></label>
            <label className="region-field"><span>시·군·구 / 도시</span><select id="city" aria-label="조회 시·군·구 또는 도시" value={city} onChange={event => selectCity(event.target.value)}>{cityOptions.map(item => <option value={item.code} key={item.code}>{item.name}</option>)}</select></label>
            <label className="region-field"><span>일반구</span><select id="region" aria-label="조회 일반구" value={region} disabled={districtOptions.every(item => item.wardName === '전체')} onChange={event => selectRegion(event.target.value)}>{districtOptions.map(item => <option value={item.code} key={item.code}>{item.wardName}</option>)}</select></label>
            <label className="region-field"><span>읍·면·동</span><select id="dong" aria-label="조회 읍·면·동" value={dong} onChange={event => setFilter(setDong, event.target.value)}><option value="">전체 읍·면·동</option>{dongOptions.map(name => <option value={name} key={name}>{name}</option>)}</select></label>
          </div>
          <p className="region-hint">‘전체 읍·면·동’은 선택한 조회 지역의 모든 동 거래를 보여줍니다. 지역 목록은 법정동 기준이며 거래가 없는 곳도 포함합니다.</p>
          <div className="search-main"><label className="query-field"><span>단지명 · 동 이름</span><div><span className="search-icon" aria-hidden="true">⌕</span><input id="query" value={query} onChange={event => setFilter(setQuery, event.target.value)} placeholder="관심 있는 아파트를 검색하세요" autoComplete="off" /></div></label><button className="primary-button" type="submit" disabled={loading}>{loading ? '조회 중…' : <><span aria-hidden="true">⌕</span> 실거래가 조회</>}</button></div>
          <div className="filter-line"><label><span>기준월</span><input id="end-month" type="month" required min="2006-01" max={currentMonth} value={end} onChange={event => { const value = event.target.value; if (/^\d{4}-\d{2}$/.test(value)) setEnd(value); }} /></label><label><span>조회 기간</span><select id="months" value={period} onChange={event => setPeriod(event.target.value)}><option value="3">최근 3개월</option><option value="6">최근 6개월</option><option value="12">최근 12개월</option><option value="1">1개월</option></select></label><label><span>전용면적</span><select id="area" value={area} onChange={event => setFilter(setArea, event.target.value)}><option value="">전체 면적</option><option value="small">60㎡ 이하</option><option value="medium">60㎡ 초과 ~ 85㎡</option><option value="large">85㎡ 초과</option></select></label><label><span>거래금액</span><select id="price" value={price} onChange={event => setFilter(setPrice, event.target.value)}><option value="">전체 가격</option><option value="100000">10억 이하</option><option value="150000">15억 이하</option><option value="200000">20억 이하</option><option value="300000">30억 이하</option></select></label><button className="reset-button" id="reset-filters" type="button" onClick={resetFilters}>↺ <span>초기화</span></button></div>
        </form>
        <div id="error-banner" className="error-banner" role="alert" data-error-code={errorCode} hidden={!error}>{error && <><strong>{errorTitle}</strong> {error}</>}</div>
        <div className="section-heading"><h2 id="region-title">{regionLabel}{dong ? ` ${dong}` : ''} <span>{favoritesOnly ? '관심 단지 모아보기' : '거래 한눈에 보기'}</span></h2><span className="muted" id="period-label">{data.months.length ? `${formatMonth(data.months[0])} — ${formatMonth(data.months.at(-1))}` : ''}</span></div>
        <section className="stat-grid" aria-label="조회 결과 요약" id="stats">
          <StatCard title="평균 거래금액" value={money(stats.average)} icon="↗">선택한 조건의 <b>실거래 평균</b></StatCard><StatCard title="총 거래량" value={count(stats.count)} unit="건" icon="▥">총 <b>{stats.complexes}개 단지</b>에서 거래</StatCard><StatCard title="최고 거래금액" value={money(stats.max)} icon="⌃">조회 기간 내 가장 높은 거래</StatCard><StatCard title="최저 거래금액" value={money(stats.min)} icon="⌄">조회 기간 내 가장 낮은 거래</StatCard>
        </section>
        <section className="insight-grid">
          <article className="panel trend-panel"><div className="panel-heading"><div><div className="eyebrow">PRICE TREND</div><h2>가격의 흐름을 읽어보세요</h2></div><span className="chart-legend"><i /> 월별 평균 거래가</span></div><div className="chart-summary"><strong id="trend-value">{money(latest?.average ?? null)}</strong><span id="trend-caption">{latest ? `${Number(latest.month.slice(4))}월 평균 · ${latest.count}건의 거래` : '선택한 조건의 월별 평균 거래가'}</span></div><div id="chart" aria-label="월별 평균 거래가 차트"><PriceChart trades={filtered} months={data.months} /></div><p className="chart-footnote">전용면적·단지 구성이 달라지면 평균도 달라져요. 거래가 없는 달은 선을 연결하지 않아요.</p></article>
          <article className="spotlight"><div className="spotlight-top"><span className="eyebrow">NEIGHBORHOOD PICK</span><span aria-hidden="true">↗</span></div><h2>숫자 너머,<br />우리 동네의 발견.</h2><p>마음에 드는 단지의 ♡를 눌러<br />관심 목록에 차곡차곡 모아보세요.</p><div className="city-scene" aria-hidden="true"><div className="sun" /><div className="building b1"><i /><i /><i /><i /></div><div className="building b2"><i /><i /><i /><i /><i /><i /></div><div className="building b3"><i /><i /><i /><i /></div><div className="tree t1" /><div className="tree t2" /><div className="ground" /></div><button id="show-favorites" onClick={() => { setFilter(setFavoritesOnly, true); transactions.current.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' }); }}>내 관심 단지 보러 가기 <span>→</span></button></article>
        </section>
        <section className="transactions" ref={transactions} aria-labelledby="transactions-title"><div className="section-heading table-heading"><div><h2 id="transactions-title">{favoritesOnly ? '관심 단지 거래 내역' : '실거래 내역'} <span className="result-count" id="result-count">{count(stats.count)}건</span></h2><p>거래를 선택하면 해당 거래의 XML 전체 필드를 볼 수 있어요.</p></div><div className="table-actions"><label className="sr-only" htmlFor="sort">거래 정렬</label><select id="sort" value={sort} onChange={event => setFilter(setSort, event.target.value)}><option value="latest">최신 계약순</option><option value="highest">높은 가격순</option><option value="lowest">낮은 가격순</option><option value="area">넓은 면적순</option></select><button id="export-csv" className="outline-button" disabled={!filtered.length || loading} onClick={exportCsv}>↓ <span>CSV 저장</span></button></div></div>
          <div className="table-wrap" aria-busy={loading}><table><thead><tr><th scope="col"><span className="sr-only">관심</span>♡</th><th scope="col">아파트 / 위치</th><th scope="col">계약일</th><th scope="col">전용면적</th><th scope="col">층</th><th scope="col" className="align-right">거래금액</th><th scope="col">거래유형</th><th scope="col"><span className="sr-only">상세 보기</span></th></tr></thead><tbody id="trade-rows">{!loading && rows.map(trade => <tr key={trade.id} className="trade-row" onClick={event => { if (!event.target.closest('a,button,input,select') && !event.ctrlKey && !event.metaKey) router.push(tradeDetailHref(trade)); }}><td><button className={`favorite-button ${favorites.includes(trade.aptId) ? 'selected' : ''}`} data-favorite={trade.aptId} aria-label={`${trade.name} 관심 단지 ${favorites.includes(trade.aptId) ? '해제' : '등록'}`} aria-pressed={favorites.includes(trade.aptId)} onClick={() => toggleFavorite(trade.aptId)}>{favorites.includes(trade.aptId) ? '♥' : '♡'}</button></td><td className="apt-cell"><Link data-detail={trade.id} href={tradeDetailHref(trade)} prefetch={false}><span className="apt-name">{trade.name}</span><span className="apt-address">{trade.region} {trade.dong} {trade.jibun}</span></Link></td><td>{trade.date.replaceAll('-', '.')}</td><td>{trade.area.toFixed(2)}㎡</td><td>{trade.floor === null ? '미공개' : `${trade.floor}층`}</td><td className="price-cell">{money(trade.price)}</td><td><span className={`trade-tag ${trade.tradeType === '직거래' ? 'direct' : ''}`}>{trade.tradeType}</span></td><td><Link className="detail-button" data-detail={trade.id} aria-label={`${trade.name} ${trade.date} 거래 상세 보기`} href={tradeDetailHref(trade)} prefetch={false}>↗</Link></td></tr>)}</tbody></table>
            <div className="empty-state" id="empty-state" hidden={loading || Boolean(error) || filtered.length > 0}><span>⌕</span><h3>{favoritesOnly ? '선택한 지역·기간에 관심 단지 거래가 없어요' : '조건에 맞는 거래가 없어요'}</h3><p>{favoritesOnly ? '관심 단지를 등록하거나 지역·기간을 바꿔보세요.' : '검색어나 면적·가격 조건을 바꿔보세요.'}</p><button className="outline-button" id="empty-reset" onClick={() => { resetFilters(); setFavoritesOnly(false); }}>검색 조건 초기화</button></div>
            <div className="loading-state" id="loading-state" hidden={!loading} role="status"><span className="spinner" /> 거래 내역을 불러오고 있어요…</div>
            {error && <div className="empty-state"><h3>{errorTitle}</h3><p>위 안내를 확인한 뒤 다시 시도해 주세요.</p><button className="outline-button" onClick={() => setRefresh(previous => previous + 1)}>다시 조회</button></div>}
          </div>
          <div className="table-footer"><span id="page-info" className="muted">{filtered.length ? `전체 ${count(filtered.length)}건 중 ${start + 1}–${Math.min(start + PAGE_SIZE, filtered.length)}건` : '표시할 거래가 없습니다.'}</span><nav className="pagination" id="pagination" aria-label="거래 내역 페이지"><button disabled={currentPage === 1 || loading} aria-label="이전 페이지" onClick={() => setPage(currentPage - 1)}>‹</button>{pageNumbers.map((number, index) => <span key={number}>{index > 0 && number > pageNumbers[index - 1] + 1 && <span>…</span>}<button className={number === currentPage ? 'active' : ''} aria-current={number === currentPage ? 'page' : undefined} aria-label={`${number}페이지`} onClick={() => setPage(number)}>{number}</button></span>)}<button disabled={currentPage === pages || loading} aria-label="다음 페이지" onClick={() => setPage(currentPage + 1)}>›</button></nav></div>
        </section>
        <footer className="page-footer"><span className="footer-brand">집결 <span>·</span> 집에 대한 결정을, 더 명확하게.</span><span>해제 거래는 통계 및 목록에서 제외합니다. <a href={SOURCE_URL} target="_blank" rel="noreferrer">공공데이터 출처 ↗</a> <a href="https://www.code.go.kr/stdcode/regCodeL.do" target="_blank" rel="noreferrer">지역코드 출처 ↗</a></span></footer>
      </main>
    </div>
    <Modal id="help-dialog" open={helpOpen} onClose={() => setHelpOpen(false)} eyebrow="DATA CONNECTION" titleId="help-title"><h2 id="help-title">실거래 자료 이용 안내</h2><p>{mode === 'demo' ? '지금은 가상 단지와 가상 거래금액으로 앱을 체험합니다. 예시 데이터는 실제 시세가 아닙니다.' : '국토교통부에 신고된 아파트 매매 자료를 서버에서 조회합니다. 인증키는 운영자가 서버에서만 관리합니다.'}</p><div className="dialog-note">신고·해제·정정에 따라 결과가 달라질 수 있습니다. 해제 거래는 목록·통계에서 제외하며, 월평균은 선택한 거래들의 단순 평균입니다. 자료 연결 오류가 발생하면 다시 조회하거나 운영자에게 문의해 주세요.</div><p className="small-text"><a href={SOURCE_URL} target="_blank" rel="noreferrer">국토교통부 데이터 출처 ↗</a></p><p className="small-text">전국 지역을 시·도와 시·군·구로 선택할 수 있어요. 개편 전 코드나 목록에 없는 코드는 아래에 법정동코드 앞 5자리를 입력하세요.</p><form id="custom-region-form" className="custom-region-form" onSubmit={applyCustomRegion}><label className="sr-only" htmlFor="custom-region">시군구 지역코드</label><input id="custom-region" inputMode="numeric" pattern="[0-9]{5}" maxLength={5} placeholder="예: 11110 (종로구)" required value={customRegion} onChange={event => setCustomRegion(event.target.value)} /><button className="primary-button" type="submit">지역 적용</button></form></Modal>
    <div id="toast" role="status" hidden={!toastMessage}>{toastMessage}</div>
  </>;
}
