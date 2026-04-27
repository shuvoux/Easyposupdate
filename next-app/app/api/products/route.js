export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Product, Category, Brand, Supplier } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const { searchParams } = new URL(req.url);
  const search = searchParams.get('search');
  const category_id = searchParams.get('category_id');
  const brand_id = searchParams.get('brand_id');
  const page = parseInt(searchParams.get('page') || '1');
  const limit = parseInt(searchParams.get('limit') || '50');

  const filter = { tenant_id: a.tenantId, is_active: true };
  if (category_id) filter.category_id = category_id;
  if (brand_id) filter.brand_id = brand_id;
  if (search) {
    const rx = new RegExp(search, 'i');
    filter.$or = [{ name: rx }, { sku: rx }, { barcode: rx }];
  }

  const total = await Product.countDocuments(filter);
  const products = await Product.find(filter).sort({ created_at: -1 }).skip((page - 1) * limit).limit(limit).lean();

  const catIds = [...new Set(products.map(p => p.category_id).filter(Boolean))];
  const brandIds = [...new Set(products.map(p => p.brand_id).filter(Boolean))];
  const supIds = [...new Set(products.map(p => p.supplier_id).filter(Boolean))];
  const [cats, brands, sups] = await Promise.all([
    Category.find({ _id: { $in: catIds }, tenant_id: a.tenantId }).lean(),
    Brand.find({ _id: { $in: brandIds }, tenant_id: a.tenantId }).lean(),
    Supplier.find({ _id: { $in: supIds }, tenant_id: a.tenantId }).lean(),
  ]);
  const catMap = Object.fromEntries(cats.map(c => [c._id, c.name]));
  const brandMap = Object.fromEntries(brands.map(b => [b._id, b.name]));
  const supMap = Object.fromEntries(sups.map(s => [s._id, s.name]));

  const data = products.map(p => ({
    ...p, id: p._id,
    category_name: p.category_id ? catMap[p.category_id] : null,
    brand_name: p.brand_id ? brandMap[p.brand_id] : null,
    supplier_name: p.supplier_id ? supMap[p.supplier_id] : null,
  }));

  return NextResponse.json({ data, total, page, limit, totalPages: Math.ceil(total / limit) });
}

export async function POST(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const body = await req.json();
  if (!body.name) return NextResponse.json({ error: 'Product name is required' }, { status: 400 });

  if (body.sku) {
    const dup = await Product.findOne({ tenant_id: a.tenantId, sku: body.sku });
    if (dup) return NextResponse.json({ error: 'SKU already exists' }, { status: 409 });
  }
  if (body.barcode) {
    const dup = await Product.findOne({ tenant_id: a.tenantId, barcode: body.barcode });
    if (dup) return NextResponse.json({ error: 'Barcode already exists' }, { status: 409 });
  }

  const product = await Product.create({ ...body, tenant_id: a.tenantId });
  return NextResponse.json({ ...product.toObject(), id: product._id }, { status: 201 });
}
