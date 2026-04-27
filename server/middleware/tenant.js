const db = require('../db');

/**
 * Extract tenant subdomain from a request.
 *
 * Resolution order:
 *   1. Explicit x-tenant-subdomain header (dev / SSR / tooling)
 *   2. Subdomain from Host header (acme.example.com -> "acme")
 *   3. Fallback to "default" (the Legacy Shop tenant)
 *
 * The APEX_DOMAINS env var lists the marketing/root domains that should NOT
 * be treated as tenant subdomains (e.g. "easypos.com,www.easypos.com").
 */
function extractSubdomain(req) {
  const headerSub = (req.headers['x-tenant-subdomain'] || '').trim().toLowerCase();
  if (headerSub) return headerSub;

  const host = (req.headers.host || '').split(':')[0].toLowerCase();
  if (!host) return 'default';

  // Pure IP or localhost -> no subdomain
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host)) return 'default';
  if (host === 'localhost' || host.endsWith('.localhost')) {
    // Support acme.localhost in dev
    const parts = host.split('.');
    if (parts.length >= 2 && parts[parts.length - 1] === 'localhost') {
      return parts[0];
    }
    return 'default';
  }

  const apexList = (process.env.APEX_DOMAINS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (apexList.includes(host)) return 'default';

  // Split host into labels. For "acme.easypos.com" -> ["acme","easypos","com"]
  // We treat the first label as subdomain if there are 3+ labels and it's not "www".
  const parts = host.split('.');
  if (parts.length < 3) return 'default';
  const first = parts[0];
  if (first === 'www') return 'default';
  return first;
}

/**
 * Resolve the tenant for this request (best-effort; non-blocking).
 * Attaches req.tenant if found; otherwise leaves it undefined.
 */
function resolveTenant(req, _res, next) {
  const subdomain = extractSubdomain(req);
  req.tenantSubdomain = subdomain;
  try {
    const tenant = db
      .prepare('SELECT * FROM tenants WHERE subdomain = ?')
      .get(subdomain);
    if (tenant) req.tenant = tenant;
  } catch (_e) {
    // Table might be missing on first boot; swallow
  }
  next();
}

/**
 * Block the request unless a tenant is resolved and in a usable state.
 * Trial tenants whose trial_ends_at is in the past are surfaced as "past_due".
 */
function requireTenant(req, res, next) {
  if (!req.tenant) {
    return res.status(404).json({ error: 'Unknown tenant subdomain', subdomain: req.tenantSubdomain });
  }
  const t = req.tenant;
  // Auto-transition trial -> past_due when expired (non-destructive: we just block)
  if (t.status === 'trial' && t.trial_ends_at && t.trial_ends_at < new Date().toISOString()) {
    return res.status(402).json({
      error: 'Trial expired. Please subscribe to continue.',
      code: 'TRIAL_EXPIRED',
      tenant_status: 'past_due',
    });
  }
  if (t.status === 'suspended') {
    return res.status(403).json({ error: 'Tenant is suspended. Contact support.', code: 'TENANT_SUSPENDED' });
  }
  if (t.status === 'canceled') {
    return res.status(403).json({ error: 'Tenant is canceled.', code: 'TENANT_CANCELED' });
  }
  if (t.status === 'past_due') {
    // Allow read-only? For now block; billing page is mounted on a public route to allow payment.
    return res.status(402).json({ error: 'Payment past due. Please update billing.', code: 'PAST_DUE' });
  }
  next();
}

/**
 * Require that the authenticated user (from JWT) belongs to the resolved tenant.
 * Must run AFTER both resolveTenant and the auth middleware.
 */
function requireSameTenant(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  if (!req.tenant) return res.status(404).json({ error: 'Unknown tenant' });
  if (req.user.tenant_id && req.user.tenant_id !== req.tenant.id) {
    return res.status(403).json({ error: 'Token does not belong to this tenant' });
  }
  // Surface tenant_id for downstream handlers that read req.tenantId
  req.tenantId = req.tenant.id;
  next();
}

module.exports = { extractSubdomain, resolveTenant, requireTenant, requireSameTenant };
