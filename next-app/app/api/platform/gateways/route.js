export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requirePlatformAuth } from '@/lib/auth';
import { audit, getIp, maskCredentials } from '@/lib/audit';
import { PaymentGateway } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  const rows = await PaymentGateway.find({}).sort({ created_at: 1 }).lean();
  return NextResponse.json(rows.map(r => ({ ...r, id: r._id, credentials: maskCredentials(r.credentials) })));
}

export async function POST(req) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  const body = await req.json();
  const { provider, display_name, credentials, mode, supported_currencies, is_active, is_default } = body || {};
  if (!provider || !display_name) return NextResponse.json({ error: 'provider and display_name required' }, { status: 400 });
  if (!['stripe','sslcommerz','bkash'].includes(provider)) return NextResponse.json({ error: 'Invalid provider' }, { status: 400 });
  if (is_default) await PaymentGateway.updateMany({}, { is_default: false });
  const g = await PaymentGateway.create({
    provider, display_name,
    credentials: credentials || {},
    mode: mode || 'sandbox',
    supported_currencies: supported_currencies || ['USD'],
    is_active: !!is_active,
    is_default: !!is_default,
  });
  await audit(a.admin, 'gateway.create', 'gateway', g._id, { provider, display_name }, getIp(req));
  return NextResponse.json({ ...g.toObject(), id: g._id }, { status: 201 });
}
