const express = require('express');
const cors = require('cors');
const path = require('path');

// Initialize database (creates tables + seed data on first run)
require('./db');

const { resolveTenant } = require('./middleware/tenant');

const app = express();
const PORT = process.env.PORT || 5001;

// Middleware
app.use(cors({
  origin: true,
  credentials: true,
  exposedHeaders: ['x-tenant-subdomain'],
}));
// Stripe webhook needs the raw body for signature verification — mount BEFORE express.json
app.use('/api/billing/webhook/stripe', express.raw({ type: 'application/json' }));

app.use(express.json({ limit: '10mb' }));

// Resolve tenant (non-blocking) on every request -- sets req.tenant, req.tenantSubdomain
app.use(resolveTenant);

// Serve uploaded images as static files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// --- Platform (owner panel + public signup) routes -- NOT tenant-scoped ---
app.use('/api/public', require('./routes/public'));
app.use('/api/platform', require('./routes/platform'));

// --- Tenant-scoped routes ---
app.use('/api/upload', require('./routes/upload'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/categories', require('./routes/categories'));
app.use('/api/brands', require('./routes/brands'));
app.use('/api/suppliers', require('./routes/suppliers'));
app.use('/api/sales', require('./routes/sales'));
app.use('/api/purchases', require('./routes/purchases'));
app.use('/api/customers', require('./routes/customers'));
app.use('/api/expenses', require('./routes/expenses'));
app.use('/api/employees', require('./routes/employees'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/roles', require('./routes/roles'));
app.use('/api/user-access', require('./routes/useraccess'));
app.use('/api/transactions', require('./routes/transactions'));
app.use('/api/billing', require('./routes/billing'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`EasyPOS server running on port ${PORT}`);
});

module.exports = app;
