export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Subscription } from '@/models';

export async function POST(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  await Subscription.updateMany({ tenant_id: a.tenantId }, { cancel_at_period_end: true });
  return NextResponse.json({ ok: true });
}
