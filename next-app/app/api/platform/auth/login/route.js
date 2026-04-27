export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { connectDB } from '@/lib/mongodb';
import { signToken } from '@/lib/auth';
import { PlatformAdmin } from '@/models';
import { ensureSeeded } from '@/lib/seed';

export async function POST(req) {
  await connectDB();
  await ensureSeeded();
  const { username, password } = await req.json();
  if (!username || !password) {
    return NextResponse.json({ error: 'username and password required' }, { status: 400 });
  }
  const admin = await PlatformAdmin.findOne({
    $or: [{ username }, { email: username }],
    is_active: true,
  }).lean();
  if (!admin) return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
  if (!bcrypt.compareSync(password, admin.password)) {
    return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
  }
  await PlatformAdmin.updateOne({ _id: admin._id }, { last_login_at: new Date() });
  const token = signToken({
    kind: 'platform_admin',
    id: admin._id,
    username: admin.username,
    full_name: admin.full_name,
    is_super: !!admin.is_super,
  }, { expiresIn: '12h' });
  const { password: _p, ...safe } = admin;
  return NextResponse.json({ token, admin: { ...safe, id: admin._id } });
}
