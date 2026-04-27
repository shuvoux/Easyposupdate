export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requirePlatformAuth } from '@/lib/auth';
import { PlatformAuditLog } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  const { searchParams } = new URL(req.url);
  const limit = Math.min(200, parseInt(searchParams.get('limit') || '50'));
  const rows = await PlatformAuditLog.find({}).sort({ created_at: -1 }).limit(limit).lean();
  return NextResponse.json(rows.map(r => ({ ...r, id: r._id })));
}
