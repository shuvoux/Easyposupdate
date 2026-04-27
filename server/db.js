const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

// DB_PATH can point to a persistent volume (e.g. /data/easypos.db on Railway).
const dbPath = process.env.DB_PATH || path.join(__dirname, 'easypos.db');
// Make sure the parent directory exists (for mounted volume paths).
try { require('fs').mkdirSync(path.dirname(dbPath), { recursive: true }); } catch {}
const db = new Database(dbPath);

// Enable WAL mode for better concurrent read performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'cashier',
    role_id TEXT,
    full_name TEXT,
    phone TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS brands (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS suppliers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    company TEXT,
    email TEXT,
    phone TEXT,
    address TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    sku TEXT UNIQUE,
    barcode TEXT UNIQUE,
    category_id TEXT,
    brand_id TEXT,
    supplier_id TEXT,
    cost_price REAL NOT NULL DEFAULT 0,
    selling_price REAL NOT NULL DEFAULT 0,
    stock_quantity INTEGER NOT NULL DEFAULT 0,
    low_stock_threshold INTEGER NOT NULL DEFAULT 10,
    unit TEXT DEFAULT 'pcs',
    size TEXT,
    color TEXT,
    description TEXT,
    image_url TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (category_id) REFERENCES categories(id),
    FOREIGN KEY (brand_id) REFERENCES brands(id),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
  );

  CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    address TEXT,
    loyalty_points INTEGER NOT NULL DEFAULT 0,
    total_due REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sales (
    id TEXT PRIMARY KEY,
    invoice_number TEXT UNIQUE NOT NULL,
    customer_id TEXT,
    user_id TEXT,
    subtotal REAL NOT NULL DEFAULT 0,
    discount_amount REAL NOT NULL DEFAULT 0,
    discount_type TEXT DEFAULT 'fixed' CHECK(discount_type IN ('percentage', 'fixed')),
    vat_amount REAL NOT NULL DEFAULT 0,
    vat_percentage REAL NOT NULL DEFAULT 0,
    total_amount REAL NOT NULL DEFAULT 0,
    paid_amount REAL NOT NULL DEFAULT 0,
    due_amount REAL NOT NULL DEFAULT 0,
    payment_method TEXT DEFAULT 'cash' CHECK(payment_method IN ('cash', 'bank', 'bkash', 'mixed')),
    payment_status TEXT DEFAULT 'paid' CHECK(payment_status IN ('paid', 'partial', 'due')),
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (customer_id) REFERENCES customers(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS sale_items (
    id TEXT PRIMARY KEY,
    sale_id TEXT NOT NULL,
    product_id TEXT,
    product_name TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    discount REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL,
    size TEXT,
    color TEXT,
    FOREIGN KEY (sale_id) REFERENCES sales(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
  );

  CREATE TABLE IF NOT EXISTS purchases (
    id TEXT PRIMARY KEY,
    reference_number TEXT UNIQUE NOT NULL,
    supplier_id TEXT,
    user_id TEXT,
    total_amount REAL NOT NULL DEFAULT 0,
    paid_amount REAL NOT NULL DEFAULT 0,
    due_amount REAL NOT NULL DEFAULT 0,
    status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'received', 'partial')),
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS purchase_items (
    id TEXT PRIMARY KEY,
    purchase_id TEXT NOT NULL,
    product_id TEXT,
    quantity INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    total REAL NOT NULL,
    size TEXT,
    color TEXT,
    FOREIGN KEY (purchase_id) REFERENCES purchases(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
  );

  CREATE TABLE IF NOT EXISTS expenses (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    description TEXT,
    amount REAL NOT NULL,
    payment_method TEXT,
    reference TEXT,
    user_id TEXT,
    date TEXT NOT NULL DEFAULT (date('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS employees (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    role TEXT,
    salary REAL NOT NULL DEFAULT 0,
    join_date TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    action TEXT NOT NULL,
    details TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS settings (
    id TEXT PRIMARY KEY,
    key TEXT UNIQUE NOT NULL,
    value TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS roles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    permissions TEXT NOT NULL DEFAULT '[]',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
    category TEXT NOT NULL,
    description TEXT,
    amount REAL NOT NULL,
    payment_method TEXT,
    reference TEXT,
    user_id TEXT,
    date TEXT NOT NULL DEFAULT (date('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  -- ============================================================
  -- SaaS / Multi-tenancy tables (platform-global, no tenant_id)
  -- ============================================================

  CREATE TABLE IF NOT EXISTS tenants (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    subdomain TEXT NOT NULL UNIQUE,
    owner_email TEXT NOT NULL,
    owner_name TEXT,
    owner_phone TEXT,
    status TEXT NOT NULL DEFAULT 'trial' CHECK(status IN ('trial','active','past_due','suspended','canceled')),
    trial_ends_at TEXT,
    plan_id TEXT,
    currency TEXT NOT NULL DEFAULT 'USD',
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS plans (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT,
    price REAL NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'USD',
    interval TEXT NOT NULL DEFAULT 'month' CHECK(interval IN ('month','year','once')),
    trial_days INTEGER NOT NULL DEFAULT 0,
    features TEXT NOT NULL DEFAULT '[]',
    is_active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS subscriptions (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    plan_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'trialing' CHECK(status IN ('trialing','active','past_due','canceled','incomplete')),
    gateway TEXT,
    gateway_customer_id TEXT,
    gateway_subscription_id TEXT,
    coupon_id TEXT,
    current_period_start TEXT,
    current_period_end TEXT,
    cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
    canceled_at TEXT,
    amount REAL,
    currency TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    FOREIGN KEY (plan_id) REFERENCES plans(id)
  );

  CREATE TABLE IF NOT EXISTS coupons (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    description TEXT,
    discount_type TEXT NOT NULL CHECK(discount_type IN ('percent','fixed','free_days')),
    discount_value REAL NOT NULL,
    max_redemptions INTEGER,
    used_count INTEGER NOT NULL DEFAULT 0,
    applicable_plan_id TEXT,
    expires_at TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_by TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS coupon_redemptions (
    id TEXT PRIMARY KEY,
    coupon_id TEXT NOT NULL,
    tenant_id TEXT NOT NULL,
    subscription_id TEXT,
    redeemed_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (coupon_id) REFERENCES coupons(id),
    FOREIGN KEY (tenant_id) REFERENCES tenants(id)
  );

  CREATE TABLE IF NOT EXISTS platform_admins (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    email TEXT UNIQUE,
    password TEXT NOT NULL,
    full_name TEXT,
    is_super INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    last_login_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS platform_settings (
    key TEXT PRIMARY KEY,
    value TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS payment_gateways (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL CHECK(provider IN ('stripe','sslcommerz','bkash')),
    display_name TEXT NOT NULL,
    credentials TEXT NOT NULL DEFAULT '{}',
    mode TEXT NOT NULL DEFAULT 'sandbox' CHECK(mode IN ('sandbox','live')),
    supported_currencies TEXT NOT NULL DEFAULT '["USD"]',
    is_active INTEGER NOT NULL DEFAULT 0,
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS invoices (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    subscription_id TEXT,
    invoice_number TEXT NOT NULL UNIQUE,
    amount REAL NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    discount_amount REAL NOT NULL DEFAULT 0,
    coupon_id TEXT,
    status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','paid','void','failed')),
    gateway TEXT,
    gateway_invoice_id TEXT,
    paid_at TEXT,
    due_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (tenant_id) REFERENCES tenants(id)
  );

  CREATE TABLE IF NOT EXISTS platform_audit_log (
    id TEXT PRIMARY KEY,
    actor_type TEXT NOT NULL CHECK(actor_type IN ('platform_admin','tenant_user','system')),
    actor_id TEXT,
    action TEXT NOT NULL,
    target_type TEXT,
    target_id TEXT,
    tenant_id TEXT,
    meta TEXT,
    ip TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// ============================================================
// Seed SaaS defaults
// ============================================================

// Seed default plans if none exist
const existingPlans = db.prepare('SELECT COUNT(*) as count FROM plans').get();
if (existingPlans.count === 0) {
  const insertPlan = db.prepare(
    'INSERT INTO plans (id, code, name, description, price, currency, interval, trial_days, features, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const features = JSON.stringify([
    'Unlimited products',
    'Unlimited sales & invoices',
    'POS, Inventory, Accounting',
    'Income & Expense tracking',
    'User roles & permissions',
    'Reports & analytics',
    'Email support',
  ]);
  insertPlan.run(uuidv4(), 'trial', 'Free Trial', '14-day free trial with full access', 0, 'USD', 'month', 14, features, 0);
  insertPlan.run(uuidv4(), 'paid', 'Pro', 'Full access billed monthly', 10, 'USD', 'month', 0, features, 1);
  console.log('Default plans created (Free Trial, Pro $10/mo)');
}

// Seed default platform admin if none exists
const existingPlatformAdmin = db.prepare('SELECT id FROM platform_admins WHERE username = ?').get('owner');
if (!existingPlatformAdmin) {
  const hashedPassword = bcrypt.hashSync('owner123', 10);
  db.prepare(`
    INSERT INTO platform_admins (id, username, email, password, full_name, is_super, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(uuidv4(), 'owner', 'owner@easypos.com', hashedPassword, 'Platform Owner', 1, 1);
  console.log('Default platform owner created (owner / owner123) -- CHANGE THIS PASSWORD');
}

// Seed default platform settings
const defaultPlatformSettings = [
  { key: 'platform_name', value: 'EasyPOS' },
  { key: 'platform_url', value: 'https://easypos.com' },
  { key: 'support_email', value: 'support@easypos.com' },
  { key: 'default_currency', value: 'USD' },
  { key: 'smtp_host', value: '' },
  { key: 'smtp_port', value: '587' },
  { key: 'smtp_user', value: '' },
  { key: 'smtp_password', value: '' },
  { key: 'smtp_from_email', value: '' },
  { key: 'smtp_from_name', value: 'EasyPOS' },
  { key: 'smtp_secure', value: 'false' },
];
const insertPlatformSetting = db.prepare(
  'INSERT OR IGNORE INTO platform_settings (key, value) VALUES (?, ?)'
);
for (const s of defaultPlatformSettings) {
  insertPlatformSetting.run(s.key, s.value);
}

// Migrate: add size and color columns to products if missing
try {
  db.prepare("SELECT size FROM products LIMIT 1").get();
} catch {
  db.exec("ALTER TABLE products ADD COLUMN size TEXT");
  console.log('Added size column to products');
}
try {
  db.prepare("SELECT color FROM products LIMIT 1").get();
} catch {
  db.exec("ALTER TABLE products ADD COLUMN color TEXT");
  console.log('Added color column to products');
}

// Also add size/color to sale_items and purchase_items for stock overview
try {
  db.prepare("SELECT size FROM sale_items LIMIT 1").get();
} catch {
  db.exec("ALTER TABLE sale_items ADD COLUMN size TEXT");
  db.exec("ALTER TABLE sale_items ADD COLUMN color TEXT");
  console.log('Added size/color columns to sale_items');
}
try {
  db.prepare("SELECT size FROM purchase_items LIMIT 1").get();
} catch {
  db.exec("ALTER TABLE purchase_items ADD COLUMN size TEXT");
  db.exec("ALTER TABLE purchase_items ADD COLUMN color TEXT");
  console.log('Added size/color columns to purchase_items');
}

// Migrate: add role_id column to users if missing
try {
  db.prepare("SELECT role_id FROM users LIMIT 1").get();
} catch {
  db.exec("ALTER TABLE users ADD COLUMN role_id TEXT");
  console.log('Added role_id column to users');
}

// ============================================================
// Multi-tenancy migration: add tenant_id to all tenant-scoped tables
// ============================================================
const TENANT_SCOPED_TABLES = [
  'users','categories','brands','suppliers','products','customers',
  'sales','sale_items','purchases','purchase_items','expenses','employees',
  'activity_logs','settings','roles','transactions'
];
for (const table of TENANT_SCOPED_TABLES) {
  try {
    db.prepare(`SELECT tenant_id FROM ${table} LIMIT 1`).get();
  } catch {
    try {
      db.exec(`ALTER TABLE ${table} ADD COLUMN tenant_id TEXT`);
      console.log(`Added tenant_id column to ${table}`);
    } catch (e) {
      // Table might not exist yet on first fresh boot — schema above creates without tenant_id
      // That's fine; we'll add it on next start if missing
    }
  }
}

// Ensure a default "Legacy Shop" tenant exists to hold pre-SaaS data
let defaultTenantId = null;
try {
  const existing = db.prepare("SELECT id FROM tenants WHERE subdomain = 'default'").get();
  if (existing) {
    defaultTenantId = existing.id;
  } else {
    defaultTenantId = uuidv4();
    // Pick the trial plan id if available, else null
    const trialPlan = db.prepare("SELECT id FROM plans WHERE code = 'trial'").get();
    db.prepare(`
      INSERT INTO tenants (id, name, subdomain, owner_email, owner_name, status, trial_ends_at, plan_id, currency)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      defaultTenantId,
      'Legacy Shop',
      'default',
      'admin@easypos.com',
      'System Admin',
      'active',
      null,
      trialPlan ? trialPlan.id : null,
      'BDT'
    );
    console.log('Default tenant "Legacy Shop" created (subdomain: default)');
  }
} catch (e) {
  console.warn('Could not create default tenant:', e.message);
}

// Backfill: assign all pre-existing rows (tenant_id IS NULL) to the default tenant
if (defaultTenantId) {
  for (const table of TENANT_SCOPED_TABLES) {
    try {
      const result = db.prepare(`UPDATE ${table} SET tenant_id = ? WHERE tenant_id IS NULL`).run(defaultTenantId);
      if (result.changes > 0) {
        console.log(`Backfilled ${result.changes} row(s) in ${table} with default tenant_id`);
      }
    } catch (e) {
      // column or table may not exist; skip
    }
  }
}

// ============================================================
// One-time rebuild: drop old global UNIQUE constraints on
// tenant-scoped columns and replace with per-tenant composite
// uniqueness (tenant_id, col).
// SQLite can't drop constraints directly -- we rebuild the table.
// ============================================================
function columnHasUnique(tableName) {
  // Inspect the CREATE TABLE sql to see if we still have old global UNIQUE
  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name = ?").get(tableName);
  return row ? row.sql : '';
}

function rebuildTable(spec) {
  const { name, createSql, columns, uniqueIndexes } = spec;
  const currentSql = columnHasUnique(name) || '';
  if (spec.isAlreadyNew && spec.isAlreadyNew(currentSql)) return false;

  const tmp = `${name}__new`;
  // Disable FK checks for the duration -- required by SQLite for table rebuilds per
  // https://sqlite.org/lang_altertable.html#otheralter
  const wasFkOn = db.pragma('foreign_keys', { simple: true });
  db.pragma('foreign_keys = OFF');
  try {
    const trx = db.transaction(() => {
      db.exec(`DROP TABLE IF EXISTS ${tmp};`);
      db.exec(createSql.replace(name, tmp));
      const existingCols = db.prepare(`PRAGMA table_info(${name})`).all().map((r) => r.name);
      const copyCols = columns.filter((c) => existingCols.includes(c));
      db.exec(`INSERT INTO ${tmp} (${copyCols.join(', ')}) SELECT ${copyCols.join(', ')} FROM ${name};`);
      db.exec(`DROP TABLE ${name};`);
      db.exec(`ALTER TABLE ${tmp} RENAME TO ${name};`);
      for (const idx of uniqueIndexes || []) db.exec(idx);
    });
    trx();
    console.log(`Rebuilt table ${name} for multi-tenant uniqueness`);
    return true;
  } catch (e) {
    console.warn(`Skip rebuild of ${name}: ${e.message}`);
    return false;
  } finally {
    if (wasFkOn) db.pragma('foreign_keys = ON');
  }
}

const TABLE_REBUILDS = [
  {
    name: 'users',
    isAlreadyNew: (sql) => !/username\s+TEXT\s+UNIQUE/i.test(sql) && !/email\s+TEXT\s+UNIQUE/i.test(sql),
    createSql: `CREATE TABLE users (
      id TEXT PRIMARY KEY,
      tenant_id TEXT,
      username TEXT NOT NULL,
      email TEXT,
      password TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'cashier',
      role_id TEXT,
      full_name TEXT,
      phone TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
    columns: ['id','tenant_id','username','email','password','role','role_id','full_name','phone','is_active','created_at'],
    uniqueIndexes: [
      'CREATE UNIQUE INDEX IF NOT EXISTS idx_users_tenant_username ON users(tenant_id, username);',
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_tenant_email ON users(tenant_id, email) WHERE email IS NOT NULL AND email != '';",
    ],
  },
  {
    name: 'categories',
    isAlreadyNew: (sql) => !/name\s+TEXT\s+NOT NULL\s+UNIQUE/i.test(sql),
    createSql: `CREATE TABLE categories (
      id TEXT PRIMARY KEY,
      tenant_id TEXT,
      name TEXT NOT NULL,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
    columns: ['id','tenant_id','name','description','created_at'],
    uniqueIndexes: ['CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_tenant_name ON categories(tenant_id, name);'],
  },
  {
    name: 'brands',
    isAlreadyNew: (sql) => !/name\s+TEXT\s+NOT NULL\s+UNIQUE/i.test(sql),
    createSql: `CREATE TABLE brands (
      id TEXT PRIMARY KEY,
      tenant_id TEXT,
      name TEXT NOT NULL,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
    columns: ['id','tenant_id','name','description','created_at'],
    uniqueIndexes: ['CREATE UNIQUE INDEX IF NOT EXISTS idx_brands_tenant_name ON brands(tenant_id, name);'],
  },
  {
    name: 'products',
    isAlreadyNew: (sql) => !/sku\s+TEXT\s+UNIQUE/i.test(sql) && !/barcode\s+TEXT\s+UNIQUE/i.test(sql),
    createSql: `CREATE TABLE products (
      id TEXT PRIMARY KEY,
      tenant_id TEXT,
      name TEXT NOT NULL,
      sku TEXT,
      barcode TEXT,
      category_id TEXT,
      brand_id TEXT,
      supplier_id TEXT,
      cost_price REAL NOT NULL DEFAULT 0,
      selling_price REAL NOT NULL DEFAULT 0,
      stock_quantity INTEGER NOT NULL DEFAULT 0,
      low_stock_threshold INTEGER NOT NULL DEFAULT 10,
      unit TEXT DEFAULT 'pcs',
      size TEXT,
      color TEXT,
      description TEXT,
      image_url TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
    columns: ['id','tenant_id','name','sku','barcode','category_id','brand_id','supplier_id','cost_price','selling_price','stock_quantity','low_stock_threshold','unit','size','color','description','image_url','is_active','created_at'],
    uniqueIndexes: [
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_products_tenant_sku ON products(tenant_id, sku) WHERE sku IS NOT NULL AND sku != '';",
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_products_tenant_barcode ON products(tenant_id, barcode) WHERE barcode IS NOT NULL AND barcode != '';",
    ],
  },
  {
    name: 'sales',
    isAlreadyNew: (sql) => !/invoice_number\s+TEXT\s+UNIQUE/i.test(sql),
    createSql: `CREATE TABLE sales (
      id TEXT PRIMARY KEY,
      tenant_id TEXT,
      invoice_number TEXT NOT NULL,
      customer_id TEXT,
      user_id TEXT,
      subtotal REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      discount_type TEXT DEFAULT 'fixed' CHECK(discount_type IN ('percentage', 'fixed')),
      vat_amount REAL NOT NULL DEFAULT 0,
      vat_percentage REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      due_amount REAL NOT NULL DEFAULT 0,
      payment_method TEXT DEFAULT 'cash' CHECK(payment_method IN ('cash', 'bank', 'bkash', 'mixed')),
      payment_status TEXT DEFAULT 'paid' CHECK(payment_status IN ('paid', 'partial', 'due')),
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
    columns: ['id','tenant_id','invoice_number','customer_id','user_id','subtotal','discount_amount','discount_type','vat_amount','vat_percentage','total_amount','paid_amount','due_amount','payment_method','payment_status','notes','created_at'],
    uniqueIndexes: ['CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_tenant_invoice ON sales(tenant_id, invoice_number);'],
  },
  {
    name: 'purchases',
    isAlreadyNew: (sql) => !/reference_number\s+TEXT\s+UNIQUE/i.test(sql),
    createSql: `CREATE TABLE purchases (
      id TEXT PRIMARY KEY,
      tenant_id TEXT,
      reference_number TEXT NOT NULL,
      supplier_id TEXT,
      user_id TEXT,
      total_amount REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      due_amount REAL NOT NULL DEFAULT 0,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'received', 'partial')),
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
    columns: ['id','tenant_id','reference_number','supplier_id','user_id','total_amount','paid_amount','due_amount','status','notes','created_at'],
    uniqueIndexes: ['CREATE UNIQUE INDEX IF NOT EXISTS idx_purchases_tenant_ref ON purchases(tenant_id, reference_number);'],
  },
  {
    name: 'roles',
    isAlreadyNew: (sql) => !/name\s+TEXT\s+NOT NULL\s+UNIQUE/i.test(sql),
    createSql: `CREATE TABLE roles (
      id TEXT PRIMARY KEY,
      tenant_id TEXT,
      name TEXT NOT NULL,
      description TEXT,
      permissions TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
    columns: ['id','tenant_id','name','description','permissions','is_active','created_at'],
    uniqueIndexes: ['CREATE UNIQUE INDEX IF NOT EXISTS idx_roles_tenant_name ON roles(tenant_id, name);'],
  },
  {
    name: 'settings',
    isAlreadyNew: (sql) => !/key\s+TEXT\s+UNIQUE/i.test(sql),
    createSql: `CREATE TABLE settings (
      id TEXT PRIMARY KEY,
      tenant_id TEXT,
      key TEXT NOT NULL,
      value TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
    columns: ['id','tenant_id','key','value','created_at'],
    uniqueIndexes: ['CREATE UNIQUE INDEX IF NOT EXISTS idx_settings_tenant_key ON settings(tenant_id, key);'],
  },
];
for (const spec of TABLE_REBUILDS) rebuildTable(spec);

// Create composite indexes for tenant-scoped lookups (speeds up every query)
const TENANT_INDEXES = [
  { table: 'customers' }, { table: 'suppliers' }, { table: 'sale_items' },
  { table: 'purchase_items' }, { table: 'expenses' }, { table: 'employees' },
  { table: 'activity_logs' }, { table: 'transactions' },
];
for (const { table } of TENANT_INDEXES) {
  try { db.exec(`CREATE INDEX IF NOT EXISTS idx_${table}_tenant ON ${table}(tenant_id)`); } catch (e) { /* ignore */ }
}

// Seed default roles if none exist
const existingRoles = db.prepare('SELECT COUNT(*) as count FROM roles').get();
if (existingRoles.count === 0) {
  const allMenus = JSON.stringify(['dashboard','pos','products','categories','brands','suppliers','sales','purchases','customers','expenses','transactions','employees','reports','settings','roles','user_access']);
  const cashierMenus = JSON.stringify(['dashboard','pos','sales']);
  const managerMenus = JSON.stringify(['dashboard','pos','products','categories','brands','suppliers','sales','purchases','customers','expenses','transactions','reports']);

  const insertRole = db.prepare('INSERT INTO roles (id, name, description, permissions) VALUES (?, ?, ?, ?)');
  const adminRoleId = uuidv4();
  const managerRoleId = uuidv4();
  const cashierRoleId = uuidv4();
  insertRole.run(adminRoleId, 'Admin', 'Full access to all features', allMenus);
  insertRole.run(managerRoleId, 'Manager', 'Access to most features except settings and user management', managerMenus);
  insertRole.run(cashierRoleId, 'Cashier', 'Basic POS and sales access', cashierMenus);
  console.log('Default roles created (Admin, Manager, Cashier)');

  // Link existing admin user to Admin role
  db.prepare("UPDATE users SET role_id = ? WHERE role = 'admin'").run(adminRoleId);
}

// Migration: ensure Admin/Manager roles include 'transactions' permission
try {
  const rolesToPatch = db.prepare("SELECT id, name, permissions FROM roles WHERE name IN ('Admin','Manager')").all();
  const updateRolePerms = db.prepare('UPDATE roles SET permissions = ? WHERE id = ?');
  for (const r of rolesToPatch) {
    let perms = [];
    try { perms = JSON.parse(r.permissions || '[]'); } catch { perms = []; }
    if (!perms.includes('transactions')) {
      perms.push('transactions');
      updateRolePerms.run(JSON.stringify(perms), r.id);
    }
  }
} catch (e) {
  // roles table may not exist yet on fresh DB; ignore
}

// Seed default admin user if none exists
const existingAdmin = db.prepare('SELECT id FROM users WHERE username = ?').get('admin');
if (!existingAdmin) {
  const hashedPassword = bcrypt.hashSync('admin123', 10);
  db.prepare(`
    INSERT INTO users (id, username, email, password, role, full_name, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(uuidv4(), 'admin', 'admin@easypos.com', hashedPassword, 'admin', 'System Admin', 1);
  console.log('Default admin user created (admin / admin123)');
}

// Seed default settings if none exist
const existingSettings = db.prepare('SELECT COUNT(*) as count FROM settings').get();
if (existingSettings.count === 0) {
  const defaultSettings = [
    { key: 'company_name', value: 'EasyPOS Store' },
    { key: 'company_address', value: '123 Main Street' },
    { key: 'company_phone', value: '+880-1234-567890' },
    { key: 'company_email', value: 'info@easypos.com' },
    { key: 'vat_percentage', value: '5' },
    { key: 'currency', value: 'BDT' },
    { key: 'currency_symbol', value: '৳' },
    { key: 'low_stock_threshold', value: '10' },
    { key: 'invoice_prefix', value: 'INV' },
    { key: 'receipt_footer', value: 'Thank you for your purchase!' },
  ];
  const insertSetting = db.prepare('INSERT INTO settings (id, key, value) VALUES (?, ?, ?)');
  for (const s of defaultSettings) {
    insertSetting.run(uuidv4(), s.key, s.value);
  }
  console.log('Default settings created');
}

module.exports = db;
