export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Expense } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const { searchParams } = new URL(req.url);
  const category = searchParams.get('category');
  const start_date = searchParams.get('start_date');
  const end_date = searchParams.get('end_date');
  const page = parseInt(searchParams.get('page') || '1');
  const limit = parseInt(searchParams.get('limit') || '50');
  const filter = { tenant_id: a.tenantId };
  if (category) filter.category = category;
  if (start_date || end_date) {
    filter.date = {};
    if (start_date) filter.date.$gte = start_date;
    if (end_date) filter.date.$lte = end_date;
  }
  const total = await Expense.countDocuments(filter);
  const expenses = await Expense.find(filter).sort({ date: -1, created_at: -1 }).skip((page - 1) * limit).limit(limit).lean();
  return NextResponse.json({ data: expenses.map(e => ({ ...e, id: e._id })), total, page, limit, totalPages: Math.ceil(total / limit) });
}

export async function POST(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const body = await req.json();
  if (!body.category || !body.amount) return NextResponse.json({ error: 'Category and amount are required' }, { status: 400 });
  const e = await Expense.create({ ...body, tenant_id: a.tenantId, user_id: a.user.id, date: body.date || new Date().toISOString().split('T')[0] });
  return NextResponse.json({ ...e.toObject(), id: e._id }, { status: 201 });
}
