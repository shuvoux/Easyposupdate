export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Role } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const roles = await Role.find({ tenant_id: a.tenantId, is_active: true }).sort({ created_at: 1 }).lean();
  return NextResponse.json(roles.map(r => ({ ...r, id: r._id })));
}

export async function POST(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const { name, description, permissions } = await req.json();
  if (!name) return NextResponse.json({ error: 'Role name is required' }, { status: 400 });
  if (!Array.isArray(permissions)) return NextResponse.json({ error: 'Permissions must be an array' }, { status: 400 });
  const dup = await Role.findOne({ tenant_id: a.tenantId, name });
  if (dup) return NextResponse.json({ error: 'Role name already exists' }, { status: 409 });
  const role = await Role.create({ tenant_id: a.tenantId, name, description, permissions });
  return NextResponse.json({ ...role.toObject(), id: role._id }, { status: 201 });
}
