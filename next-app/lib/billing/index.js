import { PaymentGateway } from '@/models';
import * as stripeAdapter from './stripe';
import * as sslcommerzAdapter from './sslcommerz';
import * as bkashAdapter from './bkash';

const ADAPTERS = {
  stripe: stripeAdapter,
  sslcommerz: sslcommerzAdapter,
  bkash: bkashAdapter,
};

export async function getActiveGateways() {
  return PaymentGateway.find({ is_active: true }).sort({ is_default: -1 }).lean();
}

export async function getAdapter(provider) {
  const row = await PaymentGateway.findOne({ provider }).lean();
  if (!row) throw new Error(`Gateway ${provider} not configured`);
  if (!row.is_active) throw new Error(`Gateway ${provider} is disabled`);
  const adapter = ADAPTERS[provider];
  if (!adapter) throw new Error(`Unknown gateway ${provider}`);
  return adapter.create({ credentials: row.credentials || {}, mode: row.mode });
}

export async function pickGatewayForCurrency(currency) {
  const rows = await getActiveGateways();
  const match = rows.find(g => (g.supported_currencies || []).includes(currency));
  if (!match) throw new Error(`No active gateway supports ${currency}`);
  return getAdapter(match.provider);
}
