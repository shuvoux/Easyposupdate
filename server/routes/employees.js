const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { auth } = require('../middleware/auth');

// GET /api/employees
router.get('/', auth, (req, res) => {
  try {
    const { is_active, page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    let where = ['tenant_id = ?'];
    let params = [req.user.tenant_id];

    if (is_active !== undefined) {
      where.push('is_active = ?');
      params.push(parseInt(is_active));
    }

    const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = db.prepare(`SELECT COUNT(*) as count FROM employees ${whereClause}`).get(...params).count;

    const employees = db.prepare(`
      SELECT * FROM employees ${whereClause} ORDER BY name ASC LIMIT ? OFFSET ?
    `).all(...params, parseInt(limit), offset);

    res.json({ data: employees, total, page: parseInt(page), limit: parseInt(limit), totalPages: Math.ceil(total / parseInt(limit)) });
  } catch (err) {
    console.error('List employees error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/employees/:id
router.get('/:id', auth, (req, res) => {
  try {
    const employee = db.prepare('SELECT * FROM employees WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!employee) return res.status(404).json({ error: 'Employee not found' });
    res.json(employee);
  } catch (err) {
    console.error('Get employee error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/employees
router.post('/', auth, (req, res) => {
  try {
    const { name, email, phone, role, salary, join_date } = req.body;
    if (!name) return res.status(400).json({ error: 'Employee name is required' });

    const id = uuidv4();
    db.prepare(`
      INSERT INTO employees (id, tenant_id, name, email, phone, role, salary, join_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.user.tenant_id, name, email || null, phone || null, role || null, salary || 0, join_date || null);

    const employee = db.prepare('SELECT * FROM employees WHERE id = ? AND tenant_id = ?').get(id, req.user.tenant_id);
    res.status(201).json(employee);
  } catch (err) {
    console.error('Create employee error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/employees/:id
router.put('/:id', auth, (req, res) => {
  try {
    const existing = db.prepare('SELECT * FROM employees WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!existing) return res.status(404).json({ error: 'Employee not found' });

    const { name, email, phone, role, salary, join_date, is_active } = req.body;
    db.prepare(`
      UPDATE employees SET name = ?, email = ?, phone = ?, role = ?, salary = ?, join_date = ?, is_active = ?
      WHERE id = ? AND tenant_id = ?
    `).run(
      name ?? existing.name, email ?? existing.email, phone ?? existing.phone,
      role ?? existing.role, salary ?? existing.salary, join_date ?? existing.join_date,
      is_active ?? existing.is_active, req.params.id, req.user.tenant_id
    );

    const employee = db.prepare('SELECT * FROM employees WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    res.json(employee);
  } catch (err) {
    console.error('Update employee error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/employees/:id
router.delete('/:id', auth, (req, res) => {
  try {
    const existing = db.prepare('SELECT id FROM employees WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!existing) return res.status(404).json({ error: 'Employee not found' });

    db.prepare('DELETE FROM employees WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ message: 'Employee deleted successfully' });
  } catch (err) {
    console.error('Delete employee error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
