export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requirePlatformAuth } from '@/lib/auth';
import { audit, getIp } from '@/lib/audit';
import { PlatformSetting } from '@/models';

export async function POST(req) {
  await connectDB();
  const a = requirePlatformAuth(req); if (a.error) return a.error;
  const { to } = await req.json() || {};
  if (!to) return NextResponse.json({ error: 'Recipient "to" required' }, { status: 400 });

  let nodemailer;
  try { nodemailer = (await import('nodemailer')).default; }
  catch { return NextResponse.json({ error: 'nodemailer not installed. Run: npm install nodemailer' }, { status: 500 }); }

  const rows = await PlatformSetting.find({}).lean();
  const s = Object.fromEntries(rows.map(r => [r.key, r.value]));
  if (!s.smtp_host || !s.smtp_port) return NextResponse.json({ error: 'SMTP host/port not configured' }, { status: 400 });
  const secure = String(s.smtp_secure || '').toLowerCase() === 'true' || Number(s.smtp_port) === 465;
  const transport = nodemailer.createTransport({
    host: s.smtp_host,
    port: Number(s.smtp_port),
    secure,
    auth: s.smtp_user ? { user: s.smtp_user, pass: s.smtp_password } : undefined,
  });
  const from = s.smtp_from_name
    ? `"${s.smtp_from_name}" <${s.smtp_from_email || s.smtp_user}>`
    : (s.smtp_from_email || s.smtp_user);
  try {
    await transport.sendMail({
      from, to,
      subject: 'EasyPOS SMTP test',
      text: 'If you can read this, your SMTP settings are working.',
      html: '<p>If you can read this, your <strong>SMTP settings are working</strong>.</p>',
    });
    await audit(a.admin, 'settings.test_email', 'platform_settings', null, { to }, getIp(req));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
