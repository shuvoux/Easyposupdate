export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { User } from '@/models';

export async function PUT(req) {
  await connectDB();
  const a = requireAuth(req);
  if (a.error) return a.error;
  const { current_password, new_password } = await req.json();
  if (!current_password || !new_password) return NextResponse.json({ error: 'Both passwords required' }, { status: 400 });
  const user = await User.findById(a.user.id);
  if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });
  if (!bcrypt.compareSync(current_password, user.password)) return NextResponse.json({ error: 'Current password is incorrect' }, { status: 401 });
  user.password = bcrypt.hashSync(new_password, 10);
  await user.save();
  return NextResponse.json({ message: 'Password changed successfully' });
}
