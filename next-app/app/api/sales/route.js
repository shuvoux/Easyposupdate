export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Sale, Product, Customer } from '@/models';

async function generateInvoiceNumber(tenantId) {
  const now = new Date();
  const dateStr = now.getFullYear() + String(now.getMonth() + 1).padStart(2, '0') + String(now.getDate()).padStart(2, '0');
  const rx = new RegExp(`^INV-${dateStr}-`);
  const last = await Sale.findOne({ tenant_id: tenantId, invoice_number: rx }).sort({ invoice_number: -1 }).lean();
  let seq = 1;
  if (last) seq = parseInt(last.invoice_number.split('-')[2]) + 1;
  return `INV-${dateStr}-${String(seq).padStart(4, '0')}`;
}

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const { searchParams } = new URL(req.url);
  const start_date = searchParams.get('start_date');
  const end_date = searchParams.get('end_date');
  const customer_id = searchParams.get('customer_id');
  const payment_status = searchParams.get('payment_status');
  const page = parseInt(searchParams.get('page') || '1');
  const limit = parseInt(searchParams.get('limit') || '50');

  const filter = { tenant_id: a.tenantId };
  if (customer_id) filter.customer_id = customer_id;
  if (payment_status) filter.payment_status = payment_status;
  if (start_date || end_date) {
    filter.created_at = {};
    if (start_date) filter.created_at.$gte = new Date(start_date);
    if (end_date) filter.created_at.$lte = new Date(end_date + 'T23:59:59');
  }
  const total = await Sale.countDocuments(filter);
  const sales = await Sale.find(filter).sort({ created_at: -1 }).skip((page - 1) * limit).limit(limit).lean();

  const custIds = [...new Set(sales.map(s => s.customer_id).filter(Boolean))];
  const customers = await Customer.find({ _id: { $in: custIds }, tenant_id: a.tenantId }).lean();
  const custMap = Object.fromEntries(customers.map(c => [c._id, c.name]));

  const data = sales.map(s => ({ ...s, id: s._id, customer_name: s.customer_id ? custMap[s.customer_id] : null }));
  return NextResponse.json({ data, total, page, limit, totalPages: Math.ceil(total / limit) });
}

export async function POST(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const body = await req.json();
  const { customer_id, items, discount_amount = 0, discount_type = 'fixed', vat_percentage = 0, paid_amount = 0, payment_method = 'cash', notes } = body;
  if (!items?.length) return NextResponse.json({ error: 'At least one item is required' }, { status: 400 });

  let subtotal = 0;
  const itemsToInsert = [];
  for (const it of items) {
    const product = await Product.findOne({ _id: it.product_id, tenant_id: a.tenantId, is_active: true });
    if (!product) return NextResponse.json({ error: `Product not found: ${it.product_id}` }, { status: 400 });
    if (product.stock_quantity < it.quantity) {
      return NextResponse.json({ error: `Insufficient stock for ${product.name}. Available: ${product.stock_quantity}` }, { status: 400 });
    }
    const unit = it.unit_price ?? product.selling_price;
    const itDisc = it.discount || 0;
    const total = it.quantity * unit - itDisc;
    subtotal += total;
    itemsToInsert.push({
      product_id: it.product_id, product_name: product.name,
      quantity: it.quantity, unit_price: unit, discount: itDisc, total,
      size: product.size || null, color: product.color || null,
    });
  }

  let disc = discount_amount;
  if (discount_type === 'percentage') disc = (subtotal * discount_amount) / 100;
  const afterDisc = subtotal - disc;
  const vatAmount = (afterDisc * vat_percentage) / 100;
  const totalAmount = afterDisc + vatAmount;
  const dueAmount = totalAmount - paid_amount;
  let paymentStatus = 'paid';
  if (paid_amount <= 0) paymentStatus = 'due';
  else if (dueAmount > 0.01) paymentStatus = 'partial';

  const invoice_number = await generateInvoiceNumber(a.tenantId);
  const sale = await Sale.create({
    tenant_id: a.tenantId, invoice_number, customer_id: customer_id || null, user_id: a.user.id,
    subtotal, discount_amount: disc, discount_type, vat_amount: vatAmount, vat_percentage,
    total_amount: totalAmount, paid_amount, due_amount: dueAmount > 0 ? dueAmount : 0,
    payment_method, payment_status: paymentStatus, notes: notes || null, items: itemsToInsert,
  });

  for (const it of itemsToInsert) {
    await Product.updateOne({ _id: it.product_id, tenant_id: a.tenantId }, { $inc: { stock_quantity: -it.quantity } });
  }
  if (customer_id && dueAmount > 0) {
    await Customer.updateOne({ _id: customer_id, tenant_id: a.tenantId }, { $inc: { total_due: dueAmount } });
  }
  return NextResponse.json({ ...sale.toObject(), id: sale._id }, { status: 201 });
}
