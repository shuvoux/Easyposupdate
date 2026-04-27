export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Brand, Product } from '@/models';

export async function PUT(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const existing = await Brand.findOne({ _id: params.id, tenant_id: a.tenantId });
  if (!existing) return NextResponse.json({ error: 'Brand not found' }, { status: 404 });
  const { name, description } = await req.json();
  if (name && name !== existing.name) {
    const dup = await Brand.findOne({ tenant_id: a.tenantId, name, _id: { $ne: params.id } });
    if (dup) return NextResponse.json({ error: 'Brand name already exists' }, { status: 409 });
    existing.name = name;
  }
  if (description !== undefined) existing.description = description;
  await existing.save();
  return NextResponse.json({ ...existing.toObject(), id: existing._id });
}

export async function DELETE(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const count = await Product.countDocuments({ tenant_id: a.tenantId, brand_id: params.id, is_active: true });
  if (count > 0) return NextResponse.json({ error: 'Cannot delete brand with active products' }, { status: 400 });
  const r = await Brand.deleteOne({ _id: params.id, tenant_id: a.tenantId });
  if (!r.deletedCount) return NextResponse.json({ error: 'Brand not found' }, { status: 404 });
  return NextResponse.json({ message: 'Brand deleted successfully' });
}
