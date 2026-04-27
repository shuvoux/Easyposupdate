import { Tenant } from '@/models';

const DEFAULT_SUBDOMAIN = process.env.DEFAULT_TENANT_SUBDOMAIN || 'default';

export function extractSubdomain(req) {
  const headerSub = (req.headers.get('x-tenant-subdomain') || '').trim().toLowerCase();
  if (headerSub) return headerSub;
  const host = (req.headers.get('host') || '').split(':')[0].toLowerCase();
  if (!host) return DEFAULT_SUBDOMAIN;
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host)) return DEFAULT_SUBDOMAIN;
  if (host === 'localhost' || host.endsWith('.localhost')) {
    const parts = host.split('.');
    if (parts.length >= 2 && parts[parts.length - 1] === 'localhost') return parts[0];
    return DEFAULT_SUBDOMAIN;
  }
  // Vercel preview/production hostnames: *.vercel.app — treat as default tenant.
  if (host.endsWith('.vercel.app')) return DEFAULT_SUBDOMAIN;
  const parts = host.split('.');
  if (parts.length < 3) return DEFAULT_SUBDOMAIN;
  const first = parts[0];
  if (first === 'www') return DEFAULT_SUBDOMAIN;
  return first;
}

export async function resolveTenant(req) {
  const subdomain = extractSubdomain(req);
  let tenant = await Tenant.findOne({ subdomain }).lean();
  // Fallback: if the extracted subdomain doesn't match any tenant,
  // try the default tenant. Useful for staging/preview URLs.
  if (!tenant && subdomain !== DEFAULT_SUBDOMAIN) {
    tenant = await Tenant.findOne({ subdomain: DEFAULT_SUBDOMAIN }).lean();
  }
  return { subdomain, tenant };
}
