const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { auth } = require('../middleware/auth');

// GET /api/categories
router.get('/', auth, (req, res) => {
  try {
    const categories = db.prepare(`
      SELECT c.*, COUNT(p.id) as product_count
      FROM categories c
      LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1 AND p.tenant_id = ?
      WHERE c.tenant_id = ?
      GROUP BY c.id
      ORDER BY c.name ASC
    `).all(req.user.tenant_id, req.user.tenant_id);
    res.json(categories);
  } catch (err) {
    console.error('List categories error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/categories/:id
router.get('/:id', auth, (req, res) => {
  try {
    const category = db.prepare('SELECT * FROM categories WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!category) return res.status(404).json({ error: 'Category not found' });
    res.json(category);
  } catch (err) {
    console.error('Get category error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/categories
router.post('/', auth, (req, res) => {
  try {
    const { name, description } = req.body;
    if (!name) return res.status(400).json({ error: 'Category name is required' });

    const existing = db.prepare('SELECT id FROM categories WHERE tenant_id = ? AND name = ?').get(req.user.tenant_id, name);
    if (existing) return res.status(409).json({ error: 'Category already exists' });

    const id = uuidv4();
    db.prepare('INSERT INTO categories (id, tenant_id, name, description) VALUES (?, ?, ?, ?)').run(id, req.user.tenant_id, name, description || null);

    const category = db.prepare('SELECT * FROM categories WHERE id = ? AND tenant_id = ?').get(id, req.user.tenant_id);
    res.status(201).json(category);
  } catch (err) {
    console.error('Create category error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/categories/:id
router.put('/:id', auth, (req, res) => {
  try {
    const existing = db.prepare('SELECT * FROM categories WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!existing) return res.status(404).json({ error: 'Category not found' });

    const { name, description } = req.body;
    if (name && name !== existing.name) {
      const dup = db.prepare('SELECT id FROM categories WHERE tenant_id = ? AND name = ? AND id != ?').get(req.user.tenant_id, name, req.params.id);
      if (dup) return res.status(409).json({ error: 'Category name already exists' });
    }

    db.prepare('UPDATE categories SET name = ?, description = ? WHERE id = ? AND tenant_id = ?')
      .run(name ?? existing.name, description ?? existing.description, req.params.id, req.user.tenant_id);

    const category = db.prepare('SELECT * FROM categories WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    res.json(category);
  } catch (err) {
    console.error('Update category error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/categories/:id
router.delete('/:id', auth, (req, res) => {
  try {
    const existing = db.prepare('SELECT id FROM categories WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Category not found' });

    const products = db.prepare('SELECT COUNT(*) as count FROM products WHERE category_id = ? AND is_active = 1').get(req.params.id);
    if (products.count > 0) {
      return res.status(400).json({ error: 'Cannot delete category with active products' });
    }

    db.prepare('DELETE FROM categories WHERE id = ?').run(req.params.id);
    res.json({ message: 'Category deleted successfully' });
  } catch (err) {
    console.error('Delete category error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
