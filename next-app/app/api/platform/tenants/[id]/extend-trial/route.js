export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requirePlatformAuth } from '@/lib/auth';
import { audit, getIp } from '@/lib/audit';
import { Tenant } from '@/models';

export async function POST(req, { params }) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  const body = await req.json();
  const days = Math.max(1, parseInt(body?.days) || 7);
  const tenant = await Tenant.findById(params.id).lean();
  if (!tenant) return NextResponse.json({ error: 'Tenant not found' }, { status: 404 });
  const base = tenant.trial_ends_at && new Date(tenant.trial_ends_at) > new Date()
    ? new Date(tenant.trial_ends_at) : new Date();
  const newEnd = new Date(base.getTime() + days * 86400000);
  await Tenant.updateOne({ _id: params.id }, { trial_ends_at: newEnd, status: 'trial' });
  await audit(a.admin, 'tenant.extend_trial', 'tenant', params.id, { tenant_id: params.id, days, new_end: newEnd.toISOString() }, getIp(req));
  return NextResponse.json({ ok: true, trial_ends_at: newEnd.toISOString() });
}
