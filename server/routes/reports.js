const express = require('express');
const router = express.Router();
const db = require('../db');
const { auth } = require('../middleware/auth');

// GET /api/reports/dashboard
router.get('/dashboard', auth, (req, res) => {
  try {
    const tenantId = req.user.tenant_id;
    const today = new Date().toISOString().split('T')[0];

    const todaySales = db.prepare(`
      SELECT COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total
      FROM sales WHERE date(created_at) = ? AND tenant_id = ?
    `).get(today, tenantId);

    const totalProducts = db.prepare('SELECT COUNT(*) as count FROM products WHERE is_active = 1 AND tenant_id = ?').get(tenantId).count;

    const lowStockCount = db.prepare(`
      SELECT COUNT(*) as count FROM products WHERE is_active = 1 AND stock_quantity <= low_stock_threshold AND tenant_id = ?
    `).get(tenantId).count;

    const totalCustomers = db.prepare('SELECT COUNT(*) as count FROM customers WHERE tenant_id = ?').get(tenantId).count;

    // Revenue trends - last 30 days
    const revenueTrends = db.prepare(`
      SELECT date(created_at) as date, COALESCE(SUM(total_amount), 0) as revenue, COUNT(*) as sales_count
      FROM sales
      WHERE date(created_at) >= date('now', '-29 days') AND tenant_id = ?
      GROUP BY date(created_at)
      ORDER BY date ASC
    `).all(tenantId);

    // This month totals
    const monthSales = db.prepare(`
      SELECT COALESCE(SUM(total_amount), 0) as total, COALESCE(SUM(paid_amount), 0) as collected, COALESCE(SUM(due_amount), 0) as due
      FROM sales
      WHERE strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now') AND tenant_id = ?
    `).get(tenantId);

    // Legacy expenses table totals
    const monthExpensesLegacy = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) as total
      FROM expenses
      WHERE strftime('%Y-%m', date) = strftime('%Y-%m', 'now') AND tenant_id = ?
    `).get(tenantId).total;

    // Transactions (new) - this month
    const monthIncome = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) as total FROM transactions
      WHERE type = 'income' AND strftime('%Y-%m', date) = strftime('%Y-%m', 'now') AND tenant_id = ?
    `).get(tenantId).total;

    const monthExpensesTxn = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) as total FROM transactions
      WHERE type = 'expense' AND strftime('%Y-%m', date) = strftime('%Y-%m', 'now') AND tenant_id = ?
    `).get(tenantId).total;

    const totalMonthExpenses = monthExpensesLegacy + monthExpensesTxn;

    // Purchase totals this month
    const monthPurchases = db.prepare(`
      SELECT COALESCE(SUM(total_amount), 0) as total
      FROM purchases
      WHERE strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now') AND tenant_id = ?
    `).get(tenantId).total;

    // Cost of goods sold (this month)
    const monthCOGS = db.prepare(`
      SELECT COALESCE(SUM(si.quantity * p.cost_price), 0) as total
      FROM sale_items si
      JOIN sales s ON si.sale_id = s.id AND s.tenant_id = ?
      LEFT JOIN products p ON si.product_id = p.id AND p.tenant_id = ?
      WHERE strftime('%Y-%m', s.created_at) = strftime('%Y-%m', 'now') AND si.tenant_id = ?
    `).get(tenantId, tenantId, tenantId).total;

    const monthGrossProfit = monthSales.total - monthCOGS;
    const monthNetProfit = monthGrossProfit - totalMonthExpenses + monthIncome;

    const totalDue = db.prepare('SELECT COALESCE(SUM(total_due), 0) as total FROM customers WHERE tenant_id = ?').get(tenantId).total;

    // Total stock value
    const stockValue = db.prepare(`
      SELECT COALESCE(SUM(stock_quantity * cost_price), 0) as total
      FROM products WHERE is_active = 1 AND tenant_id = ?
    `).get(tenantId).total;

    res.json({
      today_sales: todaySales,
      total_products: totalProducts,
      low_stock: lowStockCount,
      low_stock_count: lowStockCount,
      total_customers: totalCustomers,
      revenue_trends: revenueTrends,
      month_sales: monthSales,
      month_expenses: totalMonthExpenses,
      month_income: monthIncome,
      month_purchases: monthPurchases,
      month_cogs: monthCOGS,
      month_gross_profit: monthGrossProfit,
      month_net_profit: monthNetProfit,
      total_customer_due: totalDue,
      stock_value: stockValue
    });
  } catch (err) {
    console.error('Dashboard error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/reports/sales
router.get('/sales', auth, (req, res) => {
  try {
    const tenantId = req.user.tenant_id;
    const { start_date, end_date, group_by = 'day' } = req.query;

    let dateFormat = '%Y-%m-%d';
    if (group_by === 'month') dateFormat = '%Y-%m';

    let where = ['tenant_id = ?'];
    let params = [tenantId];
    if (start_date) { where.push('date(created_at) >= ?'); params.push(start_date); }
    if (end_date) { where.push('date(created_at) <= ?'); params.push(end_date); }
    const whereClause = 'WHERE ' + where.join(' AND ');

    const report = db.prepare(`
      SELECT
        strftime('${dateFormat}', created_at) as period,
        COUNT(*) as total_sales,
        COALESCE(SUM(total_amount), 0) as total_revenue,
        COALESCE(SUM(paid_amount), 0) as total_collected,
        COALESCE(SUM(due_amount), 0) as total_due,
        COALESCE(SUM(discount_amount), 0) as total_discount,
        COALESCE(SUM(vat_amount), 0) as total_vat
      FROM sales
      ${whereClause}
      GROUP BY period
      ORDER BY period DESC
    `).all(...params);

    const totals = db.prepare(`
      SELECT
        COUNT(*) as total_sales,
        COALESCE(SUM(total_amount), 0) as total_revenue,
        COALESCE(SUM(paid_amount), 0) as total_collected,
        COALESCE(SUM(due_amount), 0) as total_due
      FROM sales
      ${whereClause}
    `).get(...params);

    res.json({ data: report, totals });
  } catch (err) {
    console.error('Sales report error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/reports/products
router.get('/products', auth, (req, res) => {
  try {
    const tenantId = req.user.tenant_id;
    const { start_date, end_date, limit = 20 } = req.query;

    let where = ['s.tenant_id = ?'];
    let params = [tenantId];
    if (start_date) { where.push('date(s.created_at) >= ?'); params.push(start_date); }
    if (end_date) { where.push('date(s.created_at) <= ?'); params.push(end_date); }
    const whereClause = 'WHERE ' + where.join(' AND ');

    // Top selling products
    const topSelling = db.prepare(`
      SELECT si.product_id, si.product_name,
        SUM(si.quantity) as total_quantity,
        SUM(si.total) as total_revenue
      FROM sale_items si
      JOIN sales s ON si.sale_id = s.id AND s.tenant_id = ?
      ${whereClause}
      GROUP BY si.product_id
      ORDER BY total_quantity DESC
      LIMIT ?
    `).all(tenantId, ...params, parseInt(limit));

    // Dead stock - products with no sales in last 30 days
    const deadStock = db.prepare(`
      SELECT p.id, p.name, p.sku, p.stock_quantity, p.selling_price
      FROM products p
      WHERE p.is_active = 1 AND p.stock_quantity > 0 AND p.tenant_id = ?
        AND p.id NOT IN (
          SELECT DISTINCT si.product_id FROM sale_items si
          JOIN sales s ON si.sale_id = s.id AND s.tenant_id = ?
          WHERE date(s.created_at) >= date('now', '-30 days')
          AND si.product_id IS NOT NULL
        )
      ORDER BY p.stock_quantity DESC
    `).all(tenantId, tenantId);

    res.json({ top_selling: topSelling, dead_stock: deadStock });
  } catch (err) {
    console.error('Products report error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/reports/profit-loss
router.get('/profit-loss', auth, (req, res) => {
  try {
    const tenantId = req.user.tenant_id;
    const { start_date, end_date } = req.query;

    let salesWhere = ['s.tenant_id = ?'];
    let expenseWhere = ['tenant_id = ?'];
    let salesParams = [tenantId];
    let expenseParams = [tenantId];

    if (start_date) {
      salesWhere.push('date(s.created_at) >= ?'); salesParams.push(start_date);
      expenseWhere.push('date >= ?'); expenseParams.push(start_date);
    }
    if (end_date) {
      salesWhere.push('date(s.created_at) <= ?'); salesParams.push(end_date);
      expenseWhere.push('date <= ?'); expenseParams.push(end_date);
    }

    const salesWhereClause = 'WHERE ' + salesWhere.join(' AND ');
    const expenseWhereClause = 'WHERE ' + expenseWhere.join(' AND ');

    // Total revenue
    const revenue = db.prepare(`
      SELECT COALESCE(SUM(total_amount), 0) as total FROM sales s ${salesWhereClause}
    `).get(...salesParams).total;

    // Cost of goods sold
    const cogs = db.prepare(`
      SELECT COALESCE(SUM(si.quantity * p.cost_price), 0) as total
      FROM sale_items si
      JOIN sales s ON si.sale_id = s.id AND s.tenant_id = ?
      LEFT JOIN products p ON si.product_id = p.id AND p.tenant_id = ?
      ${salesWhereClause}
    `).get(tenantId, tenantId, ...salesParams).total;

    // Total expenses
    const expenses = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) as total FROM expenses ${expenseWhereClause}
    `).get(...expenseParams).total;

    const grossProfit = revenue - cogs;
    const netProfit = grossProfit - expenses;

    res.json({
      revenue,
      cost_of_goods_sold: cogs,
      gross_profit: grossProfit,
      expenses,
      net_profit: netProfit,
      profit_margin: revenue > 0 ? ((netProfit / revenue) * 100).toFixed(2) : 0
    });
  } catch (err) {
    console.error('Profit loss error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/reports/expenses
router.get('/expenses', auth, (req, res) => {
  try {
    const tenantId = req.user.tenant_id;
    const { start_date, end_date } = req.query;
    let where = ['tenant_id = ?'];
    let params = [tenantId];

    if (start_date) { where.push('date >= ?'); params.push(start_date); }
    if (end_date) { where.push('date <= ?'); params.push(end_date); }
    const whereClause = 'WHERE ' + where.join(' AND ');

    // Combined: expenses table + transactions (type='expense')
    const byCategory = db.prepare(`
      SELECT category, SUM(count) as count, COALESCE(SUM(total), 0) as total FROM (
        SELECT category, COUNT(*) as count, COALESCE(SUM(amount), 0) as total
        FROM expenses ${whereClause}
        GROUP BY category
        UNION ALL
        SELECT category, COUNT(*) as count, COALESCE(SUM(amount), 0) as total
        FROM transactions ${whereClause} AND type = 'expense'
        GROUP BY category
      )
      GROUP BY category
      ORDER BY total DESC
    `).all(...params, ...params);

    const total1 = db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM expenses ${whereClause}`).get(...params).total;
    const total2 = db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM transactions ${whereClause} AND type = 'expense'`).get(...params).total;

    res.json({ data: byCategory, by_category: byCategory, total: total1 + total2 });
  } catch (err) {
    console.error('Expense report error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
