export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { User, Role } from '@/models';

export async function PUT(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const existing = await User.findOne({ _id: params.id, tenant_id: a.tenantId });
  if (!existing) return NextResponse.json({ error: 'User not found' }, { status: 404 });
  const { username, password, full_name, email, phone, role_id, is_active } = await req.json();

  if (username && username !== existing.username) {
    const dup = await User.findOne({ tenant_id: a.tenantId, username, _id: { $ne: params.id } });
    if (dup) return NextResponse.json({ error: 'Username already exists' }, { status: 409 });
    existing.username = username;
  }
  if (role_id && role_id !== existing.role_id) {
    const role = await Role.findOne({ _id: role_id, tenant_id: a.tenantId });
    if (!role) return NextResponse.json({ error: 'Invalid role' }, { status: 400 });
    existing.role_id = role_id;
    existing.role = role.name.toLowerCase() === 'admin' ? 'admin' : role.name.toLowerCase() === 'manager' ? 'manager' : 'cashier';
  }
  if (full_name !== undefined) existing.full_name = full_name;
  if (email !== undefined) existing.email = email || null;
  if (phone !== undefined) existing.phone = phone || null;
  if (is_active !== undefined) existing.is_active = !!is_active;
  if (password) existing.password = bcrypt.hashSync(password, 10);
  await existing.save();
  const { password: _, ...safe } = existing.toObject();
  return NextResponse.json({ ...safe, id: existing._id });
}

export async function DELETE(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const r = await User.updateOne({ _id: params.id, tenant_id: a.tenantId }, { is_active: false });
  if (!r.matchedCount) return NextResponse.json({ error: 'User not found' }, { status: 404 });
  return NextResponse.json({ message: 'User deactivated successfully' });
}
