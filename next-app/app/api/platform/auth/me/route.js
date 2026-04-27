export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requirePlatformAuth } from '@/lib/auth';
import { PlatformAdmin } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  const admin = await PlatformAdmin.findById(a.admin.id).select('-password').lean();
  if (!admin) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ ...admin, id: admin._id });
}
