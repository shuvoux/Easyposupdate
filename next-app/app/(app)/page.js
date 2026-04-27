'use client';
import { useState, useEffect } from 'react';
import api from '@/lib/api';
import {
  DollarSign,
  Package,
  AlertTriangle,
  Users,
  TrendingUp,
  ShoppingCart,
  Loader2,
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  ShoppingBag,
  Receipt,
  Banknote,
  BarChart3,
} from 'lucide-react';
import {
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';

const PIE_COLORS = ['#6366f1', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'];

const formatCurrency = (value) => `৳${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

function StatCard({ title, value, icon: Icon, color, subtitle, trend }) {
  const colorMap = {
    green: 'bg-emerald-50 border-emerald-200',
    blue: 'bg-blue-50 border-blue-200',
    amber: 'bg-amber-50 border-amber-200',
    purple: 'bg-purple-50 border-purple-200',
    red: 'bg-red-50 border-red-200',
    indigo: 'bg-indigo-50 border-indigo-200',
    teal: 'bg-teal-50 border-teal-200',
    rose: 'bg-rose-50 border-rose-200',
  };
  const iconBgMap = {
    green: 'bg-emerald-100 text-emerald-600',
    blue: 'bg-blue-100 text-blue-600',
    amber: 'bg-amber-100 text-amber-600',
    purple: 'bg-purple-100 text-purple-600',
    red: 'bg-red-100 text-red-600',
    indigo: 'bg-indigo-100 text-indigo-600',
    teal: 'bg-teal-100 text-teal-600',
    rose: 'bg-rose-100 text-rose-600',
  };
  const textMap = {
    green: 'text-emerald-700',
    blue: 'text-blue-700',
    amber: 'text-amber-700',
    purple: 'text-purple-700',
    red: 'text-red-700',
    indigo: 'text-indigo-700',
    teal: 'text-teal-700',
    rose: 'text-rose-700',
  };

  return (
    <div className={`rounded-xl border p-5 shadow-sm ${colorMap[color]}`}>
      <div className="flex items-center justify-between">
        <div className="flex-1 min-w-0">
          <p className={`text-xs font-medium uppercase tracking-wider ${textMap[color]} opacity-80`}>{title}</p>
          <p className={`mt-1.5 text-2xl font-bold ${textMap[color]}`}>{value}</p>
          {subtitle && <p className={`mt-1 text-xs ${textMap[color]} opacity-70`}>{subtitle}</p>}
        </div>
        <div className={`rounded-lg p-3 flex-shrink-0 ${iconBgMap[color]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

function EmptyState({ message }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-gray-400">
      <Package className="mb-2 h-10 w-10" />
      <p className="text-sm">{message}</p>
    </div>
  );
}

export default function Dashboard() {
  const [dashboardData, setDashboardData] = useState(null);
  const [revenueTrend, setRevenueTrend] = useState([]);
  const [topProducts, setTopProducts] = useState([]);
  const [recentSales, setRecentSales] = useState([]);
  const [expenseBreakdown, setExpenseBreakdown] = useState([]);
  const [transactionSummary, setTransactionSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAll = async () => {
      setLoading(true);
      try {
        const [dashRes, topRes, salesRes, expenseRes, txnRes] = await Promise.allSettled([
          api.get('/reports/dashboard'),
          api.get('/reports/products'),
          api.get('/sales?limit=5'),
          api.get('/reports/expenses'),
          api.get('/transactions/summary'),
        ]);

        if (dashRes.status === 'fulfilled') {
          setDashboardData(dashRes.value.data);
          // Use the revenue_trends from dashboard
          const trends = dashRes.value.data?.revenue_trends || [];
          setRevenueTrend(
            trends.map((item) => ({
              date: item.date,
              revenue: Number(item.revenue || 0),
            }))
          );
        }
        if (topRes.status === 'fulfilled') {
          const data = topRes.value.data?.top_selling || topRes.value.data?.data || [];
          setTopProducts(Array.isArray(data) ? data.slice(0, 5) : []);
        }
        if (salesRes.status === 'fulfilled') {
          const data = salesRes.value.data?.data || salesRes.value.data?.sales || salesRes.value.data || [];
          setRecentSales(Array.isArray(data) ? data.slice(0, 5) : []);
        }
        if (expenseRes.status === 'fulfilled') {
          const data = expenseRes.value.data?.by_category || expenseRes.value.data?.data || [];
          setExpenseBreakdown(
            Array.isArray(data)
              ? data
                  .filter((item) => Number(item.total || 0) > 0)
                  .map((item) => ({
                    name: item.category || item.name || 'Other',
                    value: Number(item.total || item.amount || 0),
                  }))
              : []
          );
        }
        if (txnRes.status === 'fulfilled') {
          setTransactionSummary(txnRes.value.data);
        }
      } catch (err) {
        console.error('Dashboard fetch error:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchAll();
  }, []);

  if (loading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 className="h-12 w-12 animate-spin text-indigo-500" />
      </div>
    );
  }

  const stats = dashboardData || {};
  const todaySalesTotal = typeof stats.today_sales === 'object' ? stats.today_sales?.total : stats.today_sales || 0;
  const todaySalesCount = typeof stats.today_sales === 'object' ? stats.today_sales?.count : 0;
  const monthSalesTotal = stats.month_sales?.total || 0;
  const monthSalesCollected = stats.month_sales?.collected || 0;
  const monthSalesDue = stats.month_sales?.due || 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Dashboard</h1>
        <p className="text-sm text-gray-500">Welcome back! Here's your business overview.</p>
      </div>

      {/* Primary Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Today's Sales"
          value={formatCurrency(todaySalesTotal)}
          icon={DollarSign}
          color="green"
          subtitle={`${todaySalesCount} order${todaySalesCount !== 1 ? 's' : ''} today`}
        />
        <StatCard
          title="Month Sales"
          value={formatCurrency(monthSalesTotal)}
          icon={Receipt}
          color="blue"
          subtitle={`Collected: ${formatCurrency(monthSalesCollected)}`}
        />
        <StatCard
          title="Net Profit (Month)"
          value={formatCurrency(stats.month_net_profit || 0)}
          icon={TrendingUp}
          color={Number(stats.month_net_profit || 0) >= 0 ? 'teal' : 'red'}
          subtitle={`Gross: ${formatCurrency(stats.month_gross_profit || 0)}`}
        />
        <StatCard
          title="Outstanding Due"
          value={formatCurrency(stats.total_customer_due || 0)}
          icon={AlertTriangle}
          color="rose"
          subtitle="From customers"
        />
      </div>

      {/* Secondary Stat Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard
          title="Income"
          value={formatCurrency(stats.month_income || 0)}
          icon={ArrowUpRight}
          color="green"
          subtitle="This month"
        />
        <StatCard
          title="Expenses"
          value={formatCurrency(stats.month_expenses || 0)}
          icon={ArrowDownRight}
          color="red"
          subtitle="This month"
        />
        <StatCard
          title="Purchases"
          value={formatCurrency(stats.month_purchases || 0)}
          icon={ShoppingBag}
          color="purple"
          subtitle="This month"
        />
        <StatCard
          title="Products"
          value={Number(stats.total_products || 0).toLocaleString()}
          icon={Package}
          color="indigo"
          subtitle="Active items"
        />
        <StatCard
          title="Low Stock"
          value={Number(stats.low_stock || 0).toLocaleString()}
          icon={AlertTriangle}
          color="amber"
          subtitle="Below threshold"
        />
        <StatCard
          title="Customers"
          value={Number(stats.total_customers || 0).toLocaleString()}
          icon={Users}
          color="blue"
          subtitle={`Stock value: ${formatCurrency(stats.stock_value || 0)}`}
        />
      </div>

      {/* Revenue Trend + Top Products */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-indigo-500" />
            <h2 className="text-lg font-semibold text-gray-800">Revenue Trend (Last 30 Days)</h2>
          </div>
          {revenueTrend.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={revenueTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 12 }}
                  tickFormatter={(val) => {
                    const d = new Date(val);
                    return `${d.getDate()}/${d.getMonth() + 1}`;
                  }}
                />
                <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `৳${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(value) => [formatCurrency(value), 'Revenue']} />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  stroke="#6366f1"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState message="No revenue data available" />
          )}
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <ShoppingCart className="h-5 w-5 text-indigo-500" />
            <h2 className="text-lg font-semibold text-gray-800">Top Selling Products</h2>
          </div>
          {topProducts.length > 0 ? (
            <ul className="space-y-3">
              {topProducts.map((product, index) => (
                <li
                  key={product.product_id || index}
                  className="flex items-center justify-between rounded-lg border border-gray-100 p-3 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-600 flex-shrink-0">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-800 truncate">
                        {product.product_name || product.name}
                      </p>
                      <p className="text-xs text-gray-400">
                        {product.total_quantity || product.quantity_sold || 0} sold
                      </p>
                    </div>
                  </div>
                  <span className="text-sm font-semibold text-emerald-600 flex-shrink-0">
                    {formatCurrency(product.total_revenue || product.revenue || 0)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState message="No product data available" />
          )}
        </div>
      </div>

      {/* Recent Sales + Expense Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Receipt className="h-5 w-5 text-indigo-500" />
            <h2 className="text-lg font-semibold text-gray-800">Recent Sales</h2>
          </div>
          {recentSales.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-left text-gray-500">
                    <th className="pb-3 font-medium">Invoice</th>
                    <th className="pb-3 font-medium">Customer</th>
                    <th className="pb-3 font-medium text-right">Amount</th>
                    <th className="pb-3 font-medium text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {recentSales.map((sale, i) => (
                    <tr key={sale.id || i} className="hover:bg-gray-50 transition-colors">
                      <td className="py-3 font-medium text-indigo-600">
                        #{sale.invoice_number || `INV-${i + 1}`}
                      </td>
                      <td className="py-3 text-gray-700 truncate max-w-[150px]">
                        {sale.customer_name || 'Walk-in'}
                      </td>
                      <td className="py-3 text-right font-semibold text-gray-800">
                        {formatCurrency(sale.total_amount || 0)}
                      </td>
                      <td className="py-3 text-right text-gray-500 text-xs">
                        {sale.created_at
                          ? new Date(sale.created_at).toLocaleDateString()
                          : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState message="No recent sales" />
          )}
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-indigo-500" />
            <h2 className="text-lg font-semibold text-gray-800">Expense Breakdown</h2>
          </div>
          {expenseBreakdown.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={expenseBreakdown}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={90}
                  paddingAngle={4}
                  dataKey="value"
                  label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                >
                  {expenseBreakdown.map((_, index) => (
                    <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState message="No expense data available" />
          )}
        </div>
      </div>

      {/* Income vs Expenses summary (from transactions) */}
      {transactionSummary && (
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Banknote className="h-5 w-5 text-indigo-500" />
            <h2 className="text-lg font-semibold text-gray-800">Transactions Summary (All Time)</h2>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-center gap-2 text-emerald-700">
                <ArrowUpRight className="h-4 w-4" />
                <span className="text-xs font-medium uppercase tracking-wider">Total Income</span>
              </div>
              <p className="mt-2 text-2xl font-bold text-emerald-700">{formatCurrency(transactionSummary.income)}</p>
            </div>
            <div className="rounded-lg border border-red-200 bg-red-50 p-4">
              <div className="flex items-center gap-2 text-red-700">
                <ArrowDownRight className="h-4 w-4" />
                <span className="text-xs font-medium uppercase tracking-wider">Total Expenses</span>
              </div>
              <p className="mt-2 text-2xl font-bold text-red-700">{formatCurrency(transactionSummary.expense)}</p>
            </div>
            <div className={`rounded-lg border p-4 ${transactionSummary.net >= 0 ? 'border-teal-200 bg-teal-50' : 'border-rose-200 bg-rose-50'}`}>
              <div className={`flex items-center gap-2 ${transactionSummary.net >= 0 ? 'text-teal-700' : 'text-rose-700'}`}>
                <Wallet className="h-4 w-4" />
                <span className="text-xs font-medium uppercase tracking-wider">Net Balance</span>
              </div>
              <p className={`mt-2 text-2xl font-bold ${transactionSummary.net >= 0 ? 'text-teal-700' : 'text-rose-700'}`}>
                {formatCurrency(transactionSummary.net)}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
