export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Plan, Tenant, Coupon } from '@/models';
import { getAdapter, pickGatewayForCurrency } from '@/lib/billing';

export async function POST(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const body = await req.json() || {};
  const { plan_code, coupon_code, gateway, return_url } = body;
  if (!plan_code) return NextResponse.json({ error: 'plan_code required' }, { status: 400 });

  const plan = await Plan.findOne({ code: plan_code, is_active: true }).lean();
  if (!plan) return NextResponse.json({ error: 'Plan not found' }, { status: 404 });
  if (plan.price <= 0) return NextResponse.json({ error: 'Free plan cannot be checked out' }, { status: 400 });

  const tenant = await Tenant.findById(a.tenantId).lean();
  if (!tenant) return NextResponse.json({ error: 'Tenant not found' }, { status: 404 });

  let coupon = null;
  let amount = plan.price;
  if (coupon_code) {
    coupon = await Coupon.findOne({ code: String(coupon_code).trim().toUpperCase(), is_active: true }).lean();
    if (!coupon) return NextResponse.json({ error: 'Invalid coupon' }, { status: 400 });
    if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) return NextResponse.json({ error: 'Coupon expired' }, { status: 400 });
    if (coupon.max_redemptions && coupon.used_count >= coupon.max_redemptions) return NextResponse.json({ error: 'Coupon fully redeemed' }, { status: 400 });
    if (coupon.discount_type === 'percent') amount = Math.max(0, amount - (amount * coupon.discount_value / 100));
    else if (coupon.discount_type === 'fixed') amount = Math.max(0, amount - coupon.discount_value);
  }

  try {
    const adapter = gateway ? await getAdapter(gateway) : await pickGatewayForCurrency(plan.currency || 'USD');
    const host = req.headers.get('host');
    const proto = req.headers.get('x-forwarded-proto') || 'http';
    const origin = return_url || `${proto}://${host}`;
    const successUrl = `${origin}/billing/success?session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `${origin}/billing/cancel`;
    const session = await adapter.createCheckoutSession({ tenant, plan, coupon, amount, successUrl, cancelUrl });
    return NextResponse.json(session);
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
