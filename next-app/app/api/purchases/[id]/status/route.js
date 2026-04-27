export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Purchase, Product } from '@/models';

export async function PUT(req, { params }) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const purchase = await Purchase.findOne({ _id: params.id, tenant_id: a.tenantId });
  if (!purchase) return NextResponse.json({ error: 'Purchase not found' }, { status: 404 });
  const { status } = await req.json();
  if (!['pending', 'received', 'partial'].includes(status)) {
    return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
  }
  if (status === 'received' && purchase.status !== 'received') {
    for (const it of purchase.items || []) {
      await Product.updateOne({ _id: it.product_id, tenant_id: a.tenantId }, { $inc: { stock_quantity: it.quantity } });
    }
  }
  purchase.status = status;
  await purchase.save();
  return NextResponse.json({ ...purchase.toObject(), id: purchase._id });
}
