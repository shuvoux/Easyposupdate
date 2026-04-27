export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { User, Role, Tenant } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req);
  if (a.error) return a.error;
  const user = await User.findById(a.user.id).lean();
  if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });

  let permissions = [];
  let role_name = user.role;
  if (user.role_id) {
    const role = await Role.findOne({ _id: user.role_id, is_active: true }).lean();
    if (role) { permissions = role.permissions || []; role_name = role.name; }
  } else if (user.role === 'admin') {
    permissions = ['dashboard','pos','products','categories','brands','suppliers','sales','purchases','customers','expenses','transactions','employees','reports','settings','roles','user_access'];
  }
  const tenant = user.tenant_id ? await Tenant.findById(user.tenant_id).lean() : null;
  const { password, ...safe } = user;
  return NextResponse.json({ ...safe, id: user._id, permissions, role_name, tenant });
}
