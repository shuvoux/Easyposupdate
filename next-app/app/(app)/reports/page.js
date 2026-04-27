'use client';
import { useState, useEffect, useCallback } from 'react';
import api from '@/lib/api';
import {
  BarChart3,
  TrendingUp,
  Package,
  Receipt,
  DollarSign,
  Loader2,
  Calendar,
  Filter,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import {
  LineChart,
  BarChart,
  PieChart,
  Line,
  Bar,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';

const PIE_COLORS = ['#6366f1', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#64748b', '#dc2626'];

const formatCurrency = (value) => `৳${Number(value || 0).toLocaleString()}`;

const getDefaultDateRange = () => {
  const end = new Date().toISOString().split('T')[0];
  const start = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  return { start, end };
};

function LoadingSpinner() {
  return (
    <div className="flex items-center justify-center py-16">
      <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
    </div>
  );
}

function EmptyState({ message }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-gray-400">
      <Package className="mb-2 h-10 w-10" />
      <p className="text-sm">{message}</p>
    </div>
  );
}

function DateRangeFilter({ startDate, endDate, onStartChange, onEndChange, period, onPeriodChange, showPeriod }) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-4 rounded-lg border border-gray-200 bg-gray-50 p-4">
      <div className="flex items-center gap-2">
        <Calendar className="h-4 w-4 text-gray-500" />
        <label className="text-sm font-medium text-gray-600">From</label>
        <input
          type="date"
          value={startDate}
          onChange={(e) => onStartChange(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
      </div>
      <div className="flex items-center gap-2">
        <label className="text-sm font-medium text-gray-600">To</label>
        <input
          type="date"
          value={endDate}
          onChange={(e) => onEndChange(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
      </div>
      {showPeriod && (
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-gray-500" />
          <select
            value={period}
            onChange={(e) => onPeriodChange(e.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="daily">Daily</option>
            <option value="monthly">Monthly</option>
          </select>
        </div>
      )}
    </div>
  );
}

function SummaryCard({ title, value, icon: Icon, color }) {
  const colorMap = {
    green: 'bg-green-50 text-green-700 border-green-200',
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    amber: 'bg-amber-50 text-amber-700 border-amber-200',
    red: 'bg-red-50 text-red-700 border-red-200',
    purple: 'bg-purple-50 text-purple-700 border-purple-200',
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  };
  const iconBg = {
    green: 'bg-green-100 text-green-600',
    blue: 'bg-blue-100 text-blue-600',
    amber: 'bg-amber-100 text-amber-600',
    red: 'bg-red-100 text-red-600',
    purple: 'bg-purple-100 text-purple-600',
    indigo: 'bg-indigo-100 text-indigo-600',
  };

  return (
    <div className={`rounded-xl border p-5 shadow-sm ${colorMap[color]}`}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium opacity-75">{title}</p>
          <p className="mt-1 text-xl font-bold">{value}</p>
        </div>
        <div className={`rounded-lg p-2.5 ${iconBg[color]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

// ===================== SALES TAB =====================
function SalesTab() {
  const defaultRange = getDefaultDateRange();
  const [startDate, setStartDate] = useState(defaultRange.start);
  const [endDate, setEndDate] = useState(defaultRange.end);
  const [period, setPeriod] = useState('daily');
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/reports/sales?period=${period}&start_date=${startDate}&end_date=${endDate}`);
      const raw = res.data?.data || res.data || [];
      setData(
        Array.isArray(raw)
          ? raw.map((item) => ({
              period: item.date || item.period || item.month,
              sales_count: Number(item.sales_count || item.count || item.total_sales || 0),
              revenue: Number(item.revenue || item.total_revenue || item.total || 0),
            }))
          : []
      );
    } catch (err) {
      console.error('Sales report error:', err);
      setData([]);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, period]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const totalSales = data.reduce((s, d) => s + d.sales_count, 0);
  const totalRevenue = data.reduce((s, d) => s + d.revenue, 0);
  const avgSaleValue = totalSales > 0 ? totalRevenue / totalSales : 0;

  return (
    <div>
      <DateRangeFilter
        startDate={startDate}
        endDate={endDate}
        onStartChange={setStartDate}
        onEndChange={setEndDate}
        period={period}
        onPeriodChange={setPeriod}
        showPeriod
      />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SummaryCard title="Total Sales" value={totalSales.toLocaleString()} icon={BarChart3} color="blue" />
        <SummaryCard title="Total Revenue" value={formatCurrency(totalRevenue)} icon={DollarSign} color="green" />
        <SummaryCard title="Average Sale Value" value={formatCurrency(avgSaleValue)} icon={TrendingUp} color="purple" />
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : data.length > 0 ? (
        <>
          <div className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <h3 className="mb-4 text-base font-semibold text-gray-800">Sales Over Time</h3>
            <ResponsiveContainer width="100%" height={350}>
              <BarChart data={data}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis
                  dataKey="period"
                  tick={{ fontSize: 12 }}
                  tickFormatter={(val) => {
                    if (period === 'monthly') return val;
                    const d = new Date(val);
                    return isNaN(d) ? val : `${d.getDate()}/${d.getMonth() + 1}`;
                  }}
                />
                <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `৳${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(value, name) => [name === 'revenue' ? formatCurrency(value) : value, name === 'revenue' ? 'Revenue' : 'Sales Count']} />
                <Legend />
                <Bar dataKey="revenue" fill="#6366f1" name="Revenue" radius={[4, 4, 0, 0]} />
                <Bar dataKey="sales_count" fill="#10b981" name="Sales Count" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <h3 className="mb-4 text-base font-semibold text-gray-800">Sales Data by Period</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-left text-gray-500">
                    <th className="pb-3 font-medium">Period</th>
                    <th className="pb-3 font-medium text-right">Sales Count</th>
                    <th className="pb-3 font-medium text-right">Revenue</th>
                    <th className="pb-3 font-medium text-right">Avg. per Sale</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {data.map((row, i) => (
                    <tr key={i} className="hover:bg-gray-50 transition-colors">
                      <td className="py-3 font-medium text-gray-800">{row.period}</td>
                      <td className="py-3 text-right text-gray-700">{row.sales_count.toLocaleString()}</td>
                      <td className="py-3 text-right font-semibold text-gray-800">{formatCurrency(row.revenue)}</td>
                      <td className="py-3 text-right text-gray-600">
                        {formatCurrency(row.sales_count > 0 ? row.revenue / row.sales_count : 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-gray-200 font-semibold text-gray-800">
                    <td className="pt-3">Total</td>
                    <td className="pt-3 text-right">{totalSales.toLocaleString()}</td>
                    <td className="pt-3 text-right">{formatCurrency(totalRevenue)}</td>
                    <td className="pt-3 text-right">{formatCurrency(avgSaleValue)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </>
      ) : (
        <EmptyState message="No sales data for the selected period" />
      )}
    </div>
  );
}

// ===================== PRODUCTS TAB =====================
function ProductsTab() {
  const [topProducts, setTopProducts] = useState([]);
  const [deadStock, setDeadStock] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const [topRes, deadRes] = await Promise.allSettled([
          api.get('/reports/products/top-selling?limit=10'),
          api.get('/reports/products/dead-stock'),
        ]);

        if (topRes.status === 'fulfilled') {
          const raw = topRes.value.data?.data || topRes.value.data || [];
          setTopProducts(Array.isArray(raw) ? raw.slice(0, 10) : []);
        }
        if (deadRes.status === 'fulfilled') {
          const raw = deadRes.value.data?.data || deadRes.value.data || [];
          setDeadStock(Array.isArray(raw) ? raw : []);
        }
      } catch (err) {
        console.error('Products report error:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  if (loading) return <LoadingSpinner />;

  const chartData = topProducts.map((p) => ({
    name: (p.name || p.product_name || '').substring(0, 20),
    quantity: Number(p.quantity_sold || p.total_quantity || 0),
    revenue: Number(p.revenue || p.total_revenue || 0),
  }));

  return (
    <div>
      {chartData.length > 0 ? (
        <>
          <div className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <h3 className="mb-4 text-base font-semibold text-gray-800">Top 10 Selling Products</h3>
            <ResponsiveContainer width="100%" height={350}>
              <BarChart data={chartData} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis type="number" tick={{ fontSize: 12 }} tickFormatter={(v) => `৳${(v / 1000).toFixed(0)}k`} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={120} />
                <Tooltip formatter={(value, name) => [name === 'revenue' ? formatCurrency(value) : value, name === 'revenue' ? 'Revenue' : 'Qty Sold']} />
                <Legend />
                <Bar dataKey="revenue" fill="#6366f1" name="Revenue" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <h3 className="mb-4 text-base font-semibold text-gray-800">Product Performance</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-left text-gray-500">
                    <th className="pb-3 font-medium">#</th>
                    <th className="pb-3 font-medium">Product Name</th>
                    <th className="pb-3 font-medium text-right">Quantity Sold</th>
                    <th className="pb-3 font-medium text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {topProducts.map((p, i) => (
                    <tr key={p.id || i} className="hover:bg-gray-50 transition-colors">
                      <td className="py-3 text-gray-400">{i + 1}</td>
                      <td className="py-3 font-medium text-gray-800">{p.name || p.product_name}</td>
                      <td className="py-3 text-right text-gray-700">
                        {Number(p.quantity_sold || p.total_quantity || 0).toLocaleString()}
                      </td>
                      <td className="py-3 text-right font-semibold text-gray-800">
                        {formatCurrency(p.revenue || p.total_revenue || 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <EmptyState message="No product sales data available" />
      )}

      <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h3 className="mb-4 text-base font-semibold text-gray-800">Dead Stock (0 Sales)</h3>
        {deadStock.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-left text-gray-500">
                  <th className="pb-3 font-medium">Product Name</th>
                  <th className="pb-3 font-medium text-right">Current Stock</th>
                  <th className="pb-3 font-medium text-right">Cost Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {deadStock.map((p, i) => (
                  <tr key={p.id || i} className="hover:bg-gray-50 transition-colors">
                    <td className="py-3 font-medium text-gray-800">{p.name || p.product_name}</td>
                    <td className="py-3 text-right text-gray-700">
                      {Number(p.stock || p.quantity || 0).toLocaleString()}
                    </td>
                    <td className="py-3 text-right text-red-600 font-medium">
                      {formatCurrency((p.stock || p.quantity || 0) * (p.cost_price || p.cost || 0))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-gray-400 py-4 text-center">No dead stock items found</p>
        )}
      </div>
    </div>
  );
}

// ===================== EXPENSES TAB =====================
function ExpensesTab() {
  const defaultRange = getDefaultDateRange();
  const [startDate, setStartDate] = useState(defaultRange.start);
  const [endDate, setEndDate] = useState(defaultRange.end);
  const [expenses, setExpenses] = useState([]);
  const [categoryData, setCategoryData] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [expenseRes, categoryRes] = await Promise.allSettled([
        api.get(`/expenses?start_date=${startDate}&end_date=${endDate}`),
        api.get(`/reports/expenses?start_date=${startDate}&end_date=${endDate}`),
      ]);

      if (expenseRes.status === 'fulfilled') {
        const raw = expenseRes.value.data?.data || expenseRes.value.data?.expenses || expenseRes.value.data || [];
        setExpenses(Array.isArray(raw) ? raw : []);
      }
      if (categoryRes.status === 'fulfilled') {
        const raw = categoryRes.value.data?.data || categoryRes.value.data || [];
        setCategoryData(
          Array.isArray(raw)
            ? raw.map((item) => ({
                name: item.category || item.name,
                value: Number(item.total || item.amount || 0),
              }))
            : []
        );
      }
    } catch (err) {
      console.error('Expenses report error:', err);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const totalExpenses = categoryData.reduce((s, d) => s + d.value, 0);

  return (
    <div>
      <DateRangeFilter
        startDate={startDate}
        endDate={endDate}
        onStartChange={setStartDate}
        onEndChange={setEndDate}
        showPeriod={false}
      />

      <div className="mb-6">
        <SummaryCard title="Total Expenses" value={formatCurrency(totalExpenses)} icon={Receipt} color="red" />
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : (
        <>
          {categoryData.length > 0 ? (
            <div className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <h3 className="mb-4 text-base font-semibold text-gray-800">Expenses by Category</h3>
              <ResponsiveContainer width="100%" height={350}>
                <PieChart>
                  <Pie
                    data={categoryData}
                    cx="50%"
                    cy="50%"
                    innerRadius={70}
                    outerRadius={120}
                    paddingAngle={3}
                    dataKey="value"
                    label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                  >
                    {categoryData.map((_, index) => (
                      <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => formatCurrency(value)} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState message="No expense data for the selected period" />
          )}

          {expenses.length > 0 && (
            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <h3 className="mb-4 text-base font-semibold text-gray-800">Expense Details</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-100 text-left text-gray-500">
                      <th className="pb-3 font-medium">Date</th>
                      <th className="pb-3 font-medium">Category</th>
                      <th className="pb-3 font-medium">Description</th>
                      <th className="pb-3 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {expenses.map((exp, i) => (
                      <tr key={exp.id || i} className="hover:bg-gray-50 transition-colors">
                        <td className="py-3 text-gray-600">
                          {exp.date || exp.created_at
                            ? new Date(exp.date || exp.created_at).toLocaleDateString()
                            : '-'}
                        </td>
                        <td className="py-3">
                          <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700">
                            {exp.category || exp.expense_category || '-'}
                          </span>
                        </td>
                        <td className="py-3 text-gray-700">{exp.description || exp.note || '-'}</td>
                        <td className="py-3 text-right font-semibold text-red-600">
                          {formatCurrency(exp.amount || exp.total || 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-gray-200 font-semibold text-gray-800">
                      <td className="pt-3" colSpan={3}>
                        Total
                      </td>
                      <td className="pt-3 text-right text-red-600">{formatCurrency(totalExpenses)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ===================== PROFIT & LOSS TAB =====================
function ProfitLossTab() {
  const defaultRange = getDefaultDateRange();
  const [startDate, setStartDate] = useState(defaultRange.start);
  const [endDate, setEndDate] = useState(defaultRange.end);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/reports/profit-loss?start_date=${startDate}&end_date=${endDate}`);
      setData(res.data?.data || res.data || null);
    } catch (err) {
      console.error('Profit/loss report error:', err);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const totalRevenue = Number(data?.total_revenue || data?.revenue || 0);
  const totalCost = Number(data?.total_cost || data?.cost_of_goods || data?.cogs || 0);
  const totalExpenses = Number(data?.total_expenses || data?.expenses || 0);
  const grossProfit = totalRevenue - totalCost;
  const netProfit = grossProfit - totalExpenses;
  const isProfit = netProfit >= 0;

  const barData = [
    { name: 'Revenue', value: totalRevenue, fill: '#10b981' },
    { name: 'Cost of Goods', value: totalCost, fill: '#f59e0b' },
    { name: 'Expenses', value: totalExpenses, fill: '#ef4444' },
    { name: 'Net Profit', value: Math.abs(netProfit), fill: isProfit ? '#6366f1' : '#ef4444' },
  ];

  return (
    <div>
      <DateRangeFilter
        startDate={startDate}
        endDate={endDate}
        onStartChange={setStartDate}
        onEndChange={setEndDate}
        showPeriod={false}
      />

      {loading ? (
        <LoadingSpinner />
      ) : data ? (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryCard title="Total Revenue" value={formatCurrency(totalRevenue)} icon={DollarSign} color="green" />
            <SummaryCard title="Cost of Goods" value={formatCurrency(totalCost)} icon={Package} color="amber" />
            <SummaryCard title="Total Expenses" value={formatCurrency(totalExpenses)} icon={Receipt} color="red" />
            <div
              className={`rounded-xl border p-5 shadow-sm ${
                isProfit ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className={`text-sm font-medium ${isProfit ? 'text-green-600' : 'text-red-600'} opacity-75`}>
                    Net {isProfit ? 'Profit' : 'Loss'}
                  </p>
                  <p className={`mt-1 text-xl font-bold ${isProfit ? 'text-green-700' : 'text-red-700'}`}>
                    {formatCurrency(Math.abs(netProfit))}
                  </p>
                </div>
                <div className={`rounded-lg p-2.5 ${isProfit ? 'bg-green-100' : 'bg-red-100'}`}>
                  {isProfit ? (
                    <ArrowUp className="h-5 w-5 text-green-600" />
                  ) : (
                    <ArrowDown className="h-5 w-5 text-red-600" />
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <h3 className="mb-4 text-base font-semibold text-gray-800">Profit & Loss Overview</h3>
            <ResponsiveContainer width="100%" height={350}>
              <BarChart data={barData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `৳${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                  {barData.map((entry, index) => (
                    <Cell key={index} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <h3 className="mb-4 text-base font-semibold text-gray-800">Summary</h3>
            <div className="space-y-3">
              <div className="flex justify-between border-b border-gray-100 pb-3">
                <span className="text-gray-600">Total Revenue</span>
                <span className="font-semibold text-green-600">{formatCurrency(totalRevenue)}</span>
              </div>
              <div className="flex justify-between border-b border-gray-100 pb-3">
                <span className="text-gray-600">Less: Cost of Goods Sold</span>
                <span className="font-semibold text-amber-600">- {formatCurrency(totalCost)}</span>
              </div>
              <div className="flex justify-between border-b border-gray-200 pb-3 font-semibold">
                <span className="text-gray-800">Gross Profit</span>
                <span className={grossProfit >= 0 ? 'text-green-600' : 'text-red-600'}>
                  {formatCurrency(grossProfit)}
                </span>
              </div>
              <div className="flex justify-between border-b border-gray-100 pb-3">
                <span className="text-gray-600">Less: Operating Expenses</span>
                <span className="font-semibold text-red-600">- {formatCurrency(totalExpenses)}</span>
              </div>
              <div className="flex justify-between pt-1 text-lg font-bold">
                <span className="text-gray-800">Net {isProfit ? 'Profit' : 'Loss'}</span>
                <span className={isProfit ? 'text-green-600' : 'text-red-600'}>
                  {isProfit ? '' : '-'} {formatCurrency(Math.abs(netProfit))}
                </span>
              </div>
            </div>
          </div>
        </>
      ) : (
        <EmptyState message="No profit/loss data available for the selected period" />
      )}
    </div>
  );
}

// ===================== MAIN REPORTS PAGE =====================
const TABS = [
  { id: 'sales', label: 'Sales', icon: BarChart3 },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'expenses', label: 'Expenses', icon: Receipt },
  { id: 'profit-loss', label: 'Profit & Loss', icon: TrendingUp },
];

export default function ReportsPage() {
  const [activeTab, setActiveTab] = useState('sales');

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Reports</h1>
        <p className="text-sm text-gray-500">Analyze your business performance with detailed reports.</p>
      </div>

      {/* Tab Navigation */}
      <div className="border-b border-gray-200">
        <nav className="-mb-px flex space-x-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                  isActive
                    ? 'border-indigo-500 text-indigo-600'
                    : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Tab Content */}
      <div>
        {activeTab === 'sales' && <SalesTab />}
        {activeTab === 'products' && <ProductsTab />}
        {activeTab === 'expenses' && <ExpensesTab />}
        {activeTab === 'profit-loss' && <ProfitLossTab />}
      </div>
    </div>
  );
}
