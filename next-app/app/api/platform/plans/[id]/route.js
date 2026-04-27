export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requirePlatformAuth } from '@/lib/auth';
import { audit, getIp } from '@/lib/audit';
import { Plan } from '@/models';

export async function PATCH(req, { params }) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  const body = await req.json();
  const allowed = ['name','description','price','currency','interval','trial_days','features','is_active','sort_order'];
  const update = {};
  for (const key of allowed) if (body[key] !== undefined) update[key] = body[key];
  if (!Object.keys(update).length) return NextResponse.json({ error: 'No fields' }, { status: 400 });
  const plan = await Plan.findByIdAndUpdate(params.id, update, { new: true }).lean();
  if (!plan) return NextResponse.json({ error: 'Plan not found' }, { status: 404 });
  await audit(a.admin, 'plan.update', 'plan', params.id, { fields: body }, getIp(req));
  return NextResponse.json({ ...plan, id: plan._id });
}
