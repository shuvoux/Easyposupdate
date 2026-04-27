// bKash Checkout adapter (tokenized) — BDT
const axios = require('axios');

function create({ credentials, mode }) {
  const { app_key, app_secret, username, password } = credentials;
  if (!app_key || !app_secret || !username || !password) throw new Error('bKash credentials incomplete');
  const sandbox = mode !== 'live' || String(credentials.sandbox || '') === '1';
  const base = sandbox
    ? 'https://tokenized.sandbox.bka.sh/v1.2.0-beta'
    : 'https://tokenized.pay.bka.sh/v1.2.0-beta';

  let cachedToken = null;
  let tokenExpiresAt = 0;

  async function getToken() {
    if (cachedToken && Date.now() < tokenExpiresAt) return cachedToken;
    const { data } = await axios.post(`${base}/tokenized/checkout/token/grant`, {
      app_key, app_secret,
    }, { headers: { username, password, 'Content-Type': 'application/json', Accept: 'application/json' } });
    if (!data.id_token) throw new Error('bKash token grant failed');
    cachedToken = data.id_token;
    tokenExpiresAt = Date.now() + (Number(data.expires_in || 3000) * 1000) - 30000;
    return cachedToken;
  }

  async function headers() {
    return {
      Authorization: await getToken(),
      'X-APP-Key': app_key,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
  }

  return {
    provider: 'bkash',
    currency: 'BDT',

    async createCheckoutSession({ tenant, plan, coupon, successUrl, cancelUrl, amount }) {
      const merchantInvoiceNumber = `EP-${tenant.id.slice(0, 8)}-${Date.now()}`;
      const { data } = await axios.post(`${base}/tokenized/checkout/create`, {
        mode: '0011',
        payerReference: tenant.id.slice(0, 10),
        callbackURL: `${new URL(successUrl).origin}/api/billing/webhook/bkash?tenant_id=${tenant.id}&plan_id=${plan.id}&coupon_id=${coupon ? coupon.id : ''}`,
        amount: String(amount ?? plan.price),
        currency: 'BDT',
        intent: 'sale',
        merchantInvoiceNumber,
      }, { headers: await headers() });
      if (!data.bkashURL) throw new Error(data.statusMessage || 'bKash create failed');
      return { url: data.bkashURL, session_id: data.paymentID || merchantInvoiceNumber, gateway: 'bkash' };
    },

    // Webhook is a callback redirect carrying paymentID + status
    async verifyWebhook(_rawBody, _sig, body) {
      const paymentID = (body && body.paymentID) || '';
      if (!paymentID) throw new Error('Missing paymentID');
      const { data } = await axios.post(`${base}/tokenized/checkout/execute`, { paymentID }, { headers: await headers() });
      if (data.transactionStatus !== 'Completed') throw new Error(data.statusMessage || 'Payment not completed');
      return data;
    },

    normalizeEvent(data, query) {
      return {
        kind: 'subscription.paid',
        tenant_id: query && query.tenant_id,
        plan_id: query && query.plan_id,
        coupon_id: (query && query.coupon_id) || '',
        gateway_subscription_id: data.paymentID,
        gateway_invoice_id: data.trxID || data.paymentID,
        amount: Number(data.amount || 0),
        currency: 'BDT',
      };
    },
  };
}

module.exports = { create };
