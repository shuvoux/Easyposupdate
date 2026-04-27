export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Purchase, Product, Supplier } from '@/models';

async function generateReferenceNumber(tenantId) {
  const now = new Date();
  const dateStr = now.getFullYear() + String(now.getMonth() + 1).padStart(2, '0') + String(now.getDate()).padStart(2, '0');
  const rx = new RegExp(`^PUR-${dateStr}-`);
  const last = await Purchase.findOne({ tenant_id: tenantId, reference_number: rx }).sort({ reference_number: -1 }).lean();
  let seq = 1;
  if (last) seq = parseInt(last.reference_number.split('-')[2]) + 1;
  return `PUR-${dateStr}-${String(seq).padStart(4, '0')}`;
}

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const { searchParams } = new URL(req.url);
  const supplier_id = searchParams.get('supplier_id');
  const status = searchParams.get('status');
  const page = parseInt(searchParams.get('page') || '1');
  const limit = parseInt(searchParams.get('limit') || '50');
  const filter = { tenant_id: a.tenantId };
  if (supplier_id) filter.supplier_id = supplier_id;
  if (status) filter.status = status;
  const total = await Purchase.countDocuments(filter);
  const purchases = await Purchase.find(filter).sort({ created_at: -1 }).skip((page - 1) * limit).limit(limit).lean();
  const supIds = [...new Set(purchases.map(p => p.supplier_id).filter(Boolean))];
  const sups = await Supplier.find({ _id: { $in: supIds }, tenant_id: a.tenantId }).lean();
  const supMap = Object.fromEntries(sups.map(s => [s._id, s.name]));
  const data = purchases.map(p => ({ ...p, id: p._id, supplier_name: p.supplier_id ? supMap[p.supplier_id] : null }));
  return NextResponse.json({ data, total, page, limit, totalPages: Math.ceil(total / limit) });
}

export async function POST(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const { supplier_id, items, paid_amount = 0, status = 'received', notes } = await req.json();
  if (!items?.length) return NextResponse.json({ error: 'At least one item is required' }, { status: 400 });

  let totalAmount = 0;
  const itemsToInsert = [];
  for (const it of items) {
    const product = await Product.findOne({ _id: it.product_id, tenant_id: a.tenantId });
    if (!product) return NextResponse.json({ error: `Product not found: ${it.product_id}` }, { status: 400 });
    const total = it.quantity * it.unit_price;
    totalAmount += total;
    itemsToInsert.push({
      product_id: it.product_id, quantity: it.quantity, unit_price: it.unit_price, total,
      size: product.size || null, color: product.color || null,
    });
  }
  const dueAmount = totalAmount - paid_amount;
  const reference_number = await generateReferenceNumber(a.tenantId);
  const purchase = await Purchase.create({
    tenant_id: a.tenantId, reference_number, supplier_id: supplier_id || null, user_id: a.user.id,
    total_amount: totalAmount, paid_amount, due_amount: dueAmount > 0 ? dueAmount : 0,
    status, notes: notes || null, items: itemsToInsert,
  });

  if (status === 'received') {
    for (const it of itemsToInsert) {
      await Product.updateOne({ _id: it.product_id, tenant_id: a.tenantId }, { $inc: { stock_quantity: it.quantity } });
    }
  }
  return NextResponse.json({ ...purchase.toObject(), id: purchase._id }, { status: 201 });
}
