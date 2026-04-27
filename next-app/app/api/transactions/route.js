export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Transaction } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const { searchParams } = new URL(req.url);
  const type = searchParams.get('type');
  const category = searchParams.get('category');
  const start_date = searchParams.get('start_date');
  const end_date = searchParams.get('end_date');
  const page = parseInt(searchParams.get('page') || '1');
  const limit = parseInt(searchParams.get('limit') || '50');
  const filter = { tenant_id: a.tenantId };
  if (type) filter.type = type;
  if (category) filter.category = category;
  if (start_date || end_date) {
    filter.date = {};
    if (start_date) filter.date.$gte = start_date;
    if (end_date) filter.date.$lte = end_date;
  }
  const total = await Transaction.countDocuments(filter);
  const transactions = await Transaction.find(filter).sort({ date: -1, created_at: -1 }).skip((page - 1) * limit).limit(limit).lean();
  const [income] = await Transaction.aggregate([{ $match: { ...filter, type: 'income' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]);
  const [expense] = await Transaction.aggregate([{ $match: { ...filter, type: 'expense' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]);
  const incomeTotal = income?.total || 0;
  const expenseTotal = expense?.total || 0;
  return NextResponse.json({
    data: transactions.map(t => ({ ...t, id: t._id })), total, page, limit, totalPages: Math.ceil(total / limit),
    summary: { total_income: incomeTotal, total_expense: expenseTotal, net: incomeTotal - expenseTotal },
  });
}

export async function POST(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const body = await req.json();
  if (!body.type || !body.category || !body.amount) return NextResponse.json({ error: 'Type, category, and amount are required' }, { status: 400 });
  if (!['income', 'expense'].includes(body.type)) return NextResponse.json({ error: 'Type must be income or expense' }, { status: 400 });
  const t = await Transaction.create({ ...body, tenant_id: a.tenantId, user_id: a.user.id, date: body.date || new Date().toISOString().split('T')[0] });
  return NextResponse.json({ ...t.toObject(), id: t._id }, { status: 201 });
}
