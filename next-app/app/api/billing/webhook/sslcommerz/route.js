export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { getAdapter } from '@/lib/billing';
import { applyEvent } from '@/lib/billing/apply-event';

export const runtime = 'nodejs';

export async function POST(req) {
  await connectDB();
  try {
    const form = await req.formData();
    const body = {};
    for (const [k, v] of form.entries()) body[k] = v;
    const adapter = await getAdapter('sslcommerz');
    const verified = await adapter.verifyWebhook(null, null, body);
    const evt = adapter.normalizeEvent(verified);
    await applyEvent(evt, 'sslcommerz');
    return NextResponse.json({ received: true });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
