import jwt from 'jsonwebtoken';
import { NextResponse } from 'next/server';

export const JWT_SECRET = process.env.JWT_SECRET || 'easypos-secret-key-change-in-production';

export function signToken(payload, opts = { expiresIn: '24h' }) {
  return jwt.sign(payload, JWT_SECRET, opts);
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

export function getTokenFromRequest(req) {
  const header = req.headers.get('authorization') || '';
  if (!header) return null;
  return header.startsWith('Bearer ') ? header.slice(7) : header;
}

/**
 * Authenticate a Next.js route handler request.
 * Returns { user, tenantId } on success, or a NextResponse error on failure.
 */
export function requireAuth(req) {
  const token = getTokenFromRequest(req);
  if (!token) return { error: NextResponse.json({ error: 'No token provided' }, { status: 401 }) };
  const decoded = verifyToken(token);
  if (!decoded) return { error: NextResponse.json({ error: 'Invalid or expired token' }, { status: 401 }) };
  if (!decoded.tenant_id) return { error: NextResponse.json({ error: 'Token missing tenant context' }, { status: 401 }) };
  return { user: decoded, tenantId: decoded.tenant_id };
}

export function errorResponse(message, status = 500) {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Platform admin auth (owner panel).
 * Returns { admin } on success, or a NextResponse error on failure.
 */
export function requirePlatformAuth(req) {
  const token = getTokenFromRequest(req);
  if (!token) return { error: NextResponse.json({ error: 'No token provided' }, { status: 401 }) };
  const decoded = verifyToken(token);
  if (!decoded) return { error: NextResponse.json({ error: 'Invalid or expired token' }, { status: 401 }) };
  if (decoded.kind !== 'platform_admin') {
    return { error: NextResponse.json({ error: 'Platform admin token required' }, { status: 403 }) };
  }
  return { admin: decoded };
}
