export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Supplier } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const suppliers = await Supplier.find({ tenant_id: a.tenantId }).sort({ name: 1 }).lean();
  return NextResponse.json(suppliers.map(s => ({ ...s, id: s._id })));
}

export async function POST(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const body = await req.json();
  if (!body.name) return NextResponse.json({ error: 'Supplier name is required' }, { status: 400 });
  const s = await Supplier.create({ ...body, tenant_id: a.tenantId });
  return NextResponse.json({ ...s.toObject(), id: s._id }, { status: 201 });
}
