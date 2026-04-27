export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Sale, Expense } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const { searchParams } = new URL(req.url);
  const start_date = searchParams.get('start_date');
  const end_date = searchParams.get('end_date');

  const salesMatch = { tenant_id: a.tenantId };
  const expMatch = { tenant_id: a.tenantId };
  if (start_date || end_date) {
    salesMatch.created_at = {}; expMatch.date = {};
    if (start_date) { salesMatch.created_at.$gte = new Date(start_date); expMatch.date.$gte = start_date; }
    if (end_date) { salesMatch.created_at.$lte = new Date(end_date + 'T23:59:59'); expMatch.date.$lte = end_date; }
  }

  const [revAgg] = await Sale.aggregate([{ $match: salesMatch }, { $group: { _id: null, total: { $sum: '$total_amount' } } }]);
  const [cogsAgg] = await Sale.aggregate([
    { $match: salesMatch }, { $unwind: '$items' },
    { $lookup: { from: 'products', localField: 'items.product_id', foreignField: '_id', as: 'product' } },
    { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
    { $group: { _id: null, total: { $sum: { $multiply: ['$items.quantity', { $ifNull: ['$product.cost_price', 0] }] } } } },
  ]);
  const [expAgg] = await Expense.aggregate([{ $match: expMatch }, { $group: { _id: null, total: { $sum: '$amount' } } }]);
  const revenue = revAgg?.total || 0;
  const cogs = cogsAgg?.total || 0;
  const expenses = expAgg?.total || 0;
  const gross = revenue - cogs;
  const net = gross - expenses;
  return NextResponse.json({
    revenue, cost_of_goods_sold: cogs, gross_profit: gross, expenses, net_profit: net,
    profit_margin: revenue > 0 ? ((net / revenue) * 100).toFixed(2) : 0,
  });
}
