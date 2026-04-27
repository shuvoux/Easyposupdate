export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requirePlatformAuth } from '@/lib/auth';
import { audit, getIp } from '@/lib/audit';
import { Coupon } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  const rows = await Coupon.find({}).sort({ created_at: -1 }).lean();
  return NextResponse.json(rows.map(c => ({ ...c, id: c._id })));
}

export async function POST(req) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  const body = await req.json();
  const { code, description, discount_type, discount_value, max_redemptions, applicable_plan_id, expires_at, is_active } = body || {};
  if (!code || !discount_type || discount_value == null) {
    return NextResponse.json({ error: 'code, discount_type and discount_value are required' }, { status: 400 });
  }
  if (!['percent','fixed','free_days'].includes(discount_type)) {
    return NextResponse.json({ error: 'Invalid discount_type' }, { status: 400 });
  }
  try {
    const c = await Coupon.create({
      code: String(code).trim(),
      description: description || null,
      discount_type,
      discount_value: Number(discount_value),
      max_redemptions: max_redemptions || null,
      applicable_plan_id: applicable_plan_id || null,
      expires_at: expires_at ? new Date(expires_at) : null,
      is_active: is_active !== false,
      created_by: a.admin.id,
    });
    await audit(a.admin, 'coupon.create', 'coupon', c._id, { code }, getIp(req));
    return NextResponse.json({ ...c.toObject(), id: c._id }, { status: 201 });
  } catch (err) {
    if (err.code === 11000) return NextResponse.json({ error: 'Coupon code already exists' }, { status: 409 });
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
