export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requirePlatformAuth } from '@/lib/auth';
import { audit, getIp } from '@/lib/audit';
import { Coupon } from '@/models';

export async function PATCH(req, { params }) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  const body = await req.json();
  const allowed = ['description','discount_type','discount_value','max_redemptions','applicable_plan_id','expires_at','is_active'];
  const update = {};
  for (const key of allowed) if (body[key] !== undefined) update[key] = body[key];
  if (!Object.keys(update).length) return NextResponse.json({ error: 'No fields' }, { status: 400 });
  const c = await Coupon.findByIdAndUpdate(params.id, update, { new: true }).lean();
  if (!c) return NextResponse.json({ error: 'Coupon not found' }, { status: 404 });
  await audit(a.admin, 'coupon.update', 'coupon', params.id, body, getIp(req));
  return NextResponse.json({ ...c, id: c._id });
}

export async function DELETE(req, { params }) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  await Coupon.findByIdAndDelete(params.id);
  await audit(a.admin, 'coupon.delete', 'coupon', params.id, {}, getIp(req));
  return NextResponse.json({ ok: true });
}
