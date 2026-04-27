export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requirePlatformAuth } from '@/lib/auth';
import { audit, getIp } from '@/lib/audit';
import { PaymentGateway } from '@/models';

export async function PATCH(req, { params }) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  const body = await req.json();
  const { display_name, credentials, mode, supported_currencies, is_active, is_default } = body || {};
  if (is_default) await PaymentGateway.updateMany({}, { is_default: false });
  const update = {};
  if (display_name !== undefined) update.display_name = display_name;
  if (credentials !== undefined) update.credentials = credentials;
  if (mode !== undefined) update.mode = mode;
  if (supported_currencies !== undefined) update.supported_currencies = supported_currencies;
  if (is_active !== undefined) update.is_active = !!is_active;
  if (is_default !== undefined) update.is_default = !!is_default;
  if (!Object.keys(update).length) return NextResponse.json({ error: 'No fields' }, { status: 400 });
  const g = await PaymentGateway.findByIdAndUpdate(params.id, update, { new: true }).lean();
  if (!g) return NextResponse.json({ error: 'Gateway not found' }, { status: 404 });
  await audit(a.admin, 'gateway.update', 'gateway', params.id, body, getIp(req));
  return NextResponse.json({ ...g, id: g._id });
}

export async function DELETE(req, { params }) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  await PaymentGateway.findByIdAndDelete(params.id);
  await audit(a.admin, 'gateway.delete', 'gateway', params.id, {}, getIp(req));
  return NextResponse.json({ ok: true });
}
