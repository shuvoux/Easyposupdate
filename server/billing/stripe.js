// Stripe adapter — checkout sessions + webhook verification
const StripeLib = require('stripe');

function create({ credentials, mode }) {
  const key = credentials.secret_key;
  if (!key) throw new Error('Stripe secret_key not configured');
  const stripe = StripeLib(key);
  const webhookSecret = credentials.webhook_secret || '';
  const live = mode === 'live';

  return {
    provider: 'stripe',
    currency: 'USD',

    // Create a Checkout Session for a one-off plan subscription
    async createCheckoutSession({ tenant, plan, coupon, successUrl, cancelUrl, amount }) {
      const session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        payment_method_types: ['card'],
        customer_email: tenant.owner_email || undefined,
        client_reference_id: tenant.id,
        line_items: [{
          price_data: {
            currency: (plan.currency || 'USD').toLowerCase(),
            unit_amount: Math.round((amount ?? plan.price) * 100),
            recurring: { interval: plan.interval || 'month' },
            product_data: { name: plan.name, description: plan.description || undefined },
          },
          quantity: 1,
        }],
        metadata: {
          tenant_id: tenant.id,
          plan_id: plan.id,
          coupon_id: coupon ? coupon.id : '',
        },
        success_url: successUrl,
        cancel_url: cancelUrl,
      });
      return { url: session.url, session_id: session.id, gateway: 'stripe' };
    },

    verifyWebhook(rawBody, signatureHeader) {
      if (!webhookSecret) throw new Error('Stripe webhook_secret not configured');
      return stripe.webhooks.constructEvent(rawBody, signatureHeader, webhookSecret);
    },

    // Normalize a Stripe event to our internal shape
    normalizeEvent(event) {
      const t = event.type;
      const o = event.data.object || {};
      if (t === 'checkout.session.completed') {
        return {
          kind: 'subscription.paid',
          tenant_id: o.client_reference_id || (o.metadata && o.metadata.tenant_id),
          plan_id: o.metadata && o.metadata.plan_id,
          coupon_id: o.metadata && o.metadata.coupon_id,
          gateway_subscription_id: o.subscription,
          gateway_customer_id: o.customer,
          amount: (o.amount_total || 0) / 100,
          currency: (o.currency || 'usd').toUpperCase(),
        };
      }
      if (t === 'invoice.paid' || t === 'invoice.payment_succeeded') {
        return {
          kind: 'invoice.paid',
          gateway_subscription_id: o.subscription,
          gateway_customer_id: o.customer,
          gateway_invoice_id: o.id,
          amount: (o.amount_paid || 0) / 100,
          currency: (o.currency || 'usd').toUpperCase(),
        };
      }
      if (t === 'invoice.payment_failed') {
        return {
          kind: 'invoice.failed',
          gateway_subscription_id: o.subscription,
          gateway_customer_id: o.customer,
          gateway_invoice_id: o.id,
        };
      }
      if (t === 'customer.subscription.deleted') {
        return { kind: 'subscription.canceled', gateway_subscription_id: o.id };
      }
      return { kind: 'unknown', raw: event };
    },
  };
}

module.exports = { create };
