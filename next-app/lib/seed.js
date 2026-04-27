import bcrypt from 'bcryptjs';
import { connectDB } from './mongodb';
import { Plan, PlatformAdmin, PlatformSetting, Tenant, Role, User, Setting } from '@/models';

let seeded = false;

export async function ensureSeeded() {
  if (seeded) return;
  await connectDB();

  const planCount = await Plan.countDocuments();
  if (planCount === 0) {
    const features = [
      'Unlimited products', 'Unlimited sales & invoices', 'POS, Inventory, Accounting',
      'Income & Expense tracking', 'User roles & permissions', 'Reports & analytics', 'Email support',
    ];
    await Plan.create([
      { code: 'trial', name: 'Free Trial', description: '14-day free trial with full access', price: 0, currency: 'USD', interval: 'month', trial_days: 14, features, sort_order: 0 },
      { code: 'paid', name: 'Pro', description: 'Full access billed monthly', price: 10, currency: 'USD', interval: 'month', trial_days: 0, features, sort_order: 1 },
    ]);
  }

  const owner = await PlatformAdmin.findOne({ username: 'owner' });
  if (!owner) {
    await PlatformAdmin.create({
      username: 'owner', email: 'owner@easypos.com',
      password: bcrypt.hashSync('owner123', 10),
      full_name: 'Platform Owner', is_super: true, is_active: true,
    });
  }

  const defaultPlatformSettings = [
    ['platform_name', 'EasyPOS'], ['platform_url', 'https://easypos.com'],
    ['support_email', 'support@easypos.com'], ['default_currency', 'USD'],
    ['smtp_host', ''], ['smtp_port', '587'], ['smtp_user', ''], ['smtp_password', ''],
    ['smtp_from_email', ''], ['smtp_from_name', 'EasyPOS'], ['smtp_secure', 'false'],
  ];
  for (const [key, value] of defaultPlatformSettings) {
    await PlatformSetting.updateOne({ key }, { $setOnInsert: { key, value } }, { upsert: true });
  }

  // Default tenant (Legacy Shop)
  let tenant = await Tenant.findOne({ subdomain: 'default' });
  if (!tenant) {
    const trialPlan = await Plan.findOne({ code: 'trial' });
    tenant = await Tenant.create({
      name: 'Legacy Shop', subdomain: 'default',
      owner_email: 'admin@easypos.com', owner_name: 'System Admin',
      status: 'active', plan_id: trialPlan?._id || null, currency: 'BDT',
    });
  }

  // Default roles for the tenant
  const roleCount = await Role.countDocuments({ tenant_id: tenant._id });
  let adminRoleId = null;
  if (roleCount === 0) {
    const allMenus = ['dashboard','pos','products','categories','brands','suppliers','sales','purchases','customers','expenses','transactions','employees','reports','settings','roles','user_access'];
    const managerMenus = ['dashboard','pos','products','categories','brands','suppliers','sales','purchases','customers','expenses','transactions','reports'];
    const cashierMenus = ['dashboard','pos','sales'];
    const [adminRole] = await Role.create([
      { tenant_id: tenant._id, name: 'Admin', description: 'Full access to all features', permissions: allMenus },
      { tenant_id: tenant._id, name: 'Manager', description: 'Access to most features', permissions: managerMenus },
      { tenant_id: tenant._id, name: 'Cashier', description: 'Basic POS and sales access', permissions: cashierMenus },
    ]);
    adminRoleId = adminRole._id;
  }

  // Default admin user
  const adminUser = await User.findOne({ tenant_id: tenant._id, username: 'admin' });
  if (!adminUser) {
    await User.create({
      tenant_id: tenant._id, username: 'admin', email: 'admin@easypos.com',
      password: bcrypt.hashSync('admin123', 10), role: 'admin',
      role_id: adminRoleId, full_name: 'System Admin', is_active: true,
    });
  }

  const settingCount = await Setting.countDocuments({ tenant_id: tenant._id });
  if (settingCount === 0) {
    const defaultSettings = [
      ['company_name', 'EasyPOS Store'], ['company_address', '123 Main Street'],
      ['company_phone', '+880-1234-567890'], ['company_email', 'info@easypos.com'],
      ['vat_percentage', '5'], ['currency', 'BDT'], ['currency_symbol', '৳'],
      ['low_stock_threshold', '10'], ['invoice_prefix', 'INV'],
      ['receipt_footer', 'Thank you for your purchase!'],
    ];
    await Setting.insertMany(defaultSettings.map(([key, value]) => ({ tenant_id: tenant._id, key, value })));
  }

  seeded = true;
}
