export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requirePlatformAuth } from '@/lib/auth';
import { Plan } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  const rows = await Plan.find({}).sort({ sort_order: 1, price: 1 }).lean();
  return NextResponse.json(rows.map(p => ({ ...p, id: p._id })));
}
