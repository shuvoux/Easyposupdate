export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Sale, Product } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const { searchParams } = new URL(req.url);
  const start_date = searchParams.get('start_date');
  const end_date = searchParams.get('end_date');
  const limit = parseInt(searchParams.get('limit') || '20');
  const match = { tenant_id: a.tenantId };
  if (start_date || end_date) {
    match.created_at = {};
    if (start_date) match.created_at.$gte = new Date(start_date);
    if (end_date) match.created_at.$lte = new Date(end_date + 'T23:59:59');
  }
  const top_selling = await Sale.aggregate([
    { $match: match }, { $unwind: '$items' },
    { $group: { _id: '$items.product_id', product_name: { $first: '$items.product_name' }, total_quantity: { $sum: '$items.quantity' }, total_revenue: { $sum: '$items.total' } } },
    { $sort: { total_quantity: -1 } }, { $limit: limit },
    { $project: { _id: 0, product_id: '$_id', product_name: 1, total_quantity: 1, total_revenue: 1 } },
  ]);

  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000);
  const soldIds = await Sale.distinct('items.product_id', { tenant_id: a.tenantId, created_at: { $gte: thirtyDaysAgo } });
  const dead_stock = await Product.find({
    tenant_id: a.tenantId, is_active: true, stock_quantity: { $gt: 0 },
    _id: { $nin: soldIds.filter(Boolean) },
  }).sort({ stock_quantity: -1 }).lean();
  return NextResponse.json({ top_selling, dead_stock: dead_stock.map(p => ({ id: p._id, name: p.name, sku: p.sku, stock_quantity: p.stock_quantity, selling_price: p.selling_price })) });
}
