export const RESERVED_SUBDOMAINS = new Set([
  'www', 'api', 'app', 'owner', 'admin', 'mail', 'smtp', 'ftp',
  'default', 'public', 'platform', 'billing', 'docs', 'blog',
  'static', 'cdn', 'media', 'assets', 'status', 'support',
]);

export function normalizeSubdomain(s) {
  return String(s || '').trim().toLowerCase();
}

export function isValidSubdomain(s) {
  return /^[a-z0-9]([a-z0-9-]{1,28}[a-z0-9])?$/.test(s);
}
