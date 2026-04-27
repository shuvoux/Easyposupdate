export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Brand, Product } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const brands = await Brand.find({ tenant_id: a.tenantId }).sort({ name: 1 }).lean();
  const counts = await Product.aggregate([
    { $match: { tenant_id: a.tenantId, is_active: true, brand_id: { $in: brands.map(b => b._id) } } },
    { $group: { _id: '$brand_id', count: { $sum: 1 } } },
  ]);
  const map = Object.fromEntries(counts.map(c => [c._id, c.count]));
  return NextResponse.json(brands.map(b => ({ ...b, id: b._id, product_count: map[b._id] || 0 })));
}

export async function POST(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const { name, description } = await req.json();
  if (!name) return NextResponse.json({ error: 'Brand name is required' }, { status: 400 });
  const dup = await Brand.findOne({ tenant_id: a.tenantId, name });
  if (dup) return NextResponse.json({ error: 'Brand already exists' }, { status: 409 });
  const b = await Brand.create({ tenant_id: a.tenantId, name, description });
  return NextResponse.json({ ...b.toObject(), id: b._id }, { status: 201 });
}
