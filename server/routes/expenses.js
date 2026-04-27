const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { auth } = require('../middleware/auth');

// GET /api/expenses
router.get('/', auth, (req, res) => {
  try {
    const { category, start_date, end_date, page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    let where = [];
    let params = [];

    where.push('e.tenant_id = ?'); params.push(req.user.tenant_id);
    if (category) { where.push('e.category = ?'); params.push(category); }
    if (start_date) { where.push('e.date >= ?'); params.push(start_date); }
    if (end_date) { where.push('e.date <= ?'); params.push(end_date); }

    const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = db.prepare(`SELECT COUNT(*) as count FROM expenses e ${whereClause}`).get(...params).count;

    const expenses = db.prepare(`
      SELECT e.*, u.full_name as user_name
      FROM expenses e
      LEFT JOIN users u ON e.user_id = u.id
      ${whereClause}
      ORDER BY e.date DESC, e.created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, parseInt(limit), offset);

    res.json({ data: expenses, total, page: parseInt(page), limit: parseInt(limit), totalPages: Math.ceil(total / parseInt(limit)) });
  } catch (err) {
    console.error('List expenses error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/expenses/:id
router.get('/:id', auth, (req, res) => {
  try {
    const expense = db.prepare('SELECT * FROM expenses WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!expense) return res.status(404).json({ error: 'Expense not found' });
    res.json(expense);
  } catch (err) {
    console.error('Get expense error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/expenses
router.post('/', auth, (req, res) => {
  try {
    const { category, description, amount, payment_method, reference, date } = req.body;
    if (!category || !amount) {
      return res.status(400).json({ error: 'Category and amount are required' });
    }

    const id = uuidv4();
    db.prepare(`
      INSERT INTO expenses (id, tenant_id, category, description, amount, payment_method, reference, user_id, date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.user.tenant_id, category, description || null, amount, payment_method || null, reference || null, req.user.id, date || new Date().toISOString().split('T')[0]);

    const expense = db.prepare('SELECT * FROM expenses WHERE id = ? AND tenant_id = ?').get(id, req.user.tenant_id);
    res.status(201).json(expense);
  } catch (err) {
    console.error('Create expense error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/expenses/:id
router.put('/:id', auth, (req, res) => {
  try {
    const existing = db.prepare('SELECT * FROM expenses WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!existing) return res.status(404).json({ error: 'Expense not found' });

    const { category, description, amount, payment_method, reference, date } = req.body;
    db.prepare(`
      UPDATE expenses SET category = ?, description = ?, amount = ?, payment_method = ?, reference = ?, date = ?
      WHERE id = ? AND tenant_id = ?
    `).run(
      category ?? existing.category, description ?? existing.description, amount ?? existing.amount,
      payment_method ?? existing.payment_method, reference ?? existing.reference, date ?? existing.date,
      req.params.id, req.user.tenant_id
    );

    const expense = db.prepare('SELECT * FROM expenses WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    res.json(expense);
  } catch (err) {
    console.error('Update expense error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/expenses/:id
router.delete('/:id', auth, (req, res) => {
  try {
    const existing = db.prepare('SELECT id FROM expenses WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!existing) return res.status(404).json({ error: 'Expense not found' });

    db.prepare('DELETE FROM expenses WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ message: 'Expense deleted successfully' });
  } catch (err) {
    console.error('Delete expense error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
