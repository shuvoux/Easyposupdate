export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requirePlatformAuth } from '@/lib/auth';
import { Tenant, Coupon, Subscription } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;

  const [total_tenants, trial_tenants, active_tenants, suspended_tenants, canceled_tenants, active_coupons, mrrAgg, signups] = await Promise.all([
    Tenant.countDocuments({}),
    Tenant.countDocuments({ status: 'trial' }),
    Tenant.countDocuments({ status: 'active' }),
    Tenant.countDocuments({ status: 'suspended' }),
    Tenant.countDocuments({ status: 'canceled' }),
    Coupon.countDocuments({ is_active: true }),
    Subscription.aggregate([
      { $match: { status: 'active' } },
      { $group: { _id: null, mrr: { $sum: '$amount' } } },
    ]),
    Tenant.aggregate([
      { $match: { created_at: { $gte: new Date(Date.now() - 30 * 86400000) } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$created_at' } }, count: { $sum: 1 } } },
      { $project: { _id: 0, day: '$_id', count: 1 } },
      { $sort: { day: 1 } },
    ]),
  ]);

  return NextResponse.json({
    total_tenants, trial_tenants, active_tenants, suspended_tenants, canceled_tenants, active_coupons,
    mrr: mrrAgg[0]?.mrr || 0,
    signups_last_30_days: signups,
  });
}
