export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Subscription, Plan } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const sub = await Subscription.findOne({ tenant_id: a.tenantId }).sort({ created_at: -1 }).lean();
  if (!sub) return NextResponse.json(null);
  const plan = await Plan.findById(sub.plan_id).lean();
  return NextResponse.json({
    ...sub, id: sub._id,
    plan_name: plan?.name, plan_code: plan?.code,
    plan_price: plan?.price, plan_currency: plan?.currency, plan_interval: plan?.interval,
  });
}
