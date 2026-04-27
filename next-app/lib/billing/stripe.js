export function create({ credentials, mode }) {
  const key = credentials.secret_key;
  if (!key) throw new Error('Stripe secret_key not configured');
  const webhookSecret = credentials.webhook_secret || '';

  let stripeInstance = null;
  async function getStripe() {
    if (stripeInstance) return stripeInstance;
    const StripeLib = (await import('stripe')).default;
    stripeInstance = StripeLib(key);
    return stripeInstance;
  }

  return {
    provider: 'stripe',
    currency: 'USD',

    async createCheckoutSession({ tenant, plan, coupon, successUrl, cancelUrl, amount }) {
      const stripe = await getStripe();
      const session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        payment_method_types: ['card'],
        customer_email: tenant.owner_email || undefined,
        client_reference_id: tenant._id || tenant.id,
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
          tenant_id: tenant._id || tenant.id,
          plan_id: plan._id || plan.id,
          coupon_id: coupon ? (coupon._id || coupon.id) : '',
        },
        success_url: successUrl,
        cancel_url: cancelUrl,
      });
      return { url: session.url, session_id: session.id, gateway: 'stripe' };
    },

    async verifyWebhook(rawBody, signatureHeader) {
      if (!webhookSecret) throw new Error('Stripe webhook_secret not configured');
      const stripe = await getStripe();
      return stripe.webhooks.constructEvent(rawBody, signatureHeader, webhookSecret);
    },

    normalizeEvent(event) {
      const t = event.type;
      const o = event.data.object || {};
      if (t === 'checkout.session.completed') {
        return {
          kind: 'subscription.paid',
          tenant_id: o.client_reference_id || o.metadata?.tenant_id,
          plan_id: o.metadata?.plan_id,
          coupon_id: o.metadata?.coupon_id,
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
        return { kind: 'invoice.failed', gateway_subscription_id: o.subscription, gateway_customer_id: o.customer, gateway_invoice_id: o.id };
      }
      if (t === 'customer.subscription.deleted') {
        return { kind: 'subscription.canceled', gateway_subscription_id: o.id };
      }
      return { kind: 'unknown', raw: event };
    },
  };
}
