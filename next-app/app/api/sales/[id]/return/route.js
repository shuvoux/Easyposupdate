export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Sale, Product, Customer, ActivityLog } from '@/models';

export async function POST(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const sale = await Sale.findOne({ _id: params.id, tenant_id: a.tenantId });
  if (!sale) return NextResponse.json({ error: 'Sale not found' }, { status: 404 });

  for (const item of sale.items || []) {
    if (item.product_id) {
      await Product.updateOne({ _id: item.product_id, tenant_id: a.tenantId }, { $inc: { stock_quantity: item.quantity } });
    }
  }
  if (sale.customer_id && sale.due_amount > 0) {
    await Customer.updateOne({ _id: sale.customer_id, tenant_id: a.tenantId }, { $inc: { total_due: -sale.due_amount } });
  }
  sale.notes = `RETURNED - ${sale.notes || ''}`.trim();
  sale.payment_status = 'paid';
  await sale.save();
  await ActivityLog.create({ tenant_id: a.tenantId, user_id: a.user.id, action: 'sale_return', details: `Returned sale ${sale.invoice_number}` });
  return NextResponse.json({ message: 'Sale returned successfully', sale: { ...sale.toObject(), id: sale._id } });
}
