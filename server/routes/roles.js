const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { auth } = require('../middleware/auth');

// GET /api/roles - List all roles
router.get('/', auth, (req, res) => {
  try {
    const roles = db.prepare('SELECT * FROM roles WHERE is_active = 1 AND tenant_id = ? ORDER BY created_at ASC').all(req.user.tenant_id);
    const parsed = roles.map(r => ({ ...r, permissions: JSON.parse(r.permissions) }));
    res.json(parsed);
  } catch (err) {
    console.error('Get roles error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/roles/:id - Get single role
router.get('/:id', auth, (req, res) => {
  try {
    const role = db.prepare('SELECT * FROM roles WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!role) return res.status(404).json({ error: 'Role not found' });
    role.permissions = JSON.parse(role.permissions);
    res.json(role);
  } catch (err) {
    console.error('Get role error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/roles - Create role
router.post('/', auth, (req, res) => {
  try {
    const { name, description, permissions } = req.body;
    if (!name) return res.status(400).json({ error: 'Role name is required' });
    if (!permissions || !Array.isArray(permissions)) {
      return res.status(400).json({ error: 'Permissions must be an array' });
    }

    const existing = db.prepare('SELECT id FROM roles WHERE name = ? AND tenant_id = ?').get(name, req.user.tenant_id);
    if (existing) return res.status(409).json({ error: 'Role name already exists' });

    const id = uuidv4();
    db.prepare('INSERT INTO roles (id, tenant_id, name, description, permissions) VALUES (?, ?, ?, ?, ?)').run(
      id, req.user.tenant_id, name, description || null, JSON.stringify(permissions)
    );

    const role = db.prepare('SELECT * FROM roles WHERE id = ? AND tenant_id = ?').get(id, req.user.tenant_id);
    role.permissions = JSON.parse(role.permissions);
    res.status(201).json(role);
  } catch (err) {
    console.error('Create role error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/roles/:id - Update role
router.put('/:id', auth, (req, res) => {
  try {
    const { name, description, permissions } = req.body;
    const existing = db.prepare('SELECT * FROM roles WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!existing) return res.status(404).json({ error: 'Role not found' });

    if (name && name !== existing.name) {
      const dup = db.prepare('SELECT id FROM roles WHERE name = ? AND id != ? AND tenant_id = ?').get(name, req.params.id, req.user.tenant_id);
      if (dup) return res.status(409).json({ error: 'Role name already exists' });
    }

    db.prepare('UPDATE roles SET name = ?, description = ?, permissions = ? WHERE id = ? AND tenant_id = ?').run(
      name || existing.name,
      description !== undefined ? description : existing.description,
      permissions ? JSON.stringify(permissions) : existing.permissions,
      req.params.id,
      req.user.tenant_id
    );

    const role = db.prepare('SELECT * FROM roles WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    role.permissions = JSON.parse(role.permissions);
    res.json(role);
  } catch (err) {
    console.error('Update role error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/roles/:id - Soft delete role
router.delete('/:id', auth, (req, res) => {
  try {
    const role = db.prepare('SELECT * FROM roles WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!role) return res.status(404).json({ error: 'Role not found' });

    // Check if any users have this role
    const usersWithRole = db.prepare('SELECT COUNT(*) as count FROM users WHERE role_id = ? AND is_active = 1 AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (usersWithRole.count > 0) {
      return res.status(400).json({ error: `Cannot delete role. ${usersWithRole.count} user(s) are assigned to this role.` });
    }

    db.prepare('UPDATE roles SET is_active = 0 WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ message: 'Role deleted successfully' });
  } catch (err) {
    console.error('Delete role error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
