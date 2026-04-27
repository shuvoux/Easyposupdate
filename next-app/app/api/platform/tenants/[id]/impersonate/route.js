export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requirePlatformAuth, signToken } from '@/lib/auth';
import { audit, getIp } from '@/lib/audit';
import { Tenant, User, Role } from '@/models';

const DEFAULT_PERMS = ['dashboard','pos','products','categories','brands','suppliers','sales','purchases','customers','expenses','transactions','employees','reports','settings','roles','user_access'];

export async function POST(req, { params }) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  const tenant = await Tenant.findById(params.id).lean();
  if (!tenant) return NextResponse.json({ error: 'Tenant not found' }, { status: 404 });

  let user = await User.findOne({ tenant_id: tenant._id, role: 'admin', is_active: true }).sort({ created_at: 1 }).lean();
  if (!user) user = await User.findOne({ tenant_id: tenant._id, is_active: true }).sort({ created_at: 1 }).lean();
  if (!user) return NextResponse.json({ error: 'No active users in this tenant' }, { status: 404 });

  let permissions = [];
  if (user.role_id) {
    const role = await Role.findById(user.role_id).lean();
    if (role?.permissions?.length) permissions = role.permissions;
  }
  if (!permissions.length) permissions = DEFAULT_PERMS;

  const token = signToken({
    id: user._id,
    username: user.username,
    role: user.role,
    full_name: user.full_name,
    tenant_id: tenant._id,
    tenant_subdomain: tenant.subdomain,
    permissions,
    impersonated_by: a.admin.id,
  }, { expiresIn: '2h' });

  await audit(a.admin, 'tenant.impersonate', 'tenant', tenant._id, { tenant_id: tenant._id, impersonated_user_id: user._id }, getIp(req));
  return NextResponse.json({
    token,
    user: { id: user._id, username: user.username, full_name: user.full_name },
    tenant: { ...tenant, id: tenant._id },
  });
}
