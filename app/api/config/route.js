import { getPublicConfig } from '../../../lib/server/trades.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json(getPublicConfig(), { headers: { 'Cache-Control': 'no-store' } });
}
