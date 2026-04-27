const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const nodemailer = require('nodemailer');
const db = require('../db');
const { JWT_SECRET } = require('../middleware/auth');

function getSmtpSettings() {
  const rows = db.prepare('SELECT key, value FROM platform_settings').all();
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

function buildTransport(s) {
  if (!s.smtp_host || !s.smtp_port) throw new Error('SMTP host/port not configured');
  const secure = String(s.smtp_secure || '').toLowerCase() === 'true' || Number(s.smtp_port) === 465;
  return nodemailer.createTransport({
    host: s.smtp_host,
    port: Number(s.smtp_port),
    secure,
    auth: s.smtp_user ? { user: s.smtp_user, pass: s.smtp_password } : undefined,
  });
}

const router = express.Router();

// ---------- Platform auth middleware ----------
function platformAuth(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (!header) return res.status(401).json({ error: 'No token provided' });
    const token = header.startsWith('Bearer ') ? header.slice(7) : header;
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.kind !== 'platform_admin') {
      return res.status(403).json({ error: 'Platform admin token required' });
    }
    req.platformAdmin = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function audit(req, action, target_type, target_id, meta) {
  try {
    db.prepare(`
      INSERT INTO platform_audit_log (id, actor_type, actor_id, action, target_type, target_id, tenant_id, meta, ip)
      VALUES (?, 'platform_admin', ?, ?, ?, ?, ?, ?, ?)
    `).run(
      uuidv4(),
      req.platformAdmin?.id || null,
      action,
      target_type || null,
      target_id || null,
      (meta && meta.tenant_id) || null,
      meta ? JSON.stringify(meta) : null,
      req.ip || null,
    );
  } catch (e) { /* swallow */ }
}

// ---------- AUTH ----------
// POST /api/platform/auth/login  { username, password }
router.post('/auth/login', (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) return res.status(400).json({ error: 'username and password required' });
    const admin = db.prepare('SELECT * FROM platform_admins WHERE (username = ? OR email = ?) AND is_active = 1').get(username, username);
    if (!admin) return res.status(401).json({ error: 'Invalid credentials' });
    if (!bcrypt.compareSync(password, admin.password)) return res.status(401).json({ error: 'Invalid credentials' });

    db.prepare("UPDATE platform_admins SET last_login_at = datetime('now') WHERE id = ?").run(admin.id);

    const token = jwt.sign(
      { kind: 'platform_admin', id: admin.id, username: admin.username, full_name: admin.full_name, is_super: !!admin.is_super },
      JWT_SECRET,
      { expiresIn: '12h' }
    );
    const { password: _p, ...safe } = admin;
    res.json({ token, admin: safe });
  } catch (err) {
    console.error('Platform login error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/platform/auth/me
router.get('/auth/me', platformAuth, (req, res) => {
  const admin = db.prepare('SELECT id, username, email, full_name, is_super, is_active, last_login_at, created_at FROM platform_admins WHERE id = ?').get(req.platformAdmin.id);
  res.json(admin);
});

// ---------- DASHBOARD ----------
// GET /api/platform/dashboard
router.get('/dashboard', platformAuth, (_req, res) => {
  try {
    const totals = db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM tenants) AS total_tenants,
        (SELECT COUNT(*) FROM tenants WHERE status = 'trial') AS trial_tenants,
        (SELECT COUNT(*) FROM tenants WHERE status = 'active') AS active_tenants,
        (SELECT COUNT(*) FROM tenants WHERE status = 'suspended') AS suspended_tenants,
        (SELECT COUNT(*) FROM tenants WHERE status = 'canceled') AS canceled_tenants,
        (SELECT COUNT(*) FROM coupons WHERE is_active = 1) AS active_coupons
    `).get();

    // MRR (sum of active paid subscription amounts)
    const mrrRow = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) AS mrr
      FROM subscriptions
      WHERE status = 'active'
    `).get();

    // Signups last 30 days
    const signups = db.prepare(`
      SELECT date(created_at) AS day, COUNT(*) AS count
      FROM tenants
      WHERE created_at >= date('now', '-30 days')
      GROUP BY date(created_at)
      ORDER BY day
    `).all();

    res.json({ ...totals, mrr: mrrRow.mrr || 0, signups_last_30_days: signups });
  } catch (err) {
    console.error('Platform dashboard error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// ---------- TENANTS ----------
// GET /api/platform/tenants?search=&status=&page=&limit=
router.get('/tenants', platformAuth, (req, res) => {
  try {
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '').trim();
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, parseInt(req.query.limit) || 25);
    const offset = (page - 1) * limit;

    const where = [];
    const params = [];
    if (search) {
      where.push('(name LIKE ? OR subdomain LIKE ? OR owner_email LIKE ?)');
      const s = `%${search}%`;
      params.push(s, s, s);
    }
    if (status) { where.push('status = ?'); params.push(status); }
    const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';

    const total = db.prepare(`SELECT COUNT(*) AS c FROM tenants ${whereSql}`).get(...params).c;
    const rows = db.prepare(`
      SELECT t.*, p.name AS plan_name, p.code AS plan_code,
             (SELECT COUNT(*) FROM users u WHERE u.tenant_id = t.id) AS user_count
      FROM tenants t
      LEFT JOIN plans p ON p.id = t.plan_id
      ${whereSql}
      ORDER BY t.created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset);

    res.json({ data: rows, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    console.error('List tenants error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/platform/tenants/:id
router.get('/tenants/:id', platformAuth, (req, res) => {
  const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.params.id);
  if (!tenant) return res.status(404).json({ error: 'Tenant not found' });
  const subscription = db.prepare(`
    SELECT s.*, p.name AS plan_name, p.code AS plan_code
    FROM subscriptions s LEFT JOIN plans p ON p.id = s.plan_id
    WHERE s.tenant_id = ?
    ORDER BY s.created_at DESC LIMIT 1
  `).get(req.params.id);
  const counts = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM users WHERE tenant_id = ?) AS users,
      (SELECT COUNT(*) FROM products WHERE tenant_id = ?) AS products,
      (SELECT COUNT(*) FROM sales WHERE tenant_id = ?) AS sales,
      (SELECT COALESCE(SUM(total_amount), 0) FROM sales WHERE tenant_id = ?) AS revenue
  `).get(req.params.id, req.params.id, req.params.id, req.params.id);
  res.json({ ...tenant, subscription, stats: counts });
});

// PATCH /api/platform/tenants/:id  { status?, name?, owner_email?, plan_id?, trial_ends_at?, currency?, notes? }
router.patch('/tenants/:id', platformAuth, (req, res) => {
  try {
    const allowed = ['status','name','owner_email','owner_name','owner_phone','plan_id','trial_ends_at','currency','notes'];
    const fields = [];
    const vals = [];
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        fields.push(`${key} = ?`);
        vals.push(req.body[key]);
      }
    }
    if (!fields.length) return res.status(400).json({ error: 'No valid fields' });
    vals.push(req.params.id);
    db.prepare(`UPDATE tenants SET ${fields.join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...vals);
    audit(req, 'tenant.update', 'tenant', req.params.id, { tenant_id: req.params.id, fields: req.body });
    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.params.id);
    res.json(tenant);
  } catch (err) {
    console.error('Update tenant error:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/platform/tenants/:id/suspend
router.post('/tenants/:id/suspend', platformAuth, (req, res) => {
  db.prepare("UPDATE tenants SET status = 'suspended', updated_at = datetime('now') WHERE id = ?").run(req.params.id);
  audit(req, 'tenant.suspend', 'tenant', req.params.id, { tenant_id: req.params.id });
  res.json({ ok: true });
});

// POST /api/platform/tenants/:id/activate
router.post('/tenants/:id/activate', platformAuth, (req, res) => {
  db.prepare("UPDATE tenants SET status = 'active', updated_at = datetime('now') WHERE id = ?").run(req.params.id);
  audit(req, 'tenant.activate', 'tenant', req.params.id, { tenant_id: req.params.id });
  res.json({ ok: true });
});

// POST /api/platform/tenants/:id/extend-trial  { days }
router.post('/tenants/:id/extend-trial', platformAuth, (req, res) => {
  try {
    const days = Math.max(1, parseInt(req.body?.days) || 7);
    const t = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.params.id);
    if (!t) return res.status(404).json({ error: 'Tenant not found' });
    const base = t.trial_ends_at && t.trial_ends_at > new Date().toISOString() ? new Date(t.trial_ends_at) : new Date();
    const newEnd = new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
    db.prepare("UPDATE tenants SET trial_ends_at = ?, status = 'trial', updated_at = datetime('now') WHERE id = ?")
      .run(newEnd.toISOString(), req.params.id);
    audit(req, 'tenant.extend_trial', 'tenant', req.params.id, { tenant_id: req.params.id, days, new_end: newEnd.toISOString() });
    res.json({ ok: true, trial_ends_at: newEnd.toISOString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/platform/tenants/:id/impersonate
// Mints a tenant-scoped JWT so the platform admin can "open" the tenant as its admin.
router.post('/tenants/:id/impersonate', platformAuth, (req, res) => {
  try {
    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.params.id);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });
    // Find an admin user in this tenant, else any active user
    let user = db.prepare("SELECT * FROM users WHERE tenant_id = ? AND role = 'admin' AND is_active = 1 ORDER BY created_at LIMIT 1").get(tenant.id);
    if (!user) user = db.prepare('SELECT * FROM users WHERE tenant_id = ? AND is_active = 1 ORDER BY created_at LIMIT 1').get(tenant.id);
    if (!user) return res.status(404).json({ error: 'No active users in this tenant' });

    // Get permissions from role
    let permissions = [];
    if (user.role_id) {
      const role = db.prepare('SELECT permissions FROM roles WHERE id = ?').get(user.role_id);
      if (role) { try { permissions = JSON.parse(role.permissions); } catch {} }
    }
    if (!permissions.length) {
      permissions = ['dashboard','pos','products','categories','brands','suppliers','sales','purchases','customers','expenses','transactions','employees','reports','settings','roles','user_access'];
    }

    const token = jwt.sign(
      {
        id: user.id,
        username: user.username,
        role: user.role,
        full_name: user.full_name,
        tenant_id: tenant.id,
        tenant_subdomain: tenant.subdomain,
        permissions,
        impersonated_by: req.platformAdmin.id,
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    audit(req, 'tenant.impersonate', 'tenant', tenant.id, { tenant_id: tenant.id, impersonated_user_id: user.id });
    res.json({ token, user: { id: user.id, username: user.username, full_name: user.full_name }, tenant });
  } catch (err) {
    console.error('Impersonate error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ---------- PLANS ----------
router.get('/plans', platformAuth, (_req, res) => {
  const rows = db.prepare('SELECT * FROM plans ORDER BY sort_order, price').all();
  res.json(rows.map((p) => ({ ...p, features: safeParse(p.features) })));
});

router.patch('/plans/:id', platformAuth, (req, res) => {
  const allowed = ['name','description','price','currency','interval','trial_days','features','is_active','sort_order'];
  const fields = [];
  const vals = [];
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      fields.push(`${key} = ?`);
      vals.push(key === 'features' && typeof req.body[key] !== 'string' ? JSON.stringify(req.body[key]) : req.body[key]);
    }
  }
  if (!fields.length) return res.status(400).json({ error: 'No fields' });
  vals.push(req.params.id);
  db.prepare(`UPDATE plans SET ${fields.join(', ')} WHERE id = ?`).run(...vals);
  audit(req, 'plan.update', 'plan', req.params.id, { fields: req.body });
  res.json(db.prepare('SELECT * FROM plans WHERE id = ?').get(req.params.id));
});

// ---------- COUPONS ----------
router.get('/coupons', platformAuth, (_req, res) => {
  const rows = db.prepare('SELECT * FROM coupons ORDER BY created_at DESC').all();
  res.json(rows);
});

router.post('/coupons', platformAuth, (req, res) => {
  try {
    const { code, description, discount_type, discount_value, max_redemptions, applicable_plan_id, expires_at, is_active } = req.body || {};
    if (!code || !discount_type || discount_value == null) {
      return res.status(400).json({ error: 'code, discount_type and discount_value are required' });
    }
    if (!['percent','fixed','free_days'].includes(discount_type)) {
      return res.status(400).json({ error: 'Invalid discount_type' });
    }
    const id = uuidv4();
    db.prepare(`
      INSERT INTO coupons (id, code, description, discount_type, discount_value, max_redemptions, applicable_plan_id, expires_at, is_active, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, String(code).trim(), description || null, discount_type, Number(discount_value),
      max_redemptions || null, applicable_plan_id || null, expires_at || null, is_active === false ? 0 : 1,
      req.platformAdmin.id);
    audit(req, 'coupon.create', 'coupon', id, { code });
    res.status(201).json(db.prepare('SELECT * FROM coupons WHERE id = ?').get(id));
  } catch (err) {
    if (String(err.message || '').includes('UNIQUE')) return res.status(409).json({ error: 'Coupon code already exists' });
    res.status(500).json({ error: err.message });
  }
});

router.patch('/coupons/:id', platformAuth, (req, res) => {
  const allowed = ['description','discount_type','discount_value','max_redemptions','applicable_plan_id','expires_at','is_active'];
  const fields = [];
  const vals = [];
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      fields.push(`${key} = ?`);
      vals.push(req.body[key]);
    }
  }
  if (!fields.length) return res.status(400).json({ error: 'No fields' });
  vals.push(req.params.id);
  db.prepare(`UPDATE coupons SET ${fields.join(', ')} WHERE id = ?`).run(...vals);
  audit(req, 'coupon.update', 'coupon', req.params.id, req.body);
  res.json(db.prepare('SELECT * FROM coupons WHERE id = ?').get(req.params.id));
});

router.delete('/coupons/:id', platformAuth, (req, res) => {
  db.prepare('DELETE FROM coupons WHERE id = ?').run(req.params.id);
  audit(req, 'coupon.delete', 'coupon', req.params.id, {});
  res.json({ ok: true });
});

// ---------- PAYMENT GATEWAYS ----------
router.get('/gateways', platformAuth, (_req, res) => {
  const rows = db.prepare('SELECT * FROM payment_gateways ORDER BY created_at').all();
  res.json(rows.map((r) => ({ ...r, credentials: maskCredentials(safeParse(r.credentials)), supported_currencies: safeParse(r.supported_currencies) })));
});

router.post('/gateways', platformAuth, (req, res) => {
  try {
    const { provider, display_name, credentials, mode, supported_currencies, is_active, is_default } = req.body || {};
    if (!provider || !display_name) return res.status(400).json({ error: 'provider and display_name required' });
    if (!['stripe','sslcommerz','bkash'].includes(provider)) return res.status(400).json({ error: 'Invalid provider' });

    const id = uuidv4();
    if (is_default) db.prepare('UPDATE payment_gateways SET is_default = 0').run();

    db.prepare(`
      INSERT INTO payment_gateways (id, provider, display_name, credentials, mode, supported_currencies, is_active, is_default)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, provider, display_name,
      JSON.stringify(credentials || {}),
      mode || 'sandbox',
      JSON.stringify(supported_currencies || ['USD']),
      is_active ? 1 : 0,
      is_default ? 1 : 0,
    );
    audit(req, 'gateway.create', 'gateway', id, { provider, display_name });
    res.status(201).json(db.prepare('SELECT * FROM payment_gateways WHERE id = ?').get(id));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/gateways/:id', platformAuth, (req, res) => {
  const { display_name, credentials, mode, supported_currencies, is_active, is_default } = req.body || {};
  if (is_default) db.prepare('UPDATE payment_gateways SET is_default = 0').run();
  const fields = []; const vals = [];
  if (display_name !== undefined) { fields.push('display_name = ?'); vals.push(display_name); }
  if (credentials !== undefined)  { fields.push('credentials = ?');  vals.push(JSON.stringify(credentials)); }
  if (mode !== undefined)         { fields.push('mode = ?');         vals.push(mode); }
  if (supported_currencies !== undefined) { fields.push('supported_currencies = ?'); vals.push(JSON.stringify(supported_currencies)); }
  if (is_active !== undefined)    { fields.push('is_active = ?');    vals.push(is_active ? 1 : 0); }
  if (is_default !== undefined)   { fields.push('is_default = ?');   vals.push(is_default ? 1 : 0); }
  if (!fields.length) return res.status(400).json({ error: 'No fields' });
  fields.push("updated_at = datetime('now')");
  vals.push(req.params.id);
  db.prepare(`UPDATE payment_gateways SET ${fields.join(', ')} WHERE id = ?`).run(...vals);
  audit(req, 'gateway.update', 'gateway', req.params.id, req.body);
  res.json(db.prepare('SELECT * FROM payment_gateways WHERE id = ?').get(req.params.id));
});

router.delete('/gateways/:id', platformAuth, (req, res) => {
  db.prepare('DELETE FROM payment_gateways WHERE id = ?').run(req.params.id);
  audit(req, 'gateway.delete', 'gateway', req.params.id, {});
  res.json({ ok: true });
});

// ---------- PLATFORM SETTINGS (SMTP etc.) ----------
router.get('/settings', platformAuth, (_req, res) => {
  const rows = db.prepare('SELECT key, value FROM platform_settings').all();
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  // Never send raw SMTP password
  if (out.smtp_password) out.smtp_password = out.smtp_password ? '********' : '';
  res.json(out);
});

router.put('/settings', platformAuth, (req, res) => {
  try {
    const updates = req.body || {};
    const upsert = db.prepare(`
      INSERT INTO platform_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
    `);
    for (const [k, v] of Object.entries(updates)) {
      // Do not overwrite smtp_password with the masked placeholder
      if (k === 'smtp_password' && (v === '********' || v === '')) continue;
      upsert.run(k, v == null ? '' : String(v));
    }
    audit(req, 'settings.update', 'platform_settings', null, { keys: Object.keys(updates) });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /settings/test-email  { to }
router.post('/settings/test-email', platformAuth, async (req, res) => {
  try {
    const { to } = req.body || {};
    if (!to) return res.status(400).json({ error: 'Recipient "to" required' });
    const s = getSmtpSettings();
    const transport = buildTransport(s);
    const from = s.smtp_from_name
      ? `"${s.smtp_from_name}" <${s.smtp_from_email || s.smtp_user}>`
      : (s.smtp_from_email || s.smtp_user);
    await transport.sendMail({
      from,
      to,
      subject: 'EasyPOS SMTP test',
      text: 'If you can read this, your SMTP settings are working.',
      html: '<p>If you can read this, your <strong>SMTP settings are working</strong>.</p>',
    });
    audit(req, 'settings.test_email', 'platform_settings', null, { to });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- AUDIT LOG ----------
router.get('/audit-log', platformAuth, (req, res) => {
  const limit = Math.min(200, parseInt(req.query.limit) || 50);
  const rows = db.prepare('SELECT * FROM platform_audit_log ORDER BY created_at DESC LIMIT ?').all(limit);
  res.json(rows.map((r) => ({ ...r, meta: safeParse(r.meta) })));
});

function safeParse(s) { try { return JSON.parse(s); } catch { return s; } }
function maskCredentials(creds) {
  if (!creds || typeof creds !== 'object') return {};
  const out = {};
  for (const [k, v] of Object.entries(creds)) {
    if (typeof v === 'string' && v.length > 4) out[k] = v.slice(0, 4) + '…' + v.slice(-2);
    else out[k] = '***';
  }
  return out;
}

module.exports = router;
