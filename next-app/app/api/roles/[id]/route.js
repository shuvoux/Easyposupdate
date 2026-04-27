export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Role, User } from '@/models';

export async function PUT(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const existing = await Role.findOne({ _id: params.id, tenant_id: a.tenantId });
  if (!existing) return NextResponse.json({ error: 'Role not found' }, { status: 404 });
  const { name, description, permissions } = await req.json();
  if (name && name !== existing.name) {
    const dup = await Role.findOne({ tenant_id: a.tenantId, name, _id: { $ne: params.id } });
    if (dup) return NextResponse.json({ error: 'Role name already exists' }, { status: 409 });
    existing.name = name;
  }
  if (description !== undefined) existing.description = description;
  if (Array.isArray(permissions)) existing.permissions = permissions;
  await existing.save();
  return NextResponse.json({ ...existing.toObject(), id: existing._id });
}

export async function DELETE(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const count = await User.countDocuments({ tenant_id: a.tenantId, role_id: params.id, is_active: true });
  if (count > 0) return NextResponse.json({ error: `Cannot delete role. ${count} user(s) are assigned to this role.` }, { status: 400 });
  const r = await Role.updateOne({ _id: params.id, tenant_id: a.tenantId }, { is_active: false });
  if (!r.matchedCount) return NextResponse.json({ error: 'Role not found' }, { status: 404 });
  return NextResponse.json({ message: 'Role deleted successfully' });
}
