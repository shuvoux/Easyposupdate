export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { getAdapter } from '@/lib/billing';
import { applyEvent } from '@/lib/billing/apply-event';

export const runtime = 'nodejs';

export async function POST(req) {
  await connectDB();
  try {
    const url = new URL(req.url);
    const query = Object.fromEntries(url.searchParams.entries());
    const body = await req.json();
    const adapter = await getAdapter('bkash');
    const verified = await adapter.verifyWebhook(null, null, body);
    const evt = adapter.normalizeEvent(verified, query);
    await applyEvent(evt, 'bkash');
    return NextResponse.json({ received: true });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
