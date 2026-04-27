const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { auth } = require('../middleware/auth');

// GET /api/user-access - List all POS users with their roles
router.get('/', auth, (req, res) => {
  try {
    const users = db.prepare(`
      SELECT u.id, u.username, u.email, u.role, u.full_name, u.phone, u.is_active, u.role_id, u.created_at,
             r.name as role_name, r.permissions as role_permissions
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id AND r.tenant_id = ?
      WHERE u.tenant_id = ?
      ORDER BY u.created_at DESC
    `).all(req.user.tenant_id, req.user.tenant_id);

    const parsed = users.map(u => ({
      ...u,
      role_permissions: u.role_permissions ? JSON.parse(u.role_permissions) : []
    }));
    res.json(parsed);
  } catch (err) {
    console.error('Get users error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/user-access - Create a POS user
router.post('/', auth, (req, res) => {
  try {
    const tenantId = req.user.tenant_id;
    const { username, password, full_name, email, phone, role_id } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }
    if (!role_id) {
      return res.status(400).json({ error: 'Role is required' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE username = ? AND tenant_id = ?').get(username, tenantId);
    if (existing) return res.status(409).json({ error: 'Username already exists' });

    if (email) {
      const existingEmail = db.prepare('SELECT id FROM users WHERE email = ? AND tenant_id = ?').get(email, tenantId);
      if (existingEmail) return res.status(409).json({ error: 'Email already exists' });
    }

    // Get role to determine the role field value
    const role = db.prepare('SELECT * FROM roles WHERE id = ? AND tenant_id = ?').get(role_id, tenantId);
    if (!role) return res.status(400).json({ error: 'Invalid role' });

    const hashedPassword = bcrypt.hashSync(password, 10);
    const id = uuidv4();

    // Use role name lowercased as the legacy role field, but store role_id for RBAC
    const legacyRole = role.name.toLowerCase() === 'admin' ? 'admin' : role.name.toLowerCase() === 'manager' ? 'manager' : 'cashier';

    db.prepare(`
      INSERT INTO users (id, tenant_id, username, email, password, role, full_name, phone, role_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, tenantId, username, email || null, hashedPassword, legacyRole, full_name || null, phone || null, role_id);

    const user = db.prepare(`
      SELECT u.id, u.username, u.email, u.role, u.full_name, u.phone, u.is_active, u.role_id, u.created_at,
             r.name as role_name
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id AND r.tenant_id = ?
      WHERE u.id = ? AND u.tenant_id = ?
    `).get(tenantId, id, tenantId);
    res.status(201).json(user);
  } catch (err) {
    console.error('Create user error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/user-access/:id - Update a POS user
router.put('/:id', auth, (req, res) => {
  try {
    const tenantId = req.user.tenant_id;
    const { username, password, full_name, email, phone, role_id, is_active } = req.body;
    const existing = db.prepare('SELECT * FROM users WHERE id = ? AND tenant_id = ?').get(req.params.id, tenantId);
    if (!existing) return res.status(404).json({ error: 'User not found' });

    if (username && username !== existing.username) {
      const dup = db.prepare('SELECT id FROM users WHERE username = ? AND id != ? AND tenant_id = ?').get(username, req.params.id, tenantId);
      if (dup) return res.status(409).json({ error: 'Username already exists' });
    }

    let legacyRole = existing.role;
    if (role_id && role_id !== existing.role_id) {
      const role = db.prepare('SELECT * FROM roles WHERE id = ? AND tenant_id = ?').get(role_id, tenantId);
      if (!role) return res.status(400).json({ error: 'Invalid role' });
      legacyRole = role.name.toLowerCase() === 'admin' ? 'admin' : role.name.toLowerCase() === 'manager' ? 'manager' : 'cashier';
    }

    const updates = {
      username: username || existing.username,
      full_name: full_name !== undefined ? full_name : existing.full_name,
      email: email !== undefined ? (email || null) : existing.email,
      phone: phone !== undefined ? (phone || null) : existing.phone,
      role_id: role_id || existing.role_id,
      role: legacyRole,
      is_active: is_active !== undefined ? is_active : existing.is_active,
    };

    if (password) {
      updates.password = bcrypt.hashSync(password, 10);
      db.prepare(`
        UPDATE users SET username = ?, full_name = ?, email = ?, phone = ?, role_id = ?, role = ?, is_active = ?, password = ?
        WHERE id = ? AND tenant_id = ?
      `).run(updates.username, updates.full_name, updates.email, updates.phone, updates.role_id, updates.role, updates.is_active, updates.password, req.params.id, tenantId);
    } else {
      db.prepare(`
        UPDATE users SET username = ?, full_name = ?, email = ?, phone = ?, role_id = ?, role = ?, is_active = ?
        WHERE id = ? AND tenant_id = ?
      `).run(updates.username, updates.full_name, updates.email, updates.phone, updates.role_id, updates.role, updates.is_active, req.params.id, tenantId);
    }

    const user = db.prepare(`
      SELECT u.id, u.username, u.email, u.role, u.full_name, u.phone, u.is_active, u.role_id, u.created_at,
             r.name as role_name
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id AND r.tenant_id = ?
      WHERE u.id = ? AND u.tenant_id = ?
    `).get(tenantId, req.params.id, tenantId);
    res.json(user);
  } catch (err) {
    console.error('Update user error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/user-access/:id - Deactivate user
router.delete('/:id', auth, (req, res) => {
  try {
    const tenantId = req.user.tenant_id;
    const user = db.prepare('SELECT * FROM users WHERE id = ? AND tenant_id = ?').get(req.params.id, tenantId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    db.prepare('UPDATE users SET is_active = 0 WHERE id = ? AND tenant_id = ?').run(req.params.id, tenantId);
    res.json({ message: 'User deactivated successfully' });
  } catch (err) {
    console.error('Delete user error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
