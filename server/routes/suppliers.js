const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { auth } = require('../middleware/auth');

// GET /api/suppliers
router.get('/', auth, (req, res) => {
  try {
    const suppliers = db.prepare('SELECT * FROM suppliers WHERE tenant_id = ? ORDER BY name ASC').all(req.user.tenant_id);
    res.json(suppliers);
  } catch (err) {
    console.error('List suppliers error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/suppliers/:id
router.get('/:id', auth, (req, res) => {
  try {
    const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!supplier) return res.status(404).json({ error: 'Supplier not found' });

    // Include purchase history
    const purchases = db.prepare(`
      SELECT * FROM purchases WHERE supplier_id = ? AND tenant_id = ? ORDER BY created_at DESC
    `).all(req.params.id, req.user.tenant_id);

    res.json({ ...supplier, purchases });
  } catch (err) {
    console.error('Get supplier error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/suppliers
router.post('/', auth, (req, res) => {
  try {
    const { name, company, email, phone, address } = req.body;
    if (!name) return res.status(400).json({ error: 'Supplier name is required' });

    const id = uuidv4();
    db.prepare('INSERT INTO suppliers (id, tenant_id, name, company, email, phone, address) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, req.user.tenant_id, name, company || null, email || null, phone || null, address || null);

    const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ? AND tenant_id = ?').get(id, req.user.tenant_id);
    res.status(201).json(supplier);
  } catch (err) {
    console.error('Create supplier error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/suppliers/:id
router.put('/:id', auth, (req, res) => {
  try {
    const existing = db.prepare('SELECT * FROM suppliers WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!existing) return res.status(404).json({ error: 'Supplier not found' });

    const { name, company, email, phone, address } = req.body;
    db.prepare('UPDATE suppliers SET name = ?, company = ?, email = ?, phone = ?, address = ? WHERE id = ? AND tenant_id = ?')
      .run(name ?? existing.name, company ?? existing.company, email ?? existing.email, phone ?? existing.phone, address ?? existing.address, req.params.id, req.user.tenant_id);

    const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    res.json(supplier);
  } catch (err) {
    console.error('Update supplier error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/suppliers/:id
router.delete('/:id', auth, (req, res) => {
  try {
    const existing = db.prepare('SELECT id FROM suppliers WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!existing) return res.status(404).json({ error: 'Supplier not found' });

    db.prepare('DELETE FROM suppliers WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ message: 'Supplier deleted successfully' });
  } catch (err) {
    console.error('Delete supplier error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
