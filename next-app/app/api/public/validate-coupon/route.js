export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { Coupon } from '@/models';

export async function POST(req) {
  await connectDB();
  const { code } = await req.json() || {};
  if (!code) return NextResponse.json({ error: 'Coupon code required' }, { status: 400 });
  const coupon = await Coupon.findOne({ code: String(code).trim(), is_active: true }).lean();
  if (!coupon) return NextResponse.json({ valid: false, error: 'Invalid coupon' }, { status: 404 });
  if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
    return NextResponse.json({ valid: false, error: 'Coupon expired' }, { status: 400 });
  }
  if (coupon.max_redemptions && coupon.used_count >= coupon.max_redemptions) {
    return NextResponse.json({ valid: false, error: 'Coupon fully redeemed' }, { status: 400 });
  }
  return NextResponse.json({
    valid: true,
    coupon: {
      code: coupon.code,
      discount_type: coupon.discount_type,
      discount_value: coupon.discount_value,
      description: coupon.description,
    },
  });
}
