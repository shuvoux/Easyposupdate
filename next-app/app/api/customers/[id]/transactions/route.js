export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Sale, Customer } from '@/models';

export async function GET(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const customer = await Customer.findOne({ _id: params.id, tenant_id: a.tenantId });
  if (!customer) return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get('page') || '1');
  const limit = parseInt(searchParams.get('limit') || '50');
  const filter = { tenant_id: a.tenantId, customer_id: params.id };
  const total = await Sale.countDocuments(filter);
  const sales = await Sale.find(filter).sort({ created_at: -1 }).skip((page - 1) * limit).limit(limit).lean();
  return NextResponse.json({ data: sales.map(s => ({ ...s, id: s._id })), total, page, limit, totalPages: Math.ceil(total / limit) });
}
