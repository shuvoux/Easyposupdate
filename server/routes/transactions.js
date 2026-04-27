const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { auth } = require('../middleware/auth');

// GET /api/transactions - List with filters
router.get('/', auth, (req, res) => {
  try {
    const { type, category, start_date, end_date, page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    let where = [];
    let params = [];

    where.push('t.tenant_id = ?'); params.push(req.user.tenant_id);
    if (type) { where.push('t.type = ?'); params.push(type); }
    if (category) { where.push('t.category = ?'); params.push(category); }
    if (start_date) { where.push('t.date >= ?'); params.push(start_date); }
    if (end_date) { where.push('t.date <= ?'); params.push(end_date); }

    const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = db.prepare(`SELECT COUNT(*) as count FROM transactions t ${whereClause}`).get(...params).count;

    const transactions = db.prepare(`
      SELECT t.*, u.full_name as user_name
      FROM transactions t
      LEFT JOIN users u ON t.user_id = u.id
      ${whereClause}
      ORDER BY t.date DESC, t.created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, parseInt(limit), offset);

    const incomeWhere = whereClause ? whereClause + " AND t.type = 'income'" : "WHERE t.type = 'income'";
    const expenseWhere = whereClause ? whereClause + " AND t.type = 'expense'" : "WHERE t.type = 'expense'";

    const incomeSummary = db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM transactions t ${incomeWhere}`).get(...params).total;
    const expenseSummary = db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM transactions t ${expenseWhere}`).get(...params).total;

    res.json({
      data: transactions,
      total,
      page: parseInt(page),
      limit: parseInt(limit),
      totalPages: Math.ceil(total / parseInt(limit)),
      summary: {
        total_income: incomeSummary,
        total_expense: expenseSummary,
        net: incomeSummary - expenseSummary
      }
    });
  } catch (err) {
    console.error('List transactions error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/transactions/summary
router.get('/summary', auth, (req, res) => {
  try {
    const { start_date, end_date } = req.query;
    let where = [];
    let params = [];

    where.push('tenant_id = ?'); params.push(req.user.tenant_id);
    if (start_date) { where.push('date >= ?'); params.push(start_date); }
    if (end_date) { where.push('date <= ?'); params.push(end_date); }

    const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const incomeWhere = whereClause ? whereClause + " AND type = 'income'" : "WHERE type = 'income'";
    const expenseWhere = whereClause ? whereClause + " AND type = 'expense'" : "WHERE type = 'expense'";

    const income = db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM transactions ${incomeWhere}`).get(...params).total;
    const expense = db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM transactions ${expenseWhere}`).get(...params).total;

    const byCategory = db.prepare(`
      SELECT type, category, COALESCE(SUM(amount), 0) as total, COUNT(*) as count
      FROM transactions
      ${whereClause}
      GROUP BY type, category
      ORDER BY total DESC
    `).all(...params);

    res.json({ income, expense, net: income - expense, by_category: byCategory });
  } catch (err) {
    console.error('Transaction summary error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/transactions
router.post('/', auth, (req, res) => {
  try {
    const { type, category, description, amount, payment_method, reference, date } = req.body;
    if (!type || !category || !amount) {
      return res.status(400).json({ error: 'Type, category, and amount are required' });
    }
    if (!['income', 'expense'].includes(type)) {
      return res.status(400).json({ error: 'Type must be income or expense' });
    }

    const id = uuidv4();
    db.prepare(`
      INSERT INTO transactions (id, tenant_id, type, category, description, amount, payment_method, reference, user_id, date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.user.tenant_id, type, category, description || null, amount, payment_method || null, reference || null, req.user.id, date || new Date().toISOString().split('T')[0]);

    const transaction = db.prepare('SELECT * FROM transactions WHERE id = ? AND tenant_id = ?').get(id, req.user.tenant_id);
    res.status(201).json(transaction);
  } catch (err) {
    console.error('Create transaction error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/transactions/:id
router.put('/:id', auth, (req, res) => {
  try {
    const existing = db.prepare('SELECT * FROM transactions WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!existing) return res.status(404).json({ error: 'Transaction not found' });

    const { type, category, description, amount, payment_method, reference, date } = req.body;
    db.prepare(`
      UPDATE transactions SET type = ?, category = ?, description = ?, amount = ?, payment_method = ?, reference = ?, date = ?
      WHERE id = ? AND tenant_id = ?
    `).run(
      type ?? existing.type, category ?? existing.category, description ?? existing.description,
      amount ?? existing.amount, payment_method ?? existing.payment_method, reference ?? existing.reference,
      date ?? existing.date, req.params.id, req.user.tenant_id
    );

    const transaction = db.prepare('SELECT * FROM transactions WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    res.json(transaction);
  } catch (err) {
    console.error('Update transaction error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/transactions/:id
router.delete('/:id', auth, (req, res) => {
  try {
    const existing = db.prepare('SELECT id FROM transactions WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!existing) return res.status(404).json({ error: 'Transaction not found' });

    db.prepare('DELETE FROM transactions WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ message: 'Transaction deleted successfully' });
  } catch (err) {
    console.error('Delete transaction error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
