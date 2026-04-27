export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Sale } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const { searchParams } = new URL(req.url);
  const start_date = searchParams.get('start_date');
  const end_date = searchParams.get('end_date');
  const group_by = searchParams.get('group_by') || 'day';
  const fmt = group_by === 'month' ? '%Y-%m' : '%Y-%m-%d';

  const match = { tenant_id: a.tenantId };
  if (start_date || end_date) {
    match.created_at = {};
    if (start_date) match.created_at.$gte = new Date(start_date);
    if (end_date) match.created_at.$lte = new Date(end_date + 'T23:59:59');
  }
  const data = await Sale.aggregate([
    { $match: match },
    { $group: {
      _id: { $dateToString: { format: fmt, date: '$created_at' } },
      total_sales: { $sum: 1 }, total_revenue: { $sum: '$total_amount' },
      total_collected: { $sum: '$paid_amount' }, total_due: { $sum: '$due_amount' },
      total_discount: { $sum: '$discount_amount' }, total_vat: { $sum: '$vat_amount' },
    } },
    { $project: { _id: 0, period: '$_id', total_sales: 1, total_revenue: 1, total_collected: 1, total_due: 1, total_discount: 1, total_vat: 1 } },
    { $sort: { period: -1 } },
  ]);
  const [totals] = await Sale.aggregate([
    { $match: match },
    { $group: { _id: null, total_sales: { $sum: 1 }, total_revenue: { $sum: '$total_amount' }, total_collected: { $sum: '$paid_amount' }, total_due: { $sum: '$due_amount' } } },
  ]);
  return NextResponse.json({ data, totals: totals || { total_sales: 0, total_revenue: 0, total_collected: 0, total_due: 0 } });
}
