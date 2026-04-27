// SSLCommerz adapter — hosted checkout via session API (BDT)
const axios = require('axios');

function create({ credentials, mode }) {
  const store_id = credentials.store_id;
  const store_passwd = credentials.store_password;
  if (!store_id || !store_passwd) throw new Error('SSLCommerz store_id / store_password not configured');
  const sandbox = mode !== 'live' || String(credentials.sandbox || '') === '1';
  const base = sandbox ? 'https://sandbox.sslcommerz.com' : 'https://securepay.sslcommerz.com';

  return {
    provider: 'sslcommerz',
    currency: 'BDT',

    async createCheckoutSession({ tenant, plan, coupon, successUrl, cancelUrl, amount }) {
      const tran_id = `EP-${tenant.id.slice(0, 8)}-${Date.now()}`;
      const payload = {
        store_id,
        store_passwd,
        total_amount: amount ?? plan.price,
        currency: 'BDT',
        tran_id,
        success_url: successUrl,
        fail_url: cancelUrl,
        cancel_url: cancelUrl,
        ipn_url: `${new URL(successUrl).origin}/api/billing/webhook/sslcommerz`,
        product_name: plan.name,
        product_category: 'SaaS',
        product_profile: 'general',
        cus_name: tenant.name || 'Customer',
        cus_email: tenant.owner_email || 'noreply@easypos.app',
        cus_phone: tenant.owner_phone || '0000000000',
        cus_add1: 'N/A',
        cus_city: 'N/A',
        cus_country: 'Bangladesh',
        value_a: tenant.id,
        value_b: plan.id,
        value_c: coupon ? coupon.id : '',
      };
      const form = new URLSearchParams(payload).toString();
      const { data } = await axios.post(`${base}/gwprocess/v4/api.php`, form, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
      if (data.status !== 'SUCCESS') throw new Error(data.failedreason || 'SSLCommerz session init failed');
      return { url: data.GatewayPageURL, session_id: tran_id, gateway: 'sslcommerz' };
    },

    // SSLCommerz IPN is a POST form — validate via their validation API
    async verifyWebhook(rawBody, _sig, body) {
      const val_id = (body && body.val_id) || '';
      if (!val_id) throw new Error('Missing val_id in IPN');
      const { data } = await axios.get(`${base}/validator/api/validationserverAPI.php`, {
        params: { val_id, store_id, store_passwd, v: 1, format: 'json' },
      });
      if (data.status !== 'VALID' && data.status !== 'VALIDATED') throw new Error('Invalid IPN');
      return data;
    },

    normalizeEvent(data) {
      return {
        kind: data.status === 'VALID' || data.status === 'VALIDATED' ? 'subscription.paid' : 'invoice.failed',
        tenant_id: data.value_a,
        plan_id: data.value_b,
        coupon_id: data.value_c || '',
        gateway_subscription_id: data.tran_id,
        gateway_invoice_id: data.bank_tran_id || data.tran_id,
        amount: Number(data.amount || 0),
        currency: data.currency || 'BDT',
      };
    },
  };
}

module.exports = { create };
