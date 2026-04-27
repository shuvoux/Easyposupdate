// Billing routes — tenant checkout, public webhooks, subscription status
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { auth } = require('../middleware/auth');
const { getAdapter, pickGatewayForCurrency, getActiveGateways } = require('../billing');

const router = express.Router();

// POST /api/billing/checkout  (auth required)
// body: { plan_code, coupon_code?, gateway?, return_url }
router.post('/checkout', auth, async (req, res) => {
  try {
    const { plan_code, coupon_code, gateway, return_url } = req.body || {};
    if (!plan_code) return res.status(400).json({ error: 'plan_code required' });

    const plan = db.prepare('SELECT * FROM plans WHERE code = ? AND is_active = 1').get(plan_code);
    if (!plan) return res.status(404).json({ error: 'Plan not found' });
    if (plan.price <= 0) return res.status(400).json({ error: 'Free plan cannot be checked out' });

    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    let coupon = null;
    let amount = plan.price;
    if (coupon_code) {
      coupon = db.prepare('SELECT * FROM coupons WHERE code = ? AND is_active = 1').get(String(coupon_code).trim().toUpperCase());
      if (!coupon) return res.status(400).json({ error: 'Invalid coupon' });
      if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) return res.status(400).json({ error: 'Coupon expired' });
      if (coupon.max_redemptions && coupon.used_count >= coupon.max_redemptions) return res.status(400).json({ error: 'Coupon fully redeemed' });
      if (coupon.discount_type === 'percent') amount = Math.max(0, amount - (amount * coupon.discount_value / 100));
      else if (coupon.discount_type === 'fixed') amount = Math.max(0, amount - coupon.discount_value);
      // free_days handled server-side after payment; doesn't reduce amount
    }

    const adapter = gateway ? getAdapter(gateway) : pickGatewayForCurrency(plan.currency || 'USD');
    const origin = return_url || `${req.protocol}://${req.get('host')}`;
    const successUrl = `${origin}/billing/success?session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `${origin}/billing/cancel`;

    const session = await adapter.createCheckoutSession({
      tenant, plan, coupon, amount, successUrl, cancelUrl,
    });

    res.json(session);
  } catch (err) {
    console.error('Checkout error:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/billing/subscription — current tenant's sub
router.get('/subscription', auth, (req, res) => {
  const sub = db.prepare(`
    SELECT s.*, p.name as plan_name, p.code as plan_code, p.price as plan_price, p.currency as plan_currency, p.interval as plan_interval
    FROM subscriptions s
    LEFT JOIN plans p ON s.plan_id = p.id
    WHERE s.tenant_id = ?
    ORDER BY s.created_at DESC LIMIT 1
  `).get(req.tenantId);
  res.json(sub || null);
});

// GET /api/billing/invoices
router.get('/invoices', auth, (req, res) => {
  const rows = db.prepare('SELECT * FROM invoices WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100').all(req.tenantId);
  res.json(rows);
});

// POST /api/billing/cancel
router.post('/cancel', auth, (req, res) => {
  try {
    db.prepare(`UPDATE subscriptions SET cancel_at_period_end = 1, updated_at = datetime('now') WHERE tenant_id = ?`).run(req.tenantId);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- WEBHOOKS (public, no auth) ----------

// Apply a normalized gateway event to our DB
function applyEvent(evt, gatewayName) {
  if (!evt || evt.kind === 'unknown') return;

  const runInvoicePaid = (tenantId, planId, couponId, amt, cur, extra = {}) => {
    const now = new Date();
    const periodEnd = new Date(now);
    periodEnd.setMonth(periodEnd.getMonth() + 1);

    const existing = db.prepare('SELECT * FROM subscriptions WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 1').get(tenantId);
    const subId = existing ? existing.id : uuidv4();

    if (existing) {
      db.prepare(`
        UPDATE subscriptions SET status = 'active', plan_id = COALESCE(?, plan_id),
          gateway = ?, gateway_subscription_id = COALESCE(?, gateway_subscription_id),
          gateway_customer_id = COALESCE(?, gateway_customer_id),
          current_period_start = ?, current_period_end = ?,
          amount = ?, currency = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(planId || null, gatewayName, extra.gateway_subscription_id || null, extra.gateway_customer_id || null,
        now.toISOString(), periodEnd.toISOString(), amt, cur, subId);
    } else {
      db.prepare(`
        INSERT INTO subscriptions (id, tenant_id, plan_id, status, gateway, gateway_subscription_id, gateway_customer_id,
          current_period_start, current_period_end, amount, currency)
        VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?)
      `).run(subId, tenantId, planId, gatewayName, extra.gateway_subscription_id || null, extra.gateway_customer_id || null,
        now.toISOString(), periodEnd.toISOString(), amt, cur);
    }

    // Activate tenant
    db.prepare(`UPDATE tenants SET status = 'active', updated_at = datetime('now') WHERE id = ?`).run(tenantId);

    // Record invoice
    const invNum = `INV-${Date.now()}-${tenantId.slice(0, 6)}`;
    db.prepare(`
      INSERT INTO invoices (id, tenant_id, subscription_id, invoice_number, amount, currency, coupon_id, status, gateway, gateway_invoice_id, paid_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'paid', ?, ?, datetime('now'))
    `).run(uuidv4(), tenantId, subId, invNum, amt, cur, couponId || null, gatewayName, extra.gateway_invoice_id || null);

    // Redeem coupon
    if (couponId) {
      db.prepare('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?').run(couponId);
      db.prepare('INSERT INTO coupon_redemptions (id, coupon_id, tenant_id, subscription_id) VALUES (?, ?, ?, ?)')
        .run(uuidv4(), couponId, tenantId, subId);
    }

    db.prepare(`
      INSERT INTO platform_audit_log (id, actor_type, action, target_type, target_id, tenant_id, meta)
      VALUES (?, 'system', 'billing.paid', 'subscription', ?, ?, ?)
    `).run(uuidv4(), subId, tenantId, JSON.stringify({ amount: amt, currency: cur, gateway: gatewayName }));
  };

  if (evt.kind === 'subscription.paid' || evt.kind === 'invoice.paid') {
    if (!evt.tenant_id) return;
    runInvoicePaid(evt.tenant_id, evt.plan_id, evt.coupon_id, evt.amount, evt.currency, {
      gateway_subscription_id: evt.gateway_subscription_id,
      gateway_customer_id: evt.gateway_customer_id,
      gateway_invoice_id: evt.gateway_invoice_id,
    });
  } else if (evt.kind === 'invoice.failed') {
    if (evt.gateway_subscription_id) {
      db.prepare(`UPDATE subscriptions SET status = 'past_due', updated_at = datetime('now') WHERE gateway_subscription_id = ?`).run(evt.gateway_subscription_id);
    }
  } else if (evt.kind === 'subscription.canceled') {
    if (evt.gateway_subscription_id) {
      db.prepare(`UPDATE subscriptions SET status = 'canceled', canceled_at = datetime('now'), updated_at = datetime('now') WHERE gateway_subscription_id = ?`).run(evt.gateway_subscription_id);
    }
  }
}

// Stripe needs raw body for signature verification — the raw middleware is mounted in server.js
router.post('/webhook/stripe', async (req, res) => {
  try {
    const adapter = getAdapter('stripe');
    const event = adapter.verifyWebhook(req.body, req.headers['stripe-signature']);
    const evt = adapter.normalizeEvent(event);
    applyEvent(evt, 'stripe');
    res.json({ received: true });
  } catch (err) {
    console.error('Stripe webhook error:', err.message);
    res.status(400).json({ error: err.message });
  }
});

router.post('/webhook/sslcommerz', express.urlencoded({ extended: true }), async (req, res) => {
  try {
    const adapter = getAdapter('sslcommerz');
    const verified = await adapter.verifyWebhook(null, null, req.body);
    const evt = adapter.normalizeEvent(verified);
    applyEvent(evt, 'sslcommerz');
    res.json({ received: true });
  } catch (err) {
    console.error('SSLCommerz IPN error:', err.message);
    res.status(400).json({ error: err.message });
  }
});

router.post('/webhook/bkash', express.json(), async (req, res) => {
  try {
    const adapter = getAdapter('bkash');
    const verified = await adapter.verifyWebhook(null, null, req.body);
    const evt = adapter.normalizeEvent(verified, req.query);
    applyEvent(evt, 'bkash');
    res.json({ received: true });
  } catch (err) {
    console.error('bKash callback error:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// GET /api/billing/gateways (public) — which gateways are enabled (no secrets)
router.get('/gateways', (_req, res) => {
  const rows = getActiveGateways().map((g) => ({
    provider: g.provider,
    display_name: g.display_name,
    supported_currencies: g.supported_currencies,
    is_default: !!g.is_default,
  }));
  res.json(rows);
});

module.exports = router;
