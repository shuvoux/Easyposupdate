export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requirePlatformAuth } from '@/lib/auth';
import { audit, getIp } from '@/lib/audit';
import { Tenant } from '@/models';

export async function POST(req, { params }) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  await Tenant.updateOne({ _id: params.id }, { status: 'suspended' });
  await audit(a.admin, 'tenant.suspend', 'tenant', params.id, { tenant_id: params.id }, getIp(req));
  return NextResponse.json({ ok: true });
}
