export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { Tenant } from '@/models';
import { normalizeSubdomain, isValidSubdomain, RESERVED_SUBDOMAINS } from '@/lib/subdomain';

export async function GET(req) {
  await connectDB();
  const { searchParams } = new URL(req.url);
  const sub = normalizeSubdomain(searchParams.get('subdomain'));
  if (!sub) return NextResponse.json({ available: false, reason: 'empty' });
  if (!isValidSubdomain(sub)) return NextResponse.json({ available: false, reason: 'invalid' });
  if (RESERVED_SUBDOMAINS.has(sub)) return NextResponse.json({ available: false, reason: 'reserved' });
  const exists = await Tenant.findOne({ subdomain: sub }).lean();
  return NextResponse.json({ available: !exists, reason: exists ? 'taken' : 'ok' });
}
