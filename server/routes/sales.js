const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { auth } = require('../middleware/auth');

function generateInvoiceNumber(tenantId) {
  const now = new Date();
  const dateStr = now.getFullYear().toString() +
    (now.getMonth() + 1).toString().padStart(2, '0') +
    now.getDate().toString().padStart(2, '0');

  const lastInvoice = db.prepare(`
    SELECT invoice_number FROM sales
    WHERE tenant_id = ? AND invoice_number LIKE ?
    ORDER BY invoice_number DESC LIMIT 1
  `).get(tenantId, `INV-${dateStr}-%`);

  let seq = 1;
  if (lastInvoice) {
    const parts = lastInvoice.invoice_number.split('-');
    seq = parseInt(parts[2]) + 1;
  }
  return `INV-${dateStr}-${seq.toString().padStart(4, '0')}`;
}

// GET /api/sales/today/summary
router.get('/today/summary', auth, (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const summary = db.prepare(`
      SELECT
        COUNT(*) as total_sales,
        COALESCE(SUM(total_amount), 0) as total_revenue,
        COALESCE(SUM(paid_amount), 0) as total_collected,
        COALESCE(SUM(due_amount), 0) as total_due,
        COALESCE(SUM(discount_amount), 0) as total_discount,
        COALESCE(SUM(vat_amount), 0) as total_vat
      FROM sales
      WHERE tenant_id = ? AND date(created_at) = ?
    `).get(req.user.tenant_id, today);

    const byPaymentMethod = db.prepare(`
      SELECT payment_method, COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total
      FROM sales
      WHERE tenant_id = ? AND date(created_at) = ?
      GROUP BY payment_method
    `).all(req.user.tenant_id, today);

    res.json({ ...summary, by_payment_method: byPaymentMethod });
  } catch (err) {
    console.error('Today summary error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/sales
router.post('/', auth, (req, res) => {
  try {
    const { customer_id, items, discount_amount = 0, discount_type = 'fixed', vat_percentage = 0, paid_amount = 0, payment_method = 'cash', notes } = req.body;

    if (!items || !items.length) {
      return res.status(400).json({ error: 'At least one item is required' });
    }

    const saleId = uuidv4();
    const invoiceNumber = generateInvoiceNumber(req.user.tenant_id);

    // Calculate subtotal from items
    let subtotal = 0;
    const itemsToInsert = [];

    for (const item of items) {
      const product = db.prepare('SELECT * FROM products WHERE id = ? AND tenant_id = ? AND is_active = 1').get(item.product_id, req.user.tenant_id);
      if (!product) {
        return res.status(400).json({ error: `Product not found: ${item.product_id}` });
      }
      if (product.stock_quantity < item.quantity) {
        return res.status(400).json({ error: `Insufficient stock for ${product.name}. Available: ${product.stock_quantity}` });
      }

      const itemDiscount = item.discount || 0;
      const itemTotal = (item.quantity * (item.unit_price || product.selling_price)) - itemDiscount;
      subtotal += itemTotal;

      itemsToInsert.push({
        id: uuidv4(),
        sale_id: saleId,
        product_id: item.product_id,
        product_name: product.name,
        quantity: item.quantity,
        unit_price: item.unit_price || product.selling_price,
        discount: itemDiscount,
        total: itemTotal,
        size: product.size || null,
        color: product.color || null
      });
    }

    // Calculate totals
    let discountValue = discount_amount;
    if (discount_type === 'percentage') {
      discountValue = (subtotal * discount_amount) / 100;
    }
    const afterDiscount = subtotal - discountValue;
    const vatAmount = (afterDiscount * vat_percentage) / 100;
    const totalAmount = afterDiscount + vatAmount;
    const dueAmount = totalAmount - paid_amount;

    let paymentStatus = 'paid';
    if (paid_amount <= 0) paymentStatus = 'due';
    else if (dueAmount > 0.01) paymentStatus = 'partial';

    const tenantId = req.user.tenant_id;

    // Use transaction for atomicity
    const insertSale = db.transaction(() => {
      db.prepare(`
        INSERT INTO sales (id, tenant_id, invoice_number, customer_id, user_id, subtotal, discount_amount, discount_type, vat_amount, vat_percentage, total_amount, paid_amount, due_amount, payment_method, payment_status, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(saleId, tenantId, invoiceNumber, customer_id || null, req.user.id, subtotal, discountValue, discount_type, vatAmount, vat_percentage, totalAmount, paid_amount, dueAmount > 0 ? dueAmount : 0, payment_method, paymentStatus, notes || null);

      const insertItem = db.prepare(`
        INSERT INTO sale_items (id, tenant_id, sale_id, product_id, product_name, quantity, unit_price, discount, total, size, color)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const updateStock = db.prepare('UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ? AND tenant_id = ?');

      for (const item of itemsToInsert) {
        insertItem.run(item.id, tenantId, item.sale_id, item.product_id, item.product_name, item.quantity, item.unit_price, item.discount, item.total, item.size, item.color);
        updateStock.run(item.quantity, item.product_id, tenantId);
      }

      // Update customer due if customer exists
      if (customer_id && dueAmount > 0) {
        db.prepare('UPDATE customers SET total_due = total_due + ? WHERE id = ? AND tenant_id = ?').run(dueAmount, customer_id, tenantId);
      }
    });

    insertSale();

    const sale = db.prepare('SELECT * FROM sales WHERE id = ? AND tenant_id = ?').get(saleId, tenantId);
    const saleItems = db.prepare('SELECT * FROM sale_items WHERE sale_id = ? AND tenant_id = ?').all(saleId, tenantId);

    res.status(201).json({ ...sale, items: saleItems });
  } catch (err) {
    console.error('Create sale error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/sales
router.get('/', auth, (req, res) => {
  try {
    const { start_date, end_date, customer_id, payment_status, page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    let where = ['s.tenant_id = ?'];
    let params = [req.user.tenant_id];

    if (start_date) {
      where.push('date(s.created_at) >= ?');
      params.push(start_date);
    }
    if (end_date) {
      where.push('date(s.created_at) <= ?');
      params.push(end_date);
    }
    if (customer_id) {
      where.push('s.customer_id = ?');
      params.push(customer_id);
    }
    if (payment_status) {
      where.push('s.payment_status = ?');
      params.push(payment_status);
    }

    const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';

    const total = db.prepare(`SELECT COUNT(*) as count FROM sales s ${whereClause}`).get(...params).count;

    const sales = db.prepare(`
      SELECT s.*, c.name as customer_name, u.full_name as user_name
      FROM sales s
      LEFT JOIN customers c ON s.customer_id = c.id AND c.tenant_id = ?
      LEFT JOIN users u ON s.user_id = u.id
      ${whereClause}
      ORDER BY s.created_at DESC
      LIMIT ? OFFSET ?
    `).all(req.user.tenant_id, ...params, parseInt(limit), offset);

    res.json({ data: sales, total, page: parseInt(page), limit: parseInt(limit), totalPages: Math.ceil(total / parseInt(limit)) });
  } catch (err) {
    console.error('List sales error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/sales/:id
router.get('/:id', auth, (req, res) => {
  try {
    const sale = db.prepare(`
      SELECT s.*, c.name as customer_name, u.full_name as user_name
      FROM sales s
      LEFT JOIN customers c ON s.customer_id = c.id AND c.tenant_id = ?
      LEFT JOIN users u ON s.user_id = u.id
      WHERE s.id = ? AND s.tenant_id = ?
    `).get(req.user.tenant_id, req.params.id, req.user.tenant_id);
    if (!sale) return res.status(404).json({ error: 'Sale not found' });

    const items = db.prepare('SELECT * FROM sale_items WHERE sale_id = ? AND tenant_id = ?').all(req.params.id, req.user.tenant_id);
    res.json({ ...sale, items });
  } catch (err) {
    console.error('Get sale error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/sales/:id/return
router.post('/:id/return', auth, (req, res) => {
  try {
    const tenantId = req.user.tenant_id;
    const sale = db.prepare('SELECT * FROM sales WHERE id = ? AND tenant_id = ?').get(req.params.id, tenantId);
    if (!sale) return res.status(404).json({ error: 'Sale not found' });

    const items = db.prepare('SELECT * FROM sale_items WHERE sale_id = ? AND tenant_id = ?').all(req.params.id, tenantId);

    const processReturn = db.transaction(() => {
      // Restock all items
      const updateStock = db.prepare('UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ? AND tenant_id = ?');
      for (const item of items) {
        if (item.product_id) {
          updateStock.run(item.quantity, item.product_id, tenantId);
        }
      }

      // Adjust customer due if applicable
      if (sale.customer_id && sale.due_amount > 0) {
        db.prepare('UPDATE customers SET total_due = total_due - ? WHERE id = ? AND tenant_id = ?').run(sale.due_amount, sale.customer_id, tenantId);
      }

      // Mark sale as returned by updating notes
      db.prepare('UPDATE sales SET notes = ?, payment_status = ? WHERE id = ? AND tenant_id = ?')
        .run(`RETURNED - ${sale.notes || ''}`.trim(), 'paid', req.params.id, tenantId);

      // Log activity
      db.prepare('INSERT INTO activity_logs (id, tenant_id, user_id, action, details) VALUES (?, ?, ?, ?, ?)')
        .run(uuidv4(), tenantId, req.user.id, 'sale_return', `Returned sale ${sale.invoice_number}`);
    });

    processReturn();

    const updatedSale = db.prepare('SELECT * FROM sales WHERE id = ? AND tenant_id = ?').get(req.params.id, tenantId);
    res.json({ message: 'Sale returned successfully', sale: updatedSale });
  } catch (err) {
    console.error('Return sale error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
