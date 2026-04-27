export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { getActiveGateways } from '@/lib/billing';

export async function GET() {
  await connectDB();
  const rows = await getActiveGateways();
  return NextResponse.json(rows.map(g => ({
    provider: g.provider,
    display_name: g.display_name,
    supported_currencies: g.supported_currencies,
    is_default: !!g.is_default,
  })));
}
