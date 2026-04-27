export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Expense, Transaction } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const { searchParams } = new URL(req.url);
  const start_date = searchParams.get('start_date');
  const end_date = searchParams.get('end_date');
  const match = { tenant_id: a.tenantId };
  if (start_date || end_date) {
    match.date = {};
    if (start_date) match.date.$gte = start_date;
    if (end_date) match.date.$lte = end_date;
  }
  const [e1, e2] = await Promise.all([
    Expense.aggregate([{ $match: match }, { $group: { _id: '$category', count: { $sum: 1 }, total: { $sum: '$amount' } } }]),
    Transaction.aggregate([{ $match: { ...match, type: 'expense' } }, { $group: { _id: '$category', count: { $sum: 1 }, total: { $sum: '$amount' } } }]),
  ]);
  const map = {};
  for (const row of [...e1, ...e2]) {
    const k = row._id;
    if (!map[k]) map[k] = { category: k, count: 0, total: 0 };
    map[k].count += row.count; map[k].total += row.total;
  }
  const byCategory = Object.values(map).sort((a, b) => b.total - a.total);
  const total = byCategory.reduce((s, r) => s + r.total, 0);
  return NextResponse.json({ data: byCategory, by_category: byCategory, total });
}
