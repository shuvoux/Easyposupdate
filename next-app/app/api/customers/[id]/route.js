export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Customer } from '@/models';

export async function GET(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const c = await Customer.findOne({ _id: params.id, tenant_id: a.tenantId }).lean();
  if (!c) return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
  return NextResponse.json({ ...c, id: c._id });
}

export async function PUT(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const existing = await Customer.findOne({ _id: params.id, tenant_id: a.tenantId });
  if (!existing) return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
  const body = await req.json();
  Object.assign(existing, body);
  await existing.save();
  return NextResponse.json({ ...existing.toObject(), id: existing._id });
}

export async function DELETE(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const r = await Customer.deleteOne({ _id: params.id, tenant_id: a.tenantId });
  if (!r.deletedCount) return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
  return NextResponse.json({ message: 'Customer deleted successfully' });
}
