const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { auth } = require('../middleware/auth');

// GET /api/customers
router.get('/', auth, (req, res) => {
  try {
    const { search, page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    let where = ['tenant_id = ?'];
    let params = [req.user.tenant_id];

    if (search) {
      where.push('(name LIKE ? OR phone LIKE ? OR email LIKE ?)');
      const term = `%${search}%`;
      params.push(term, term, term);
    }

    const whereClause = 'WHERE ' + where.join(' AND ');
    const total = db.prepare(`SELECT COUNT(*) as count FROM customers ${whereClause}`).get(...params).count;

    const customers = db.prepare(`
      SELECT * FROM customers ${whereClause} ORDER BY name ASC LIMIT ? OFFSET ?
    `).all(...params, parseInt(limit), offset);

    res.json({ data: customers, total, page: parseInt(page), limit: parseInt(limit), totalPages: Math.ceil(total / parseInt(limit)) });
  } catch (err) {
    console.error('List customers error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/customers/:id
router.get('/:id', auth, (req, res) => {
  try {
    const customer = db.prepare('SELECT * FROM customers WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    res.json(customer);
  } catch (err) {
    console.error('Get customer error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/customers/:id/transactions
router.get('/:id/transactions', auth, (req, res) => {
  try {
    const customer = db.prepare('SELECT id FROM customers WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!customer) return res.status(404).json({ error: 'Customer not found' });

    const { page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const total = db.prepare('SELECT COUNT(*) as count FROM sales WHERE customer_id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id).count;

    const sales = db.prepare(`
      SELECT s.*, u.full_name as user_name
      FROM sales s
      LEFT JOIN users u ON s.user_id = u.id
      WHERE s.customer_id = ? AND s.tenant_id = ?
      ORDER BY s.created_at DESC
      LIMIT ? OFFSET ?
    `).all(req.params.id, req.user.tenant_id, parseInt(limit), offset);

    res.json({ data: sales, total, page: parseInt(page), limit: parseInt(limit), totalPages: Math.ceil(total / parseInt(limit)) });
  } catch (err) {
    console.error('Customer transactions error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/customers
router.post('/', auth, (req, res) => {
  try {
    const { name, email, phone, address } = req.body;
    if (!name) return res.status(400).json({ error: 'Customer name is required' });

    if (phone) {
      const dup = db.prepare('SELECT id FROM customers WHERE phone = ? AND tenant_id = ?').get(phone, req.user.tenant_id);
      if (dup) return res.status(409).json({ error: 'Customer phone already exists' });
    }
    if (email) {
      const dup = db.prepare('SELECT id FROM customers WHERE email = ? AND tenant_id = ?').get(email, req.user.tenant_id);
      if (dup) return res.status(409).json({ error: 'Customer email already exists' });
    }

    const id = uuidv4();
    db.prepare('INSERT INTO customers (id, tenant_id, name, email, phone, address) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, req.user.tenant_id, name, email || null, phone || null, address || null);

    const customer = db.prepare('SELECT * FROM customers WHERE id = ? AND tenant_id = ?').get(id, req.user.tenant_id);
    res.status(201).json(customer);
  } catch (err) {
    console.error('Create customer error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/customers/:id
router.put('/:id', auth, (req, res) => {
  try {
    const existing = db.prepare('SELECT * FROM customers WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!existing) return res.status(404).json({ error: 'Customer not found' });

    const { name, email, phone, address } = req.body;

    if (phone && phone !== existing.phone) {
      const dup = db.prepare('SELECT id FROM customers WHERE phone = ? AND id != ? AND tenant_id = ?').get(phone, req.params.id, req.user.tenant_id);
      if (dup) return res.status(409).json({ error: 'Customer phone already exists' });
    }
    if (email && email !== existing.email) {
      const dup = db.prepare('SELECT id FROM customers WHERE email = ? AND id != ? AND tenant_id = ?').get(email, req.params.id, req.user.tenant_id);
      if (dup) return res.status(409).json({ error: 'Customer email already exists' });
    }

    db.prepare('UPDATE customers SET name = ?, email = ?, phone = ?, address = ? WHERE id = ? AND tenant_id = ?')
      .run(name ?? existing.name, email ?? existing.email, phone ?? existing.phone, address ?? existing.address, req.params.id, req.user.tenant_id);

    const customer = db.prepare('SELECT * FROM customers WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    res.json(customer);
  } catch (err) {
    console.error('Update customer error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/customers/:id
router.delete('/:id', auth, (req, res) => {
  try {
    const existing = db.prepare('SELECT id FROM customers WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!existing) return res.status(404).json({ error: 'Customer not found' });

    db.prepare('DELETE FROM customers WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ message: 'Customer deleted successfully' });
  } catch (err) {
    console.error('Delete customer error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/customers/:id/payment
router.post('/:id/payment', auth, (req, res) => {
  try {
    const customer = db.prepare('SELECT * FROM customers WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!customer) return res.status(404).json({ error: 'Customer not found' });

    const { amount, payment_method = 'cash', notes } = req.body;
    if (!amount || amount <= 0) {
      return res.status(400).json({ error: 'Valid payment amount is required' });
    }

    const newDue = Math.max(0, customer.total_due - amount);
    db.prepare('UPDATE customers SET total_due = ? WHERE id = ? AND tenant_id = ?').run(newDue, req.params.id, req.user.tenant_id);

    // Log the payment
    db.prepare('INSERT INTO activity_logs (id, user_id, action, details) VALUES (?, ?, ?, ?)')
      .run(uuidv4(), req.user.id, 'customer_payment', `Payment of ${amount} from ${customer.name}. Method: ${payment_method}. ${notes || ''}`);

    const updated = db.prepare('SELECT * FROM customers WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    res.json({ message: 'Payment recorded', customer: updated });
  } catch (err) {
    console.error('Customer payment error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/customers/:id/loyalty
router.put('/:id/loyalty', auth, (req, res) => {
  try {
    const customer = db.prepare('SELECT * FROM customers WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!customer) return res.status(404).json({ error: 'Customer not found' });

    const { loyalty_points } = req.body;
    if (loyalty_points === undefined || loyalty_points === null) {
      return res.status(400).json({ error: 'Loyalty points value is required' });
    }

    db.prepare('UPDATE customers SET loyalty_points = ? WHERE id = ? AND tenant_id = ?').run(loyalty_points, req.params.id, req.user.tenant_id);

    const updated = db.prepare('SELECT * FROM customers WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    res.json(updated);
  } catch (err) {
    console.error('Update loyalty error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
