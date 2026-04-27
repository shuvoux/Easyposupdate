const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'easypos-secret-key-change-in-production';

function auth(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (!header) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const token = header.startsWith('Bearer ') ? header.slice(7) : header;
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    // Expose tenant_id for route-level scoping. Prefer JWT claim (authoritative),
    // fall back to resolveTenant result if JWT predates multi-tenant migration.
    req.tenantId = decoded.tenant_id || (req.tenant && req.tenant.id) || null;
    if (!req.tenantId) {
      return res.status(401).json({ error: 'Token missing tenant context; please log in again' });
    }
    // If a tenant was resolved from subdomain, enforce JWT tenant matches it.
    if (req.tenant && req.tenant.id && decoded.tenant_id && req.tenant.id !== decoded.tenant_id) {
      return res.status(403).json({ error: 'Token does not belong to this tenant' });
    }
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function adminOnly(req, res, next) {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}

function managerOrAdmin(req, res, next) {
  if (req.user.role !== 'admin' && req.user.role !== 'manager') {
    return res.status(403).json({ error: 'Manager or admin access required' });
  }
  next();
}

module.exports = { auth, adminOnly, managerOrAdmin, JWT_SECRET };
