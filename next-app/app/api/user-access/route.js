export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { User, Role } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const users = await User.find({ tenant_id: a.tenantId }).sort({ created_at: -1 }).lean();
  const roleIds = [...new Set(users.map(u => u.role_id).filter(Boolean))];
  const roles = await Role.find({ _id: { $in: roleIds }, tenant_id: a.tenantId }).lean();
  const roleMap = Object.fromEntries(roles.map(r => [r._id, r]));
  return NextResponse.json(users.map(u => {
    const { password, ...safe } = u;
    const role = u.role_id ? roleMap[u.role_id] : null;
    return { ...safe, id: u._id, role_name: role?.name, role_permissions: role?.permissions || [] };
  }));
}

export async function POST(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const { username, password, full_name, email, phone, role_id } = await req.json();
  if (!username || !password) return NextResponse.json({ error: 'Username and password are required' }, { status: 400 });
  if (!role_id) return NextResponse.json({ error: 'Role is required' }, { status: 400 });

  const dup = await User.findOne({ tenant_id: a.tenantId, username });
  if (dup) return NextResponse.json({ error: 'Username already exists' }, { status: 409 });
  if (email) {
    const dupE = await User.findOne({ tenant_id: a.tenantId, email });
    if (dupE) return NextResponse.json({ error: 'Email already exists' }, { status: 409 });
  }
  const role = await Role.findOne({ _id: role_id, tenant_id: a.tenantId });
  if (!role) return NextResponse.json({ error: 'Invalid role' }, { status: 400 });

  const legacyRole = role.name.toLowerCase() === 'admin' ? 'admin' : role.name.toLowerCase() === 'manager' ? 'manager' : 'cashier';
  const user = await User.create({
    tenant_id: a.tenantId, username, email: email || null,
    password: bcrypt.hashSync(password, 10),
    role: legacyRole, full_name, phone, role_id,
  });
  const { password: _, ...safe } = user.toObject();
  return NextResponse.json({ ...safe, id: user._id, role_name: role.name }, { status: 201 });
}
