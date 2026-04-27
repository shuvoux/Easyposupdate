export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requirePlatformAuth } from '@/lib/auth';
import { audit, getIp } from '@/lib/audit';
import { PlatformSetting } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  const rows = await PlatformSetting.find({}).lean();
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  if (out.smtp_password) out.smtp_password = '********';
  return NextResponse.json(out);
}

export async function PUT(req) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  const updates = await req.json() || {};
  for (const [k, v] of Object.entries(updates)) {
    if (k === 'smtp_password' && (v === '********' || v === '')) continue;
    await PlatformSetting.updateOne(
      { key: k },
      { $set: { key: k, value: v == null ? '' : String(v) } },
      { upsert: true }
    );
  }
  await audit(a.admin, 'settings.update', 'platform_settings', null, { keys: Object.keys(updates) }, getIp(req));
  return NextResponse.json({ ok: true });
}
