const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { auth } = require('../middleware/auth');

// GET /api/products/low-stock
router.get('/low-stock', auth, (req, res) => {
  try {
    const products = db.prepare(`
      SELECT p.*, c.name as category_name, b.name as brand_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id AND c.tenant_id = ?
      LEFT JOIN brands b ON p.brand_id = b.id AND b.tenant_id = ?
      WHERE p.tenant_id = ? AND p.is_active = 1 AND p.stock_quantity <= p.low_stock_threshold
      ORDER BY p.stock_quantity ASC
    `).all(req.user.tenant_id, req.user.tenant_id, req.user.tenant_id);
    res.json(products);
  } catch (err) {
    console.error('Low stock error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/products
router.get('/', auth, (req, res) => {
  try {
    const { search, category_id, brand_id, page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    let where = ['p.tenant_id = ?', 'p.is_active = 1'];
    let params = [req.user.tenant_id];

    if (search) {
      where.push('(p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ?)');
      const term = `%${search}%`;
      params.push(term, term, term);
    }
    if (category_id) {
      where.push('p.category_id = ?');
      params.push(category_id);
    }
    if (brand_id) {
      where.push('p.brand_id = ?');
      params.push(brand_id);
    }

    const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';

    const total = db.prepare(`SELECT COUNT(*) as count FROM products p ${whereClause}`).get(...params).count;

    const products = db.prepare(`
      SELECT p.*, c.name as category_name, b.name as brand_name, s.name as supplier_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id AND c.tenant_id = ?
      LEFT JOIN brands b ON p.brand_id = b.id AND b.tenant_id = ?
      LEFT JOIN suppliers s ON p.supplier_id = s.id AND s.tenant_id = ?
      ${whereClause}
      ORDER BY p.created_at DESC
      LIMIT ? OFFSET ?
    `).all(req.user.tenant_id, req.user.tenant_id, req.user.tenant_id, ...params, parseInt(limit), offset);

    res.json({ data: products, total, page: parseInt(page), limit: parseInt(limit), totalPages: Math.ceil(total / parseInt(limit)) });
  } catch (err) {
    console.error('List products error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/products/:id
router.get('/:id', auth, (req, res) => {
  try {
    const product = db.prepare(`
      SELECT p.*, c.name as category_name, b.name as brand_name, s.name as supplier_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id AND c.tenant_id = ?
      LEFT JOIN brands b ON p.brand_id = b.id AND b.tenant_id = ?
      LEFT JOIN suppliers s ON p.supplier_id = s.id AND s.tenant_id = ?
      WHERE p.id = ? AND p.tenant_id = ?
    `).get(req.user.tenant_id, req.user.tenant_id, req.user.tenant_id, req.params.id, req.user.tenant_id);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    res.json(product);
  } catch (err) {
    console.error('Get product error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/products
router.post('/', auth, (req, res) => {
  try {
    const { name, sku, barcode, category_id, brand_id, supplier_id, cost_price, selling_price, stock_quantity, low_stock_threshold, unit, description, image_url, size, color } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Product name is required' });
    }

    if (sku) {
      const existing = db.prepare('SELECT id FROM products WHERE tenant_id = ? AND sku = ?').get(req.user.tenant_id, sku);
      if (existing) return res.status(409).json({ error: 'SKU already exists' });
    }
    if (barcode) {
      const existing = db.prepare('SELECT id FROM products WHERE tenant_id = ? AND barcode = ?').get(req.user.tenant_id, barcode);
      if (existing) return res.status(409).json({ error: 'Barcode already exists' });
    }

    const id = uuidv4();
    db.prepare(`
      INSERT INTO products (id, tenant_id, name, sku, barcode, category_id, brand_id, supplier_id, cost_price, selling_price, stock_quantity, low_stock_threshold, unit, description, image_url, size, color)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.user.tenant_id, name, sku || null, barcode || null, category_id || null, brand_id || null, supplier_id || null, cost_price || 0, selling_price || 0, stock_quantity || 0, low_stock_threshold || 10, unit || 'pcs', description || null, image_url || null, size || null, color || null);

    const product = db.prepare('SELECT * FROM products WHERE id = ? AND tenant_id = ?').get(id, req.user.tenant_id);
    res.status(201).json(product);
  } catch (err) {
    console.error('Create product error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/products/:id
router.put('/:id', auth, (req, res) => {
  try {
    const existing = db.prepare('SELECT * FROM products WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!existing) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const { name, sku, barcode, category_id, brand_id, supplier_id, cost_price, selling_price, stock_quantity, low_stock_threshold, unit, description, image_url, size, color } = req.body;

    if (sku && sku !== existing.sku) {
      const dup = db.prepare('SELECT id FROM products WHERE tenant_id = ? AND sku = ? AND id != ?').get(req.user.tenant_id, sku, req.params.id);
      if (dup) return res.status(409).json({ error: 'SKU already exists' });
    }
    if (barcode && barcode !== existing.barcode) {
      const dup = db.prepare('SELECT id FROM products WHERE tenant_id = ? AND barcode = ? AND id != ?').get(req.user.tenant_id, barcode, req.params.id);
      if (dup) return res.status(409).json({ error: 'Barcode already exists' });
    }

    db.prepare(`
      UPDATE products SET name = ?, sku = ?, barcode = ?, category_id = ?, brand_id = ?, supplier_id = ?,
        cost_price = ?, selling_price = ?, stock_quantity = ?, low_stock_threshold = ?, unit = ?,
        description = ?, image_url = ?, size = ?, color = ?
      WHERE id = ? AND tenant_id = ?
    `).run(
      name ?? existing.name, sku ?? existing.sku, barcode ?? existing.barcode,
      category_id ?? existing.category_id, brand_id ?? existing.brand_id, supplier_id ?? existing.supplier_id,
      cost_price ?? existing.cost_price, selling_price ?? existing.selling_price,
      stock_quantity ?? existing.stock_quantity, low_stock_threshold ?? existing.low_stock_threshold,
      unit ?? existing.unit, description ?? existing.description, image_url ?? existing.image_url,
      size ?? existing.size, color ?? existing.color,
      req.params.id, req.user.tenant_id
    );

    const product = db.prepare('SELECT * FROM products WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    res.json(product);
  } catch (err) {
    console.error('Update product error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/products/:id (soft delete)
router.delete('/:id', auth, (req, res) => {
  try {
    const existing = db.prepare('SELECT id FROM products WHERE id = ? AND tenant_id = ?').get(req.params.id, req.user.tenant_id);
    if (!existing) {
      return res.status(404).json({ error: 'Product not found' });
    }
    db.prepare('UPDATE products SET is_active = 0 WHERE id = ? AND tenant_id = ?').run(req.params.id, req.user.tenant_id);
    res.json({ message: 'Product deleted successfully' });
  } catch (err) {
    console.error('Delete product error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
