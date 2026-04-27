export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Customer, ActivityLog } from '@/models';

export async function POST(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const customer = await Customer.findOne({ _id: params.id, tenant_id: a.tenantId });
  if (!customer) return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
  const { amount, payment_method = 'cash', notes } = await req.json();
  if (!amount || amount <= 0) return NextResponse.json({ error: 'Valid payment amount is required' }, { status: 400 });
  customer.total_due = Math.max(0, customer.total_due - amount);
  await customer.save();
  await ActivityLog.create({
    tenant_id: a.tenantId, user_id: a.user.id, action: 'customer_payment',
    details: `Payment of ${amount} from ${customer.name}. Method: ${payment_method}. ${notes || ''}`,
  });
  return NextResponse.json({ message: 'Payment recorded', customer: { ...customer.toObject(), id: customer._id } });
}
