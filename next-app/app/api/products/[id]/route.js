export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Product } from '@/models';

export async function GET(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const product = await Product.findOne({ _id: params.id, tenant_id: a.tenantId }).lean();
  if (!product) return NextResponse.json({ error: 'Product not found' }, { status: 404 });
  return NextResponse.json({ ...product, id: product._id });
}

export async function PUT(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const existing = await Product.findOne({ _id: params.id, tenant_id: a.tenantId });
  if (!existing) return NextResponse.json({ error: 'Product not found' }, { status: 404 });
  const body = await req.json();

  if (body.sku && body.sku !== existing.sku) {
    const dup = await Product.findOne({ tenant_id: a.tenantId, sku: body.sku, _id: { $ne: params.id } });
    if (dup) return NextResponse.json({ error: 'SKU already exists' }, { status: 409 });
  }
  if (body.barcode && body.barcode !== existing.barcode) {
    const dup = await Product.findOne({ tenant_id: a.tenantId, barcode: body.barcode, _id: { $ne: params.id } });
    if (dup) return NextResponse.json({ error: 'Barcode already exists' }, { status: 409 });
  }

  Object.assign(existing, body);
  await existing.save();
  return NextResponse.json({ ...existing.toObject(), id: existing._id });
}

export async function DELETE(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const r = await Product.updateOne({ _id: params.id, tenant_id: a.tenantId }, { is_active: false });
  if (!r.matchedCount) return NextResponse.json({ error: 'Product not found' }, { status: 404 });
  return NextResponse.json({ message: 'Product deleted successfully' });
}
