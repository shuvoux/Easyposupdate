const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

// Reserved subdomains that cannot be used by tenants
const RESERVED_SUBDOMAINS = new Set([
  'www', 'api', 'app', 'owner', 'admin', 'mail', 'smtp', 'ftp',
  'default', 'public', 'platform', 'billing', 'docs', 'blog',
  'static', 'cdn', 'media', 'assets', 'status', 'support',
]);

function normalizeSubdomain(s) {
  return String(s || '').trim().toLowerCase();
}

function isValidSubdomain(s) {
  return /^[a-z0-9]([a-z0-9-]{1,28}[a-z0-9])?$/.test(s);
}

// GET /api/public/plans  -> public list of active plans
router.get('/plans', (_req, res) => {
  try {
    const plans = db.prepare('SELECT * FROM plans WHERE is_active = 1 ORDER BY sort_order, price').all();
    res.json(plans.map((p) => ({ ...p, features: safeParse(p.features) })));
  } catch (err) {
    console.error('Plans error:', err);
    res.status(500).json({ error: 'Failed to fetch plans' });
  }
});

// GET /api/public/subdomain-available?subdomain=acme
router.get('/subdomain-available', (req, res) => {
  const sub = normalizeSubdomain(req.query.subdomain);
  if (!sub) return res.json({ available: false, reason: 'empty' });
  if (!isValidSubdomain(sub)) return res.json({ available: false, reason: 'invalid' });
  if (RESERVED_SUBDOMAINS.has(sub)) return res.json({ available: false, reason: 'reserved' });
  const exists = db.prepare('SELECT id FROM tenants WHERE subdomain = ?').get(sub);
  res.json({ available: !exists, reason: exists ? 'taken' : 'ok' });
});

// POST /api/public/validate-coupon  { code, plan_code? }
router.post('/validate-coupon', (req, res) => {
  try {
    const code = String(req.body?.code || '').trim();
    if (!code) return res.status(400).json({ error: 'Coupon code required' });
    const coupon = db.prepare('SELECT * FROM coupons WHERE code = ? AND is_active = 1').get(code);
    if (!coupon) return res.status(404).json({ valid: false, error: 'Invalid coupon' });
    if (coupon.expires_at && coupon.expires_at < new Date().toISOString()) {
      return res.status(400).json({ valid: false, error: 'Coupon expired' });
    }
    if (coupon.max_redemptions && coupon.used_count >= coupon.max_redemptions) {
      return res.status(400).json({ valid: false, error: 'Coupon fully redeemed' });
    }
    res.json({
      valid: true,
      coupon: {
        code: coupon.code,
        discount_type: coupon.discount_type,
        discount_value: coupon.discount_value,
        description: coupon.description,
      },
    });
  } catch (err) {
    console.error('Validate coupon error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/public/signup
// body: { business_name, subdomain, owner_name, owner_email, owner_phone?, password, currency?, coupon_code? }
router.post('/signup', (req, res) => {
  try {
    const {
      business_name,
      subdomain: rawSubdomain,
      owner_name,
      owner_email,
      owner_phone,
      password,
      currency,
      coupon_code,
    } = req.body || {};

    if (!business_name || !rawSubdomain || !owner_email || !password) {
      return res.status(400).json({ error: 'business_name, subdomain, owner_email, and password are required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const subdomain = normalizeSubdomain(rawSubdomain);
    if (!isValidSubdomain(subdomain)) {
      return res.status(400).json({ error: 'Invalid subdomain format' });
    }
    if (RESERVED_SUBDOMAINS.has(subdomain)) {
      return res.status(400).json({ error: 'That subdomain is reserved' });
    }

    const existingTenant = db.prepare('SELECT id FROM tenants WHERE subdomain = ?').get(subdomain);
    if (existingTenant) {
      return res.status(409).json({ error: 'Subdomain already taken' });
    }

    const trialPlan = db.prepare("SELECT * FROM plans WHERE code = 'trial'").get();
    if (!trialPlan) {
      return res.status(500).json({ error: 'Trial plan not configured' });
    }

    // Optional coupon: free_days extends trial
    let coupon = null;
    let extraDays = 0;
    if (coupon_code) {
      coupon = db.prepare('SELECT * FROM coupons WHERE code = ? AND is_active = 1').get(coupon_code);
      if (!coupon) {
        return res.status(400).json({ error: 'Invalid coupon code' });
      }
      if (coupon.expires_at && coupon.expires_at < new Date().toISOString()) {
        return res.status(400).json({ error: 'Coupon expired' });
      }
      if (coupon.max_redemptions && coupon.used_count >= coupon.max_redemptions) {
        return res.status(400).json({ error: 'Coupon fully redeemed' });
      }
      if (coupon.discount_type === 'free_days') extraDays = Math.max(0, Number(coupon.discount_value) || 0);
    }

    const tenantId = uuidv4();
    const userId = uuidv4();
    const subscriptionId = uuidv4();
    const now = new Date();
    const trialEnds = new Date(now.getTime() + (trialPlan.trial_days + extraDays) * 24 * 60 * 60 * 1000);
    const hashedPassword = bcrypt.hashSync(password, 10);

    const trx = db.transaction(() => {
      // 1. Create tenant
      db.prepare(`
        INSERT INTO tenants (id, name, subdomain, owner_email, owner_name, owner_phone, status, trial_ends_at, plan_id, currency)
        VALUES (?, ?, ?, ?, ?, ?, 'trial', ?, ?, ?)
      `).run(
        tenantId,
        business_name,
        subdomain,
        owner_email,
        owner_name || null,
        owner_phone || null,
        trialEnds.toISOString(),
        trialPlan.id,
        currency || 'USD'
      );

      // 2. Seed default roles for this tenant
      const allMenus = JSON.stringify(['dashboard','pos','products','categories','brands','suppliers','sales','purchases','customers','expenses','transactions','employees','reports','settings','roles','user_access']);
      const cashierMenus = JSON.stringify(['dashboard','pos','sales']);
      const managerMenus = JSON.stringify(['dashboard','pos','products','categories','brands','suppliers','sales','purchases','customers','expenses','transactions','reports']);
      const adminRoleId = uuidv4();
      const insRole = db.prepare('INSERT INTO roles (id, tenant_id, name, description, permissions) VALUES (?, ?, ?, ?, ?)');
      insRole.run(adminRoleId, tenantId, 'Admin', 'Full access to all features', allMenus);
      insRole.run(uuidv4(), tenantId, 'Manager', 'Access to most features except settings and user management', managerMenus);
      insRole.run(uuidv4(), tenantId, 'Cashier', 'Basic POS and sales access', cashierMenus);

      // 3. Create admin user for this tenant
      db.prepare(`
        INSERT INTO users (id, tenant_id, username, email, password, role, role_id, full_name, is_active)
        VALUES (?, ?, ?, ?, ?, 'admin', ?, ?, 1)
      `).run(userId, tenantId, 'admin', owner_email, hashedPassword, adminRoleId, owner_name || 'Owner');

      // 4. Create trialing subscription
      db.prepare(`
        INSERT INTO subscriptions (id, tenant_id, plan_id, status, current_period_start, current_period_end, amount, currency, coupon_id)
        VALUES (?, ?, ?, 'trialing', ?, ?, ?, ?, ?)
      `).run(
        subscriptionId,
        tenantId,
        trialPlan.id,
        now.toISOString(),
        trialEnds.toISOString(),
        trialPlan.price,
        trialPlan.currency,
        coupon ? coupon.id : null
      );

      // 5. Record coupon redemption if used
      if (coupon) {
        db.prepare('INSERT INTO coupon_redemptions (id, coupon_id, tenant_id, subscription_id) VALUES (?, ?, ?, ?)')
          .run(uuidv4(), coupon.id, tenantId, subscriptionId);
        db.prepare('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?').run(coupon.id);
      }

      // 6. Seed default settings for this tenant
      const defaultSettings = [
        { key: 'company_name', value: business_name },
        { key: 'currency', value: currency || 'USD' },
        { key: 'invoice_prefix', value: 'INV-' },
        { key: 'purchase_prefix', value: 'PUR-' },
      ];
      const insSetting = db.prepare('INSERT INTO settings (id, tenant_id, key, value) VALUES (?, ?, ?, ?)');
      for (const s of defaultSettings) {
        insSetting.run(uuidv4(), tenantId, s.key, s.value);
      }

      // 7. Audit log
      db.prepare(`
        INSERT INTO platform_audit_log (id, actor_type, actor_id, action, target_type, target_id, tenant_id, meta, ip)
        VALUES (?, 'system', NULL, 'tenant.signup', 'tenant', ?, ?, ?, ?)
      `).run(uuidv4(), tenantId, tenantId, JSON.stringify({ subdomain, business_name, coupon_code: coupon_code || null }), req.ip || null);
    });
    trx();

    // Issue JWT scoped to new tenant
    const token = jwt.sign(
      {
        id: userId,
        username: 'admin',
        role: 'admin',
        full_name: owner_name || 'Owner',
        tenant_id: tenantId,
        tenant_subdomain: subdomain,
        permissions: ['dashboard','pos','products','categories','brands','suppliers','sales','purchases','customers','expenses','transactions','employees','reports','settings','roles','user_access'],
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.status(201).json({
      message: 'Tenant created. Welcome to EasyPOS!',
      tenant: {
        id: tenantId,
        name: business_name,
        subdomain,
        status: 'trial',
        trial_ends_at: trialEnds.toISOString(),
      },
      token,
      login_url: buildTenantUrl(req, subdomain),
    });
  } catch (err) {
    console.error('Signup error:', err);
    res.status(500).json({ error: 'Signup failed: ' + err.message });
  }
});

function buildTenantUrl(req, subdomain) {
  const proto = req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http');
  const host = req.headers.host || 'localhost:3000';
  // Strip any existing subdomain
  const parts = host.split('.');
  const rootHost = parts.length >= 3 ? parts.slice(-2).join('.') : host;
  return `${proto}://${subdomain}.${rootHost}`;
}

function safeParse(s) {
  try { return JSON.parse(s); } catch { return []; }
}

module.exports = router;
