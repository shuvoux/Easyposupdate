export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Transaction } from '@/models';

export async function PUT(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const existing = await Transaction.findOne({ _id: params.id, tenant_id: a.tenantId });
  if (!existing) return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
  const body = await req.json();
  Object.assign(existing, body);
  await existing.save();
  return NextResponse.json({ ...existing.toObject(), id: existing._id });
}

export async function DELETE(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const r = await Transaction.deleteOne({ _id: params.id, tenant_id: a.tenantId });
  if (!r.deletedCount) return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
  return NextResponse.json({ message: 'Transaction deleted successfully' });
}
