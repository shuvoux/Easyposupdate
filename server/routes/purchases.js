const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { auth } = require('../middleware/auth');

function generateReferenceNumber(tenantId) {
  const now = new Date();
  const dateStr = now.getFullYear().toString() +
    (now.getMonth() + 1).toString().padStart(2, '0') +
    now.getDate().toString().padStart(2, '0');

  const last = db.prepare(`
    SELECT reference_number FROM purchases
    WHERE tenant_id = ? AND reference_number LIKE ?
    ORDER BY reference_number DESC LIMIT 1
  `).get(tenantId, `PUR-${dateStr}-%`);

  let seq = 1;
  if (last) {
    const parts = last.reference_number.split('-');
    seq = parseInt(parts[2]) + 1;
  }
  return `PUR-${dateStr}-${seq.toString().padStart(4, '0')}`;
}

// POST /api/purchases
router.post('/', auth, (req, res) => {
  try {
    const { supplier_id, items, paid_amount = 0, status = 'received', notes } = req.body;

    if (!items || !items.length) {
      return res.status(400).json({ error: 'At least one item is required' });
    }

    const tenantId = req.user.tenant_id;
    const purchaseId = uuidv4();
    const referenceNumber = generateReferenceNumber(tenantId);

    let totalAmount = 0;
    const itemsToInsert = [];

    for (const item of items) {
      const product = db.prepare('SELECT * FROM products WHERE id = ? AND tenant_id = ?').get(item.product_id, tenantId);
      if (!product) {
        return res.status(400).json({ error: `Product not found: ${item.product_id}` });
      }
      const itemTotal = item.quantity * item.unit_price;
      totalAmount += itemTotal;

      itemsToInsert.push({
        id: uuidv4(),
        purchase_id: purchaseId,
        product_id: item.product_id,
        quantity: item.quantity,
        unit_price: item.unit_price,
        total: itemTotal,
        size: product.size || null,
        color: product.color || null
      });
    }

    const dueAmount = totalAmount - paid_amount;

    const insertPurchase = db.transaction(() => {
      db.prepare(`
        INSERT INTO purchases (id, tenant_id, reference_number, supplier_id, user_id, total_amount, paid_amount, due_amount, status, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(purchaseId, tenantId, referenceNumber, supplier_id || null, req.user.id, totalAmount, paid_amount, dueAmount > 0 ? dueAmount : 0, status, notes || null);

      const insertItem = db.prepare('INSERT INTO purchase_items (id, tenant_id, purchase_id, product_id, quantity, unit_price, total, size, color) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
      const updateStock = db.prepare('UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ? AND tenant_id = ?');

      for (const item of itemsToInsert) {
        insertItem.run(item.id, tenantId, item.purchase_id, item.product_id, item.quantity, item.unit_price, item.total, item.size, item.color);
        if (status === 'received') {
          updateStock.run(item.quantity, item.product_id, tenantId);
        }
      }
    });

    insertPurchase();

    const purchase = db.prepare('SELECT * FROM purchases WHERE id = ? AND tenant_id = ?').get(purchaseId, tenantId);
    const purchaseItems = db.prepare('SELECT * FROM purchase_items WHERE purchase_id = ? AND tenant_id = ?').all(purchaseId, tenantId);

    res.status(201).json({ ...purchase, items: purchaseItems });
  } catch (err) {
    console.error('Create purchase error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/purchases
router.get('/', auth, (req, res) => {
  try {
    const { supplier_id, status, page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    let where = ['p.tenant_id = ?'];
    let params = [req.user.tenant_id];

    if (supplier_id) { where.push('p.supplier_id = ?'); params.push(supplier_id); }
    if (status) { where.push('p.status = ?'); params.push(status); }

    const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';

    const total = db.prepare(`SELECT COUNT(*) as count FROM purchases p ${whereClause}`).get(...params).count;

    const purchases = db.prepare(`
      SELECT p.*, s.name as supplier_name, u.full_name as user_name
      FROM purchases p
      LEFT JOIN suppliers s ON p.supplier_id = s.id AND s.tenant_id = ?
      LEFT JOIN users u ON p.user_id = u.id
      ${whereClause}
      ORDER BY p.created_at DESC
      LIMIT ? OFFSET ?
    `).all(req.user.tenant_id, ...params, parseInt(limit), offset);

    res.json({ data: purchases, total, page: parseInt(page), limit: parseInt(limit), totalPages: Math.ceil(total / parseInt(limit)) });
  } catch (err) {
    console.error('List purchases error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/purchases/:id
router.get('/:id', auth, (req, res) => {
  try {
    const tenantId = req.user.tenant_id;
    const purchase = db.prepare(`
      SELECT p.*, s.name as supplier_name, u.full_name as user_name
      FROM purchases p
      LEFT JOIN suppliers s ON p.supplier_id = s.id AND s.tenant_id = ?
      LEFT JOIN users u ON p.user_id = u.id
      WHERE p.id = ? AND p.tenant_id = ?
    `).get(tenantId, req.params.id, tenantId);
    if (!purchase) return res.status(404).json({ error: 'Purchase not found' });

    const items = db.prepare(`
      SELECT pi.*, pr.name as product_name, pr.size as product_size, pr.color as product_color
      FROM purchase_items pi
      LEFT JOIN products pr ON pi.product_id = pr.id AND pr.tenant_id = ?
      WHERE pi.purchase_id = ? AND pi.tenant_id = ?
    `).all(tenantId, req.params.id, tenantId);

    res.json({ ...purchase, items });
  } catch (err) {
    console.error('Get purchase error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/purchases/:id/status
router.put('/:id/status', auth, (req, res) => {
  try {
    const tenantId = req.user.tenant_id;
    const purchase = db.prepare('SELECT * FROM purchases WHERE id = ? AND tenant_id = ?').get(req.params.id, tenantId);
    if (!purchase) return res.status(404).json({ error: 'Purchase not found' });

    const { status } = req.body;
    if (!['pending', 'received', 'partial'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const updateStatus = db.transaction(() => {
      // If changing to received and was not received before, update stock
      if (status === 'received' && purchase.status !== 'received') {
        const items = db.prepare('SELECT * FROM purchase_items WHERE purchase_id = ? AND tenant_id = ?').all(req.params.id, tenantId);
        const updateStock = db.prepare('UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ? AND tenant_id = ?');
        for (const item of items) {
          updateStock.run(item.quantity, item.product_id, tenantId);
        }
      }
      db.prepare('UPDATE purchases SET status = ? WHERE id = ? AND tenant_id = ?').run(status, req.params.id, tenantId);
    });

    updateStatus();

    const updated = db.prepare('SELECT * FROM purchases WHERE id = ? AND tenant_id = ?').get(req.params.id, tenantId);
    res.json(updated);
  } catch (err) {
    console.error('Update purchase status error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
