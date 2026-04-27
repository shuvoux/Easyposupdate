export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Setting } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const rows = await Setting.find({ tenant_id: a.tenantId }).lean();
  const settings = {};
  for (const r of rows) settings[r.key] = r.value;
  return NextResponse.json(settings);
}

export async function PUT(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const updates = await req.json();
  if (!updates || typeof updates !== 'object') return NextResponse.json({ error: 'Settings object is required' }, { status: 400 });
  const ops = Object.entries(updates).map(([key, value]) => ({
    updateOne: {
      filter: { tenant_id: a.tenantId, key },
      update: { $set: { value: String(value) }, $setOnInsert: { tenant_id: a.tenantId, key } },
      upsert: true,
    },
  }));
  if (ops.length) await Setting.bulkWrite(ops);
  const rows = await Setting.find({ tenant_id: a.tenantId }).lean();
  const settings = {};
  for (const r of rows) settings[r.key] = r.value;
  return NextResponse.json(settings);
}
