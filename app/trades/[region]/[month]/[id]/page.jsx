import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTradeDetail } from '../../../../../lib/server/trade-detail.mjs';
import { AppError } from '../../../../../lib/server/errors.mjs';
import { money } from '../../../../../lib/shared/trades.mjs';
import { molitFieldLabel } from '../../../../../lib/shared/molit-fields.mjs';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = { title: '거래 상세 · 집결' };

export default async function TradeDetailPage({ params }) {
  let result, failure;
  try { result = await getTradeDetail(await params); }
  catch (error) { failure = new AppError(error?.code); }
  if (failure && ['TRADE_NOT_FOUND', 'INVALID_QUERY', 'INVALID_PERIOD'].includes(failure.code)) notFound();
  const trade = result?.trade;
  return <div className="trade-detail-shell">
    <header className="trade-detail-header"><Link href="/" className="detail-brand">⌂ 집결 <small>ZIPGYEOL</small></Link><Link id="back-to-list" href="/" className="outline-button">← 실거래 목록</Link></header>
    <main className="trade-detail-main">
      <div className="eyebrow">TRANSACTION DETAIL</div>
      <h1>선택한 거래 상세</h1>
      {failure ? <div className="error-banner" id="detail-error" role="alert" data-error-code={failure.code}><strong>거래 상세를 불러오지 못했어요</strong>{failure.message}</div> : <>
        <div className={`data-notice ${result.mode === 'live' ? 'live-notice' : ''}`} role="status"><span className="notice-icon">i</span><p>{result.mode === 'demo' ? '가상 예시 거래입니다. 아래 필드도 예시 데이터이며 실제 XML 응답이 아닙니다.' : '국토교통부에서 받은 선택 거래의 XML item 필드입니다. 신고·정정에 따라 달라질 수 있습니다.'}</p></div>
        <section className="trade-detail-summary" aria-label="선택 거래 요약"><div><h2 id="detail-trade-name">{trade.name}</h2><p>{trade.region} {trade.dong} {trade.jibun}</p><p>{trade.date} · {trade.area.toFixed(2)}㎡ · {trade.floor === null ? '층 미공개' : `${trade.floor}층`}</p></div><strong id="detail-trade-price">{money(trade.price)}</strong></section>
        <section className="xml-panel" aria-labelledby="xml-fields-title"><div className="xml-panel-heading"><h2 id="xml-fields-title">XML 전체 필드</h2><span id="xml-field-count">{trade.xmlFields.length}개 항목</span></div>
          <p className="xml-fields-note">공식 Swagger 설명의 한글 라벨과 원본 키를 함께 표시합니다. 빈 값·반복 필드도 포함하며, 명세에 없는 필드는 ‘추가 항목’으로 표시합니다. 중첩 항목은 /, 속성은 @로 구분합니다. 거래금액 원본 단위는 만원이며 인증정보는 숨깁니다.</p>
          <dl className="xml-fields" id="xml-fields">{trade.xmlFields.map(({ key, value }, index) => <div className="xml-field" data-xml-key={key} key={index}><dt><span className="xml-field-label">{molitFieldLabel(key)}</span><code className="xml-field-key">{key}</code></dt><dd>{value === '' ? <span className="xml-empty">빈 값</span> : <><span className="xml-value">{value}</span>{!value.trim() && <span className="xml-empty">공백 {value.length}자</span>}</>}</dd></div>)}</dl>
        </section>
      </>}
    </main>
  </div>;
}
