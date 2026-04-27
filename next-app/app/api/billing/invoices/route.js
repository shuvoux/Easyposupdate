export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Invoice } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const rows = await Invoice.find({ tenant_id: a.tenantId }).sort({ created_at: -1 }).limit(100).lean();
  return NextResponse.json(rows.map(r => ({ ...r, id: r._id })));
}
