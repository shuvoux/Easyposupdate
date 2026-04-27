import { PlatformAuditLog } from '@/models';

export async function audit(admin, action, target_type, target_id, meta, ip) {
  try {
    await PlatformAuditLog.create({
      actor_type: admin ? 'platform_admin' : 'system',
      actor_id: admin?.id || null,
      action,
      target_type: target_type || null,
      target_id: target_id || null,
      tenant_id: (meta && meta.tenant_id) || null,
      meta: meta || null,
      ip: ip || null,
    });
  } catch (e) { /* swallow */ }
}

export function getIp(req) {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || req.headers.get('x-real-ip')
    || null;
}

export function maskCredentials(creds) {
  if (!creds || typeof creds !== 'object') return {};
  const out = {};
  for (const [k, v] of Object.entries(creds)) {
    if (typeof v === 'string' && v.length > 4) out[k] = v.slice(0, 4) + '…' + v.slice(-2);
    else out[k] = '***';
  }
  return out;
}
