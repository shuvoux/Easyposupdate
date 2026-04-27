export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Employee } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get('page') || '1');
  const limit = parseInt(searchParams.get('limit') || '50');
  const is_active = searchParams.get('is_active');
  const filter = { tenant_id: a.tenantId };
  if (is_active !== null && is_active !== undefined) filter.is_active = is_active === '1' || is_active === 'true';
  const total = await Employee.countDocuments(filter);
  const employees = await Employee.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit).lean();
  return NextResponse.json({ data: employees.map(e => ({ ...e, id: e._id })), total, page, limit, totalPages: Math.ceil(total / limit) });
}

export async function POST(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;
  const body = await req.json();
  if (!body.name) return NextResponse.json({ error: 'Employee name is required' }, { status: 400 });
  const e = await Employee.create({ ...body, tenant_id: a.tenantId });
  return NextResponse.json({ ...e.toObject(), id: e._id }, { status: 201 });
}
