export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Sale, Customer } from '@/models';

export async function GET(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const sale = await Sale.findOne({ _id: params.id, tenant_id: a.tenantId }).lean();
  if (!sale) return NextResponse.json({ error: 'Sale not found' }, { status: 404 });
  let customer_name = null;
  if (sale.customer_id) {
    const c = await Customer.findById(sale.customer_id).lean();
    if (c) customer_name = c.name;
  }
  return NextResponse.json({ ...sale, id: sale._id, customer_name });
}
