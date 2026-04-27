export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { connectDB } from '@/lib/mongodb';
import { ensureSeeded } from '@/lib/seed';
import { signToken } from '@/lib/auth';
import { resolveTenant } from '@/lib/tenant';
import { User, Role } from '@/models';

export async function POST(req) {
  try {
    await connectDB();
    await ensureSeeded();
    const { username, password } = await req.json();
    if (!username || !password) {
      return NextResponse.json({ error: 'Username and password are required' }, { status: 400 });
    }
    const { tenant } = await resolveTenant(req);
    if (!tenant) {
      return NextResponse.json({ error: 'Unknown tenant. Please use your shop subdomain.' }, { status: 404 });
    }
    if (tenant.status === 'suspended') return NextResponse.json({ error: 'Account suspended.' }, { status: 403 });
    if (tenant.status === 'canceled') return NextResponse.json({ error: 'Account canceled.' }, { status: 403 });

    const user = await User.findOne({ username, tenant_id: tenant._id, is_active: true }).lean();
    if (!user || !bcrypt.compareSync(password, user.password)) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    let permissions = [];
    let role_name = user.role;
    if (user.role_id) {
      const role = await Role.findOne({ _id: user.role_id, tenant_id: tenant._id, is_active: true }).lean();
      if (role) { permissions = role.permissions || []; role_name = role.name; }
    } else if (user.role === 'admin') {
      permissions = ['dashboard','pos','products','categories','brands','suppliers','sales','purchases','customers','expenses','transactions','employees','reports','settings','roles','user_access'];
    }

    const token = signToken({
      id: user._id, username: user.username, role: user.role, full_name: user.full_name,
      tenant_id: tenant._id, tenant_subdomain: tenant.subdomain, permissions,
    });
    const { password: _, ...safe } = user;
    return NextResponse.json({
      token,
      user: { ...safe, id: user._id, permissions, role_name },
      tenant: { id: tenant._id, name: tenant.name, subdomain: tenant.subdomain, status: tenant.status, trial_ends_at: tenant.trial_ends_at, currency: tenant.currency },
    });
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
