export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Product } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const products = await Product.find({
    tenant_id: a.tenantId, is_active: true,
    $expr: { $lte: ['$stock_quantity', '$low_stock_threshold'] },
  }).sort({ stock_quantity: 1 }).lean();
  return NextResponse.json(products.map(p => ({ ...p, id: p._id })));
}
