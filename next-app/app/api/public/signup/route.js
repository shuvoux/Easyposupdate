export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { connectDB } from '@/lib/mongodb';
import { signToken } from '@/lib/auth';
import { audit, getIp } from '@/lib/audit';
import { ensureSeeded } from '@/lib/seed';
import { Tenant, Plan, Coupon, User, Role, Subscription, Setting, CouponRedemption } from '@/models';
import { normalizeSubdomain, isValidSubdomain, RESERVED_SUBDOMAINS } from '@/lib/subdomain';

const ALL_PERMS = ['dashboard','pos','products','categories','brands','suppliers','sales','purchases','customers','expenses','transactions','employees','reports','settings','roles','user_access'];
const MANAGER_PERMS = ['dashboard','pos','products','categories','brands','suppliers','sales','purchases','customers','expenses','transactions','reports'];
const CASHIER_PERMS = ['dashboard','pos','sales'];

export async function POST(req) {
  await connectDB();
  await ensureSeeded();

  const body = await req.json() || {};
  const { business_name, subdomain: rawSubdomain, owner_name, owner_email, owner_phone, password, currency, coupon_code } = body;

  if (!business_name || !rawSubdomain || !owner_email || !password) {
    return NextResponse.json({ error: 'business_name, subdomain, owner_email, and password are required' }, { status: 400 });
  }
  if (password.length < 6) return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 });

  const subdomain = normalizeSubdomain(rawSubdomain);
  if (!isValidSubdomain(subdomain)) return NextResponse.json({ error: 'Invalid subdomain format' }, { status: 400 });
  if (RESERVED_SUBDOMAINS.has(subdomain)) return NextResponse.json({ error: 'That subdomain is reserved' }, { status: 400 });

  if (await Tenant.findOne({ subdomain })) return NextResponse.json({ error: 'Subdomain already taken' }, { status: 409 });

  const trialPlan = await Plan.findOne({ code: 'trial' }).lean();
  if (!trialPlan) return NextResponse.json({ error: 'Trial plan not configured' }, { status: 500 });

  let coupon = null;
  let extraDays = 0;
  if (coupon_code) {
    coupon = await Coupon.findOne({ code: coupon_code, is_active: true }).lean();
    if (!coupon) return NextResponse.json({ error: 'Invalid coupon code' }, { status: 400 });
    if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) return NextResponse.json({ error: 'Coupon expired' }, { status: 400 });
    if (coupon.max_redemptions && coupon.used_count >= coupon.max_redemptions) return NextResponse.json({ error: 'Coupon fully redeemed' }, { status: 400 });
    if (coupon.discount_type === 'free_days') extraDays = Math.max(0, Number(coupon.discount_value) || 0);
  }

  const now = new Date();
  const trialEnds = new Date(now.getTime() + (trialPlan.trial_days + extraDays) * 86400000);
  const hashedPassword = bcrypt.hashSync(password, 10);

  const tenant = await Tenant.create({
    name: business_name,
    subdomain,
    owner_email,
    owner_name: owner_name || null,
    owner_phone: owner_phone || null,
    status: 'trial',
    trial_ends_at: trialEnds,
    plan_id: trialPlan._id,
    currency: currency || 'USD',
  });

  const adminRole = await Role.create({ tenant_id: tenant._id, name: 'Admin', description: 'Full access to all features', permissions: ALL_PERMS });
  await Role.create({ tenant_id: tenant._id, name: 'Manager', description: 'Access to most features except settings and user management', permissions: MANAGER_PERMS });
  await Role.create({ tenant_id: tenant._id, name: 'Cashier', description: 'Basic POS and sales access', permissions: CASHIER_PERMS });

  const user = await User.create({
    tenant_id: tenant._id,
    username: 'admin',
    email: owner_email,
    password: hashedPassword,
    role: 'admin',
    role_id: adminRole._id,
    full_name: owner_name || 'Owner',
    is_active: true,
  });

  const subscription = await Subscription.create({
    tenant_id: tenant._id,
    plan_id: trialPlan._id,
    status: 'trialing',
    current_period_start: now,
    current_period_end: trialEnds,
    amount: trialPlan.price,
    currency: trialPlan.currency,
    coupon_id: coupon?._id || null,
  });

  if (coupon) {
    await CouponRedemption.create({ coupon_id: coupon._id, tenant_id: tenant._id, subscription_id: subscription._id });
    await Coupon.updateOne({ _id: coupon._id }, { $inc: { used_count: 1 } });
  }

  await Setting.insertMany([
    { tenant_id: tenant._id, key: 'company_name', value: business_name },
    { tenant_id: tenant._id, key: 'currency', value: currency || 'USD' },
    { tenant_id: tenant._id, key: 'invoice_prefix', value: 'INV-' },
    { tenant_id: tenant._id, key: 'purchase_prefix', value: 'PUR-' },
  ]);

  await audit(null, 'tenant.signup', 'tenant', tenant._id, { tenant_id: tenant._id, subdomain, business_name, coupon_code: coupon_code || null }, getIp(req));

  const token = signToken({
    id: user._id,
    username: 'admin',
    role: 'admin',
    full_name: owner_name || 'Owner',
    tenant_id: tenant._id,
    tenant_subdomain: subdomain,
    permissions: ALL_PERMS,
  }, { expiresIn: '24h' });

  const host = req.headers.get('host') || 'localhost:3000';
  const proto = req.headers.get('x-forwarded-proto') || 'http';
  const parts = host.split('.');
  const rootHost = parts.length >= 3 ? parts.slice(-2).join('.') : host;

  return NextResponse.json({
    message: 'Tenant created. Welcome to EasyPOS!',
    tenant: {
      id: tenant._id,
      name: business_name,
      subdomain,
      status: 'trial',
      trial_ends_at: trialEnds.toISOString(),
    },
    token,
    login_url: `${proto}://${subdomain}.${rootHost}`,
  }, { status: 201 });
}
