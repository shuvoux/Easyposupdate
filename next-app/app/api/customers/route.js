export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Customer } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const { searchParams } = new URL(req.url);
  const search = searchParams.get('search');
  const page = parseInt(searchParams.get('page') || '1');
  const limit = parseInt(searchParams.get('limit') || '50');

  const filter = { tenant_id: a.tenantId };
  if (search) {
    const rx = new RegExp(search, 'i');
    filter.$or = [{ name: rx }, { phone: rx }, { email: rx }];
  }
  const total = await Customer.countDocuments(filter);
  const customers = await Customer.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit).lean();
  return NextResponse.json({ data: customers.map(c => ({ ...c, id: c._id })), total, page, limit, totalPages: Math.ceil(total / limit) });
}

export async function POST(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const { name, email, phone, address } = await req.json();
  if (!name) return NextResponse.json({ error: 'Customer name is required' }, { status: 400 });
  if (phone) {
    const dup = await Customer.findOne({ tenant_id: a.tenantId, phone });
    if (dup) return NextResponse.json({ error: 'Customer phone already exists' }, { status: 409 });
  }
  if (email) {
    const dup = await Customer.findOne({ tenant_id: a.tenantId, email });
    if (dup) return NextResponse.json({ error: 'Customer email already exists' }, { status: 409 });
  }
  const c = await Customer.create({ tenant_id: a.tenantId, name, email, phone, address });
  return NextResponse.json({ ...c.toObject(), id: c._id }, { status: 201 });
}
