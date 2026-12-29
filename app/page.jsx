import Dashboard from '../components/dashboard.jsx';
import { getPublicConfig } from '../lib/server/trades.mjs';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  const now = new Date();
  const currentMonth = now.toISOString().slice(0, 7);
  const previous = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return <Dashboard initialConfig={getPublicConfig()} initialMonth={previous.toISOString().slice(0, 7)} currentMonth={currentMonth} />;
}
