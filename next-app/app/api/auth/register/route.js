export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { connectDB } from '@/lib/mongodb';
import { resolveTenant } from '@/lib/tenant';
import { User } from '@/models';

export async function POST(req) {
  try {
    await connectDB();
    const body = await req.json();
    const { username, email, password, role, full_name, phone } = body;
    if (!username || !password) return NextResponse.json({ error: 'Username and password are required' }, { status: 400 });

    const { tenant } = await resolveTenant(req);
    if (!tenant) return NextResponse.json({ error: 'Unknown tenant' }, { status: 404 });

    const dup = await User.findOne({ tenant_id: tenant._id, username });
    if (dup) return NextResponse.json({ error: 'Username already exists' }, { status: 409 });

    const user = await User.create({
      tenant_id: tenant._id, username, email: email || null,
      password: bcrypt.hashSync(password, 10),
      role: role || 'cashier', full_name: full_name || null, phone: phone || null,
    });
    const { password: _, ...safe } = user.toObject();
    return NextResponse.json({ ...safe, id: user._id }, { status: 201 });
  } catch (err) {
    console.error('Register error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
