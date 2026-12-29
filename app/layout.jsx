import './globals.css';

export const metadata = {
  title: '집결 · 아파트 실거래가',
  description: '지역과 조건으로 찾아보는 아파트 실거래가. 집결에서 거래 내역과 가격 흐름을 확인하세요.',
  icons: { icon: '/favicon.svg' },
};
export const viewport = { themeColor: '#285548', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }) {
  return <html lang="ko"><body>{children}</body></html>;
}
