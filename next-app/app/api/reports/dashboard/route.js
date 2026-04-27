export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAuth } from '@/lib/auth';
import { Sale, Product, Customer, Expense, Transaction, Purchase } from '@/models';

export async function GET(req) {
  await connectDB();
  const a = requireAuth(req); if (a.error) return a.error;

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayEnd = new Date(todayStart.getTime() + 86400000);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const thirtyDaysAgo = new Date(todayStart.getTime() - 29 * 86400000);
  const monthStartStr = monthStart.toISOString().split('T')[0];
  const monthEndStr = new Date(monthEnd.getTime() - 86400000).toISOString().split('T')[0];

  const [
    todaySalesAgg, totalProducts, lowStockCount, totalCustomers,
    revenueTrendsRaw, monthSalesAgg, monthExpensesLegacyAgg,
    monthIncomeAgg, monthExpensesTxnAgg, monthPurchasesAgg, monthCogsAgg,
    totalDueAgg, stockValueAgg,
  ] = await Promise.all([
    Sale.aggregate([
      { $match: { tenant_id: a.tenantId, created_at: { $gte: todayStart, $lt: todayEnd } } },
      { $group: { _id: null, count: { $sum: 1 }, total: { $sum: '$total_amount' } } },
    ]),
    Product.countDocuments({ tenant_id: a.tenantId, is_active: true }),
    Product.countDocuments({ tenant_id: a.tenantId, is_active: true, $expr: { $lte: ['$stock_quantity', '$low_stock_threshold'] } }),
    Customer.countDocuments({ tenant_id: a.tenantId }),
    Sale.aggregate([
      { $match: { tenant_id: a.tenantId, created_at: { $gte: thirtyDaysAgo } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$created_at' } }, revenue: { $sum: '$total_amount' }, sales_count: { $sum: 1 } } },
      { $project: { _id: 0, date: '$_id', revenue: 1, sales_count: 1 } },
      { $sort: { date: 1 } },
    ]),
    Sale.aggregate([
      { $match: { tenant_id: a.tenantId, created_at: { $gte: monthStart, $lt: monthEnd } } },
      { $group: { _id: null, total: { $sum: '$total_amount' }, collected: { $sum: '$paid_amount' }, due: { $sum: '$due_amount' } } },
    ]),
    Expense.aggregate([
      { $match: { tenant_id: a.tenantId, date: { $gte: monthStartStr, $lte: monthEndStr } } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
    Transaction.aggregate([
      { $match: { tenant_id: a.tenantId, type: 'income', date: { $gte: monthStartStr, $lte: monthEndStr } } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
    Transaction.aggregate([
      { $match: { tenant_id: a.tenantId, type: 'expense', date: { $gte: monthStartStr, $lte: monthEndStr } } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
    Purchase.aggregate([
      { $match: { tenant_id: a.tenantId, created_at: { $gte: monthStart, $lt: monthEnd } } },
      { $group: { _id: null, total: { $sum: '$total_amount' } } },
    ]),
    Sale.aggregate([
      { $match: { tenant_id: a.tenantId, created_at: { $gte: monthStart, $lt: monthEnd } } },
      { $unwind: '$items' },
      { $lookup: { from: 'products', localField: 'items.product_id', foreignField: '_id', as: 'product' } },
      { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
      { $group: { _id: null, total: { $sum: { $multiply: ['$items.quantity', { $ifNull: ['$product.cost_price', 0] }] } } } },
    ]),
    Customer.aggregate([{ $match: { tenant_id: a.tenantId } }, { $group: { _id: null, total: { $sum: '$total_due' } } }]),
    Product.aggregate([
      { $match: { tenant_id: a.tenantId, is_active: true } },
      { $group: { _id: null, total: { $sum: { $multiply: ['$stock_quantity', '$cost_price'] } } } },
    ]),
  ]);

  const month_sales_total = monthSalesAgg[0]?.total || 0;
  const month_cogs = monthCogsAgg[0]?.total || 0;
  const month_expenses = (monthExpensesLegacyAgg[0]?.total || 0) + (monthExpensesTxnAgg[0]?.total || 0);
  const month_income = monthIncomeAgg[0]?.total || 0;
  const gross = month_sales_total - month_cogs;
  const net = gross - month_expenses + month_income;

  return NextResponse.json({
    today_sales: { count: todaySalesAgg[0]?.count || 0, total: todaySalesAgg[0]?.total || 0 },
    total_products: totalProducts,
    low_stock: lowStockCount,
    low_stock_count: lowStockCount,
    total_customers: totalCustomers,
    revenue_trends: revenueTrendsRaw,
    month_sales: { total: month_sales_total, collected: monthSalesAgg[0]?.collected || 0, due: monthSalesAgg[0]?.due || 0 },
    month_expenses, month_income,
    month_purchases: monthPurchasesAgg[0]?.total || 0,
    month_cogs, month_gross_profit: gross, month_net_profit: net,
    total_customer_due: totalDueAgg[0]?.total || 0,
    stock_value: stockValueAgg[0]?.total || 0,
  });
}
