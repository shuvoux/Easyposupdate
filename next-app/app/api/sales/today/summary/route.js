export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Sale } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(start.getTime() + 86400000);
  const match = { tenant_id: a.tenantId, created_at: { $gte: start, $lt: end } };
  const [summary] = await Sale.aggregate([
    { $match: match },
    { $group: {
      _id: null,
      total_sales: { $sum: 1 },
      total_revenue: { $sum: '$total_amount' },
      total_collected: { $sum: '$paid_amount' },
      total_due: { $sum: '$due_amount' },
      total_discount: { $sum: '$discount_amount' },
      total_vat: { $sum: '$vat_amount' },
    } },
  ]);
  const byPaymentMethod = await Sale.aggregate([
    { $match: match },
    { $group: { _id: '$payment_method', count: { $sum: 1 }, total: { $sum: '$total_amount' } } },
    { $project: { _id: 0, payment_method: '$_id', count: 1, total: 1 } },
  ]);
  return NextResponse.json({
    total_sales: summary?.total_sales || 0,
    total_revenue: summary?.total_revenue || 0,
    total_collected: summary?.total_collected || 0,
    total_due: summary?.total_due || 0,
    total_discount: summary?.total_discount || 0,
    total_vat: summary?.total_vat || 0,
    by_payment_method: byPaymentMethod,
  });
}
