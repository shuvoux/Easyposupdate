const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { auth } = require('../middleware/auth');

// GET /api/brands
router.get('/', auth, (req, res) => {
  try {
    const brands = db.prepare(`
      SELECT b.*, COUNT(p.id) as product_count
      FROM brands b
      LEFT JOIN products p ON p.brand_id = b.id AND p.is_active = 1 AND p.tenant_id = ?
      WHERE b.tenant_id = ?
      GROUP BY b.id
      ORDER BY b.name ASC
    `).all(req.user.tenant_id, req.user.tenant_id);
    res.json(brands);
  } catch (err) {
    console.error('List brands error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/brands/:id
router.get('/:id', auth, (req, res) => {
  try {
    const brand = db.prepare('SELECT * FROM brands WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!brand) return res.status(404).json({ error: 'Brand not found' });
    res.json(brand);
  } catch (err) {
    console.error('Get brand error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/brands
router.post('/', auth, (req, res) => {
  try {
    const { name, description } = req.body;
    if (!name) return res.status(400).json({ error: 'Brand name is required' });

    const existing = db.prepare('SELECT id FROM brands WHERE name = ? AND tenant_id = ?').get(name, req.user.tenant_id);
    if (existing) return res.status(409).json({ error: 'Brand already exists' });

    const id = uuidv4();
    db.prepare('INSERT INTO brands (id, tenant_id, name, description) VALUES (?, ?, ?, ?)').run(id, req.user.tenant_id, name, description || null);

    const brand = db.prepare('SELECT * FROM brands WHERE id = ? AND tenant_id = ?').get(id, req.user.tenant_id);
    res.status(201).json(brand);
  } catch (err) {
    console.error('Create brand error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/brands/:id
router.put('/:id', auth, (req, res) => {
  try {
    const existing = db.prepare('SELECT * FROM brands WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!existing) return res.status(404).json({ error: 'Brand not found' });

    const { name, description } = req.body;
    if (name && name !== existing.name) {
      const dup = db.prepare('SELECT id FROM brands WHERE name = ? AND id != ? AND tenant_id = ?').get(name, req.params.id, req.user.tenant_id);
      if (dup) return res.status(409).json({ error: 'Brand name already exists' });
    }

    db.prepare('UPDATE brands SET name = ?, description = ? WHERE id = ? AND tenant_id = ?')
      .run(name ?? existing.name, description ?? existing.description, req.params.id, req.user.tenant_id);

    const brand = db.prepare('SELECT * FROM brands WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    res.json(brand);
  } catch (err) {
    console.error('Update brand error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/brands/:id
router.delete('/:id', auth, (req, res) => {
  try {
    const existing = db.prepare('SELECT id FROM brands WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!existing) return res.status(404).json({ error: 'Brand not found' });

    const products = db.prepare('SELECT COUNT(*) as count FROM products WHERE brand_id = ? AND is_active = 1 AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (products.count > 0) {
      return res.status(400).json({ error: 'Cannot delete brand with active products' });
    }

    db.prepare('DELETE FROM brands WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ message: 'Brand deleted successfully' });
  } catch (err) {
    console.error('Delete brand error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
