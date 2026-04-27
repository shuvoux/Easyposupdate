export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Purchase, Supplier, Product } from '@/models';

export async function GET(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const p = await Purchase.findOne({ _id: params.id, tenant_id: a.tenantId }).lean();
  if (!p) return NextResponse.json({ error: 'Purchase not found' }, { status: 404 });
  let supplier_name = null;
  if (p.supplier_id) {
    const s = await Supplier.findById(p.supplier_id).lean();
    if (s) supplier_name = s.name;
  }
  const prodIds = (p.items || []).map(i => i.product_id).filter(Boolean);
  const prods = await Product.find({ _id: { $in: prodIds }, tenant_id: a.tenantId }).lean();
  const prodMap = Object.fromEntries(prods.map(pr => [pr._id, pr]));
  const items = (p.items || []).map(i => ({ ...i, product_name: i.product_id ? prodMap[i.product_id]?.name : null }));
  return NextResponse.json({ ...p, id: p._id, supplier_name, items });
}
