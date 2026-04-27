export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Category, Product } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const categories = await Category.find({ tenant_id: a.tenantId }).sort({ name: 1 }).lean();
  const ids = categories.map(c => c._id);
  const counts = await Product.aggregate([
    { $match: { tenant_id: a.tenantId, is_active: true, category_id: { $in: ids } } },
    { $group: { _id: '$category_id', count: { $sum: 1 } } },
  ]);
  const countMap = Object.fromEntries(counts.map(c => [c._id, c.count]));
  return NextResponse.json(categories.map(c => ({ ...c, id: c._id, product_count: countMap[c._id] || 0 })));
}

export async function POST(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const { name, description } = await req.json();
  if (!name) return NextResponse.json({ error: 'Category name is required' }, { status: 400 });
  const dup = await Category.findOne({ tenant_id: a.tenantId, name });
  if (dup) return NextResponse.json({ error: 'Category already exists' }, { status: 409 });
  const cat = await Category.create({ tenant_id: a.tenantId, name, description });
  return NextResponse.json({ ...cat.toObject(), id: cat._id }, { status: 201 });
}
