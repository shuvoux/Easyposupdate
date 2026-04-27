import { Subscription, Tenant, Invoice, Coupon, CouponRedemption, PlatformAuditLog } from '@/models';
import { v4 as uuidv4 } from 'uuid';

export async function applyEvent(evt, gatewayName) {
  if (!evt || evt.kind === 'unknown') return;

  async function runInvoicePaid(tenantId, planId, couponId, amt, cur, extra = {}) {
    const now = new Date();
    const periodEnd = new Date(now);
    periodEnd.setMonth(periodEnd.getMonth() + 1);

    const existing = await Subscription.findOne({ tenant_id: tenantId }).sort({ created_at: -1 });
    let subId;
    if (existing) {
      subId = existing._id;
      const update = {
        status: 'active',
        gateway: gatewayName,
        current_period_start: now,
        current_period_end: periodEnd,
        amount: amt,
        currency: cur,
      };
      if (planId) update.plan_id = planId;
      if (extra.gateway_subscription_id) update.gateway_subscription_id = extra.gateway_subscription_id;
      if (extra.gateway_customer_id) update.gateway_customer_id = extra.gateway_customer_id;
      await Subscription.updateOne({ _id: subId }, update);
    } else {
      const created = await Subscription.create({
        tenant_id: tenantId, plan_id: planId, status: 'active',
        gateway: gatewayName,
        gateway_subscription_id: extra.gateway_subscription_id || null,
        gateway_customer_id: extra.gateway_customer_id || null,
        current_period_start: now, current_period_end: periodEnd,
        amount: amt, currency: cur,
      });
      subId = created._id;
    }

    await Tenant.updateOne({ _id: tenantId }, { status: 'active' });

    const invNum = `INV-${Date.now()}-${String(tenantId).slice(0, 6)}`;
    await Invoice.create({
      tenant_id: tenantId, subscription_id: subId, invoice_number: invNum,
      amount: amt, currency: cur, coupon_id: couponId || null, status: 'paid',
      gateway: gatewayName, gateway_invoice_id: extra.gateway_invoice_id || null, paid_at: new Date(),
    });

    if (couponId) {
      await Coupon.updateOne({ _id: couponId }, { $inc: { used_count: 1 } });
      await CouponRedemption.create({ coupon_id: couponId, tenant_id: tenantId, subscription_id: subId });
    }

    await PlatformAuditLog.create({
      actor_type: 'system', action: 'billing.paid', target_type: 'subscription',
      target_id: subId, tenant_id: tenantId, meta: { amount: amt, currency: cur, gateway: gatewayName },
    });
  }

  if (evt.kind === 'subscription.paid' || evt.kind === 'invoice.paid') {
    if (!evt.tenant_id) return;
    await runInvoicePaid(evt.tenant_id, evt.plan_id, evt.coupon_id, evt.amount, evt.currency, {
      gateway_subscription_id: evt.gateway_subscription_id,
      gateway_customer_id: evt.gateway_customer_id,
      gateway_invoice_id: evt.gateway_invoice_id,
    });
  } else if (evt.kind === 'invoice.failed') {
    if (evt.gateway_subscription_id) {
      await Subscription.updateOne({ gateway_subscription_id: evt.gateway_subscription_id }, { status: 'past_due' });
    }
  } else if (evt.kind === 'subscription.canceled') {
    if (evt.gateway_subscription_id) {
      await Subscription.updateOne({ gateway_subscription_id: evt.gateway_subscription_id }, { status: 'canceled', canceled_at: new Date() });
    }
  }
}
