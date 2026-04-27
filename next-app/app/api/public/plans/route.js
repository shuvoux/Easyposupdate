export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { Plan } from '@/models';
import { ensureSeeded } from '@/lib/seed';

export async function GET() {
  await connectDB();
  await ensureSeeded();
  const plans = await Plan.find({ is_active: true }).sort({ sort_order: 1, price: 1 }).lean();
  return NextResponse.json(plans.map(p => ({ ...p, id: p._id })));
}
