import Link from 'next/link';

export default function NotFound() {
  return <main className="empty-state"><h1>페이지를 찾을 수 없어요.</h1><p>주소를 확인하거나 홈으로 이동해 주세요.</p><Link className="primary-button" href="/">실거래가 홈으로</Link></main>;
}
