import { queryTrades } from '../../../lib/server/trades.mjs';
import { errorResponse } from '../../../lib/server/errors.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const result = await queryTrades(new URL(request.url).searchParams);
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return errorResponse(error); }
}
