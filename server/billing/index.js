// Gateway dispatcher — loads active gateway credentials from DB, returns an adapter.
const db = require('../db');
const stripeAdapter = require('./stripe');
const sslcommerzAdapter = require('./sslcommerz');
const bkashAdapter = require('./bkash');

const ADAPTERS = {
  stripe: stripeAdapter,
  sslcommerz: sslcommerzAdapter,
  bkash: bkashAdapter,
};

function getGatewayRow(provider) {
  return db.prepare('SELECT * FROM payment_gateways WHERE provider = ?').get(provider);
}

function getActiveGateways() {
  return db.prepare('SELECT * FROM payment_gateways WHERE is_active = 1 ORDER BY is_default DESC').all()
    .map((g) => ({ ...g, credentials: safeParse(g.credentials), supported_currencies: safeParse(g.supported_currencies) }));
}

function safeParse(s) { try { return JSON.parse(s); } catch { return {}; } }

// Returns an adapter instance bound to the stored credentials, or throws.
function getAdapter(provider) {
  const row = getGatewayRow(provider);
  if (!row) throw new Error(`Gateway ${provider} not configured`);
  if (!row.is_active) throw new Error(`Gateway ${provider} is disabled`);
  const adapter = ADAPTERS[provider];
  if (!adapter) throw new Error(`Unknown gateway ${provider}`);
  const creds = safeParse(row.credentials);
  return adapter.create({ credentials: creds, mode: row.mode });
}

// Pick gateway by currency if caller didn't specify.
function pickGatewayForCurrency(currency) {
  const rows = getActiveGateways();
  const match = rows.find((g) => (g.supported_currencies || []).includes(currency));
  if (!match) throw new Error(`No active gateway supports ${currency}`);
  return getAdapter(match.provider);
}

module.exports = { getAdapter, pickGatewayForCurrency, getActiveGateways };
