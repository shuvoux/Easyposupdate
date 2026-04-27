export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Transaction } from '@/models';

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
  const [income] = await Transaction.aggregate([{ $match: { ...match, type: 'income' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]);
  const [expense] = await Transaction.aggregate([{ $match: { ...match, type: 'expense' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]);
  const byCategory = await Transaction.aggregate([
    { $match: match },
    { $group: { _id: { type: '$type', category: '$category' }, total: { $sum: '$amount' }, count: { $sum: 1 } } },
    { $project: { _id: 0, type: '$_id.type', category: '$_id.category', total: 1, count: 1 } },
    { $sort: { total: -1 } },
  ]);
  const i = income?.total || 0, e = expense?.total || 0;
  return NextResponse.json({ income: i, expense: e, net: i - e, by_category: byCategory });
}
