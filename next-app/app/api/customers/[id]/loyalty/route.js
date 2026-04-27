export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Customer } from '@/models';

export async function PUT(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const customer = await Customer.findOne({ _id: params.id, tenant_id: a.tenantId });
  if (!customer) return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
  const { loyalty_points } = await req.json();
  if (loyalty_points === undefined || loyalty_points === null) return NextResponse.json({ error: 'Loyalty points value is required' }, { status: 400 });
  customer.loyalty_points = loyalty_points;
  await customer.save();
  return NextResponse.json({ ...customer.toObject(), id: customer._id });
}
