export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requirePlatformAuth } from '@/lib/auth';
import { audit, getIp } from '@/lib/audit';
import { Tenant, Subscription, Plan, User, Product, Sale } from '@/models';

export async function GET(req, { params }) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  const { id } = params;
  const tenant = await Tenant.findById(id).lean();
  if (!tenant) return NextResponse.json({ error: 'Tenant not found' }, { status: 404 });
  const subscription = await Subscription.findOne({ tenant_id: id }).sort({ created_at: -1 }).lean();
  let subWithPlan = null;
  if (subscription) {
    const plan = await Plan.findById(subscription.plan_id).lean();
    subWithPlan = { ...subscription, plan_name: plan?.name, plan_code: plan?.code };
  }
  const [users, products, sales, revAgg] = await Promise.all([
    User.countDocuments({ tenant_id: id }),
    Product.countDocuments({ tenant_id: id }),
    Sale.countDocuments({ tenant_id: id }),
    Sale.aggregate([{ $match: { tenant_id: id } }, { $group: { _id: null, total: { $sum: '$total_amount' } } }]),
  ]);
  return NextResponse.json({ ...tenant, id: tenant._id, subscription: subWithPlan, stats: { users, products, sales, revenue: revAgg[0]?.total || 0 } });
}

export async function PATCH(req, { params }) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  const body = await req.json();
  const allowed = ['status','name','owner_email','owner_name','owner_phone','plan_id','trial_ends_at','currency','notes'];
  const update = {};
  for (const key of allowed) if (body[key] !== undefined) update[key] = body[key];
  if (!Object.keys(update).length) return NextResponse.json({ error: 'No valid fields' }, { status: 400 });
  const tenant = await Tenant.findByIdAndUpdate(params.id, update, { new: true }).lean();
  if (!tenant) return NextResponse.json({ error: 'Tenant not found' }, { status: 404 });
  await audit(a.admin, 'tenant.update', 'tenant', params.id, { tenant_id: params.id, fields: body }, getIp(req));
  return NextResponse.json({ ...tenant, id: tenant._id });
}
