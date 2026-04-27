export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requirePlatformAuth } from '@/lib/auth';
import { Tenant, Plan, User } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  const { searchParams } = new URL(req.url);
  const search = String(searchParams.get('search') || '').trim();
  const status = String(searchParams.get('status') || '').trim();
  const page = Math.max(1, parseInt(searchParams.get('page') || '1'));
  const limit = Math.min(100, parseInt(searchParams.get('limit') || '25'));

  const filter = {};
  if (search) {
    const re = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: re }, { subdomain: re }, { owner_email: re }];
  }
  if (status) filter.status = status;

  const [total, rows, plans] = await Promise.all([
    Tenant.countDocuments(filter),
    Tenant.find(filter).sort({ created_at: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Plan.find({}).lean(),
  ]);
  const planMap = Object.fromEntries(plans.map(p => [p._id, p]));
  const userCounts = await User.aggregate([
    { $match: { tenant_id: { $in: rows.map(r => r._id) } } },
    { $group: { _id: '$tenant_id', c: { $sum: 1 } } },
  ]);
  const userCountMap = Object.fromEntries(userCounts.map(u => [u._id, u.c]));

  const data = rows.map(t => ({
    ...t,
    id: t._id,
    plan_name: planMap[t.plan_id]?.name || null,
    plan_code: planMap[t.plan_id]?.code || null,
    user_count: userCountMap[t._id] || 0,
  }));
  return NextResponse.json({ data, total, page, limit, totalPages: Math.ceil(total / limit) });
}
