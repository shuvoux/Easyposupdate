export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { getAdapter } from '@/lib/billing';
import { applyEvent } from '@/lib/billing/apply-event';

export const runtime = 'nodejs';

export async function POST(req) {
  await connectDB();
  try {
    const rawBody = await req.text();
    const adapter = await getAdapter('stripe');
    const event = await adapter.verifyWebhook(rawBody, req.headers.get('stripe-signature'));
    const evt = adapter.normalizeEvent(event);
    await applyEvent(evt, 'stripe');
    return NextResponse.json({ received: true });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
