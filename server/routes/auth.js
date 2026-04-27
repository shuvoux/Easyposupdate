const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { auth, JWT_SECRET } = require('../middleware/auth');

// POST /api/auth/login  (tenant-scoped: resolves tenant from subdomain)
router.post('/login', (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }
    if (!req.tenant) {
      return res.status(404).json({ error: 'Unknown tenant. Please use your shop subdomain.' });
    }
    // Tenant status enforcement (except trial which is allowed to login)
    const t = req.tenant;
    if (t.status === 'suspended') return res.status(403).json({ error: 'Account suspended. Contact support.' });
    if (t.status === 'canceled') return res.status(403).json({ error: 'Account canceled.' });

    const user = db.prepare('SELECT * FROM users WHERE username = ? AND tenant_id = ? AND is_active = 1').get(username, t.id);
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const validPassword = bcrypt.compareSync(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Get role permissions (scoped to this tenant via role.tenant_id)
    let permissions = [];
    let role_name = user.role;
    if (user.role_id) {
      const roleData = db.prepare('SELECT name, permissions FROM roles WHERE id = ? AND tenant_id = ? AND is_active = 1').get(user.role_id, t.id);
      if (roleData) {
        permissions = JSON.parse(roleData.permissions);
        role_name = roleData.name;
      }
    } else if (user.role === 'admin') {
      permissions = ['dashboard','pos','products','categories','brands','suppliers','sales','purchases','customers','expenses','transactions','employees','reports','settings','roles','user_access'];
    }

    const token = jwt.sign(
      {
        id: user.id,
        username: user.username,
        role: user.role,
        full_name: user.full_name,
        tenant_id: t.id,
        tenant_subdomain: t.subdomain,
        permissions,
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    const { password: _, ...userWithoutPassword } = user;
    res.json({
      token,
      user: { ...userWithoutPassword, permissions, role_name },
      tenant: {
        id: t.id,
        name: t.name,
        subdomain: t.subdomain,
        status: t.status,
        trial_ends_at: t.trial_ends_at,
        currency: t.currency,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/auth/register
router.post('/register', (req, res) => {
  try {
    const { username, email, password, role, full_name, phone } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (existing) {
      return res.status(409).json({ error: 'Username already exists' });
    }

    if (email) {
      const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existingEmail) {
        return res.status(409).json({ error: 'Email already exists' });
      }
    }

    const hashedPassword = bcrypt.hashSync(password, 10);
    const id = uuidv4();

    db.prepare(`
      INSERT INTO users (id, username, email, password, role, full_name, phone)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, username, email || null, hashedPassword, role || 'cashier', full_name || null, phone || null);

    const user = db.prepare('SELECT id, username, email, role, full_name, phone, is_active, created_at FROM users WHERE id = ?').get(id);
    res.status(201).json(user);
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/auth/profile
router.get('/profile', auth, (req, res) => {
  try {
    const user = db.prepare('SELECT id, username, email, role, full_name, phone, is_active, role_id, created_at FROM users WHERE id = ?').get(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    let permissions = [];
    let role_name = user.role;
    if (user.role_id) {
      const roleData = db.prepare('SELECT name, permissions FROM roles WHERE id = ? AND is_active = 1').get(user.role_id);
      if (roleData) {
        permissions = JSON.parse(roleData.permissions);
        role_name = roleData.name;
      }
    } else if (user.role === 'admin') {
      permissions = ['dashboard','pos','products','categories','brands','suppliers','sales','purchases','customers','expenses','transactions','employees','reports','settings','roles','user_access'];
    }

    // Attach tenant context if available
    let tenantInfo = null;
    if (user.tenant_id) {
      const t = db.prepare('SELECT id, name, subdomain, status, trial_ends_at, currency FROM tenants WHERE id = ?').get(user.tenant_id);
      if (t) tenantInfo = t;
    }

    res.json({ ...user, permissions, role_name, tenant: tenantInfo });
  } catch (err) {
    console.error('Profile error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/auth/change-password
router.put('/change-password', auth, (req, res) => {
  try {
    const { current_password, new_password } = req.body;
    if (!current_password || !new_password) {
      return res.status(400).json({ error: 'Current password and new password are required' });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const validPassword = bcrypt.compareSync(current_password, user.password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    const hashedPassword = bcrypt.hashSync(new_password, 10);
    db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hashedPassword, req.user.id);

    res.json({ message: 'Password changed successfully' });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
