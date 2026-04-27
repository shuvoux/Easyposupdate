import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';

const { Schema } = mongoose;
const id = { type: String, default: uuidv4 };
const ts = { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } };

const getModel = (name, schema) => mongoose.models[name] || mongoose.model(name, schema);

/* ---------------- Platform / SaaS ---------------- */
const tenantSchema = new Schema({
  _id: id,
  name: { type: String, required: true },
  subdomain: { type: String, required: true, unique: true, lowercase: true },
  owner_email: { type: String, required: true },
  owner_name: String,
  owner_phone: String,
  status: { type: String, enum: ['trial', 'active', 'past_due', 'suspended', 'canceled'], default: 'trial' },
  trial_ends_at: Date,
  plan_id: String,
  currency: { type: String, default: 'USD' },
  notes: String,
}, ts);

const planSchema = new Schema({
  _id: id,
  code: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  description: String,
  price: { type: Number, default: 0 },
  currency: { type: String, default: 'USD' },
  interval: { type: String, enum: ['month', 'year', 'once'], default: 'month' },
  trial_days: { type: Number, default: 0 },
  features: { type: [String], default: [] },
  is_active: { type: Boolean, default: true },
  sort_order: { type: Number, default: 0 },
}, ts);

const subscriptionSchema = new Schema({
  _id: id,
  tenant_id: { type: String, required: true },
  plan_id: { type: String, required: true },
  status: { type: String, enum: ['trialing', 'active', 'past_due', 'canceled', 'incomplete'], default: 'trialing' },
  gateway: String,
  gateway_customer_id: String,
  gateway_subscription_id: String,
  coupon_id: String,
  current_period_start: Date,
  current_period_end: Date,
  cancel_at_period_end: { type: Boolean, default: false },
  canceled_at: Date,
  amount: Number,
  currency: String,
}, ts);

const couponSchema = new Schema({
  _id: id,
  code: { type: String, required: true, unique: true },
  description: String,
  discount_type: { type: String, enum: ['percent', 'fixed', 'free_days'], required: true },
  discount_value: { type: Number, required: true },
  max_redemptions: Number,
  used_count: { type: Number, default: 0 },
  applicable_plan_id: String,
  expires_at: Date,
  is_active: { type: Boolean, default: true },
  created_by: String,
}, ts);

const platformAdminSchema = new Schema({
  _id: id,
  username: { type: String, required: true, unique: true },
  email: { type: String, unique: true, sparse: true },
  password: { type: String, required: true },
  full_name: String,
  is_super: { type: Boolean, default: false },
  is_active: { type: Boolean, default: true },
  last_login_at: Date,
}, ts);

const platformSettingSchema = new Schema({
  _id: { type: String },
  key: { type: String, required: true, unique: true },
  value: String,
}, ts);

const invoiceSchema = new Schema({
  _id: id,
  tenant_id: { type: String, required: true },
  subscription_id: String,
  invoice_number: { type: String, required: true, unique: true },
  amount: { type: Number, required: true },
  currency: { type: String, default: 'USD' },
  discount_amount: { type: Number, default: 0 },
  coupon_id: String,
  status: { type: String, enum: ['open', 'paid', 'void', 'failed'], default: 'open' },
  gateway: String,
  gateway_invoice_id: String,
  paid_at: Date,
  due_at: Date,
}, ts);

/* ---------------- Tenant-scoped ---------------- */
const userSchema = new Schema({
  _id: id,
  tenant_id: { type: String, required: true, index: true },
  username: { type: String, required: true },
  email: String,
  password: { type: String, required: true },
  role: { type: String, default: 'cashier' },
  role_id: String,
  full_name: String,
  phone: String,
  is_active: { type: Boolean, default: true },
}, ts);
userSchema.index({ tenant_id: 1, username: 1 }, { unique: true });

const categorySchema = new Schema({
  _id: id,
  tenant_id: { type: String, required: true, index: true },
  name: { type: String, required: true },
  description: String,
}, ts);
categorySchema.index({ tenant_id: 1, name: 1 }, { unique: true });

const brandSchema = new Schema({
  _id: id,
  tenant_id: { type: String, required: true, index: true },
  name: { type: String, required: true },
  description: String,
}, ts);
brandSchema.index({ tenant_id: 1, name: 1 }, { unique: true });

const supplierSchema = new Schema({
  _id: id,
  tenant_id: { type: String, required: true, index: true },
  name: { type: String, required: true },
  company: String,
  email: String,
  phone: String,
  address: String,
}, ts);

const productSchema = new Schema({
  _id: id,
  tenant_id: { type: String, required: true, index: true },
  name: { type: String, required: true },
  sku: String,
  barcode: String,
  category_id: String,
  brand_id: String,
  supplier_id: String,
  cost_price: { type: Number, default: 0 },
  selling_price: { type: Number, default: 0 },
  stock_quantity: { type: Number, default: 0 },
  low_stock_threshold: { type: Number, default: 10 },
  unit: { type: String, default: 'pcs' },
  size: String,
  color: String,
  description: String,
  image_url: String,
  is_active: { type: Boolean, default: true },
}, ts);

const customerSchema = new Schema({
  _id: id,
  tenant_id: { type: String, required: true, index: true },
  name: { type: String, required: true },
  email: String,
  phone: String,
  address: String,
  loyalty_points: { type: Number, default: 0 },
  total_due: { type: Number, default: 0 },
}, ts);

const saleItemSchema = new Schema({
  _id: id,
  product_id: String,
  product_name: { type: String, required: true },
  quantity: { type: Number, required: true },
  unit_price: { type: Number, required: true },
  discount: { type: Number, default: 0 },
  total: { type: Number, required: true },
  size: String,
  color: String,
}, { _id: false });

const saleSchema = new Schema({
  _id: id,
  tenant_id: { type: String, required: true, index: true },
  invoice_number: { type: String, required: true },
  customer_id: String,
  user_id: String,
  subtotal: { type: Number, default: 0 },
  discount_amount: { type: Number, default: 0 },
  discount_type: { type: String, enum: ['percentage', 'fixed'], default: 'fixed' },
  vat_amount: { type: Number, default: 0 },
  vat_percentage: { type: Number, default: 0 },
  total_amount: { type: Number, default: 0 },
  paid_amount: { type: Number, default: 0 },
  due_amount: { type: Number, default: 0 },
  payment_method: { type: String, enum: ['cash', 'bank', 'bkash', 'mixed'], default: 'cash' },
  payment_status: { type: String, enum: ['paid', 'partial', 'due'], default: 'paid' },
  notes: String,
  items: [saleItemSchema],
}, ts);
saleSchema.index({ tenant_id: 1, invoice_number: 1 }, { unique: true });

const purchaseItemSchema = new Schema({
  _id: id,
  product_id: String,
  quantity: { type: Number, required: true },
  unit_price: { type: Number, required: true },
  total: { type: Number, required: true },
  size: String,
  color: String,
}, { _id: false });

const purchaseSchema = new Schema({
  _id: id,
  tenant_id: { type: String, required: true, index: true },
  reference_number: { type: String, required: true },
  supplier_id: String,
  user_id: String,
  total_amount: { type: Number, default: 0 },
  paid_amount: { type: Number, default: 0 },
  due_amount: { type: Number, default: 0 },
  status: { type: String, enum: ['pending', 'received', 'partial'], default: 'pending' },
  notes: String,
  items: [purchaseItemSchema],
}, ts);
purchaseSchema.index({ tenant_id: 1, reference_number: 1 }, { unique: true });

const expenseSchema = new Schema({
  _id: id,
  tenant_id: { type: String, required: true, index: true },
  category: { type: String, required: true },
  description: String,
  amount: { type: Number, required: true },
  payment_method: String,
  reference: String,
  user_id: String,
  date: { type: String, default: () => new Date().toISOString().split('T')[0] },
}, ts);

const employeeSchema = new Schema({
  _id: id,
  tenant_id: { type: String, required: true, index: true },
  name: { type: String, required: true },
  email: String,
  phone: String,
  role: String,
  salary: { type: Number, default: 0 },
  join_date: String,
  is_active: { type: Boolean, default: true },
}, ts);

const roleSchema = new Schema({
  _id: id,
  tenant_id: { type: String, required: true, index: true },
  name: { type: String, required: true },
  description: String,
  permissions: { type: [String], default: [] },
  is_active: { type: Boolean, default: true },
}, ts);
roleSchema.index({ tenant_id: 1, name: 1 }, { unique: true });

const settingSchema = new Schema({
  _id: id,
  tenant_id: { type: String, required: true, index: true },
  key: { type: String, required: true },
  value: String,
}, ts);
settingSchema.index({ tenant_id: 1, key: 1 }, { unique: true });

const transactionSchema = new Schema({
  _id: id,
  tenant_id: { type: String, required: true, index: true },
  type: { type: String, enum: ['income', 'expense'], required: true },
  category: { type: String, required: true },
  description: String,
  amount: { type: Number, required: true },
  payment_method: String,
  reference: String,
  user_id: String,
  date: { type: String, default: () => new Date().toISOString().split('T')[0] },
}, ts);

const activityLogSchema = new Schema({
  _id: id,
  tenant_id: { type: String, required: true, index: true },
  user_id: String,
  action: { type: String, required: true },
  details: String,
}, ts);

const paymentGatewaySchema = new Schema({
  _id: id,
  provider: { type: String, enum: ['stripe', 'sslcommerz', 'bkash'], required: true },
  display_name: { type: String, required: true },
  credentials: { type: Schema.Types.Mixed, default: {} },
  mode: { type: String, enum: ['sandbox', 'live'], default: 'sandbox' },
  supported_currencies: { type: [String], default: ['USD'] },
  is_active: { type: Boolean, default: true },
  is_default: { type: Boolean, default: false },
}, ts);

const couponRedemptionSchema = new Schema({
  _id: id,
  coupon_id: { type: String, required: true, index: true },
  tenant_id: { type: String, required: true, index: true },
  subscription_id: String,
}, ts);

const platformAuditLogSchema = new Schema({
  _id: id,
  actor_type: { type: String, enum: ['platform_admin', 'system', 'tenant_admin'], required: true },
  actor_id: String,
  action: { type: String, required: true },
  target_type: String,
  target_id: String,
  tenant_id: String,
  meta: Schema.Types.Mixed,
  ip: String,
}, ts);

export const Tenant = getModel('Tenant', tenantSchema);
export const Plan = getModel('Plan', planSchema);
export const Subscription = getModel('Subscription', subscriptionSchema);
export const Coupon = getModel('Coupon', couponSchema);
export const PlatformAdmin = getModel('PlatformAdmin', platformAdminSchema);
export const PlatformSetting = getModel('PlatformSetting', platformSettingSchema);
export const Invoice = getModel('Invoice', invoiceSchema);
export const User = getModel('User', userSchema);
export const Category = getModel('Category', categorySchema);
export const Brand = getModel('Brand', brandSchema);
export const Supplier = getModel('Supplier', supplierSchema);
export const Product = getModel('Product', productSchema);
export const Customer = getModel('Customer', customerSchema);
export const Sale = getModel('Sale', saleSchema);
export const Purchase = getModel('Purchase', purchaseSchema);
export const Expense = getModel('Expense', expenseSchema);
export const Employee = getModel('Employee', employeeSchema);
export const Role = getModel('Role', roleSchema);
export const Setting = getModel('Setting', settingSchema);
export const Transaction = getModel('Transaction', transactionSchema);
export const ActivityLog = getModel('ActivityLog', activityLogSchema);
export const PaymentGateway = getModel('PaymentGateway', paymentGatewaySchema);
export const CouponRedemption = getModel('CouponRedemption', couponRedemptionSchema);
export const PlatformAuditLog = getModel('PlatformAuditLog', platformAuditLogSchema);
