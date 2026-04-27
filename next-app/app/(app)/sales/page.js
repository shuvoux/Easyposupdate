'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Search, Eye, Calendar, Filter } from 'lucide-react';
import api from '@/lib/api';
import Pagination from '@/components/Pagination';
import LoadingSpinner from '@/components/LoadingSpinner';

const SalesPage = () => {
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');

  const fetchSales = async () => {
    try {
      setLoading(true);
      const params = { page, limit: 20 };
      if (search) params.search = search;
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;
      if (paymentStatus) params.payment_status = paymentStatus;
      const res = await api.get('/sales', { params });
      setSales(res.data.data || res.data.sales || (Array.isArray(res.data) ? res.data : []));
      setTotalPages(res.data.totalPages || res.data.total_pages || 1);
    } catch (err) {
      console.error('Failed to fetch sales:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchSales(); }, [page, paymentStatus]);

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    fetchSales();
  };

  const statusBadge = (status) => {
    const styles = {
      paid: 'bg-green-100 text-green-700',
      partial: 'bg-yellow-100 text-yellow-700',
      due: 'bg-red-100 text-red-700',
    };
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${styles[status] || 'bg-gray-100 text-gray-700'}`}>
        {status?.charAt(0).toUpperCase() + status?.slice(1)}
      </span>
    );
  };

  const paymentMethodBadge = (method) => {
    const styles = {
      cash: 'bg-emerald-50 text-emerald-700',
      bank: 'bg-blue-50 text-blue-700',
      bkash: 'bg-pink-50 text-pink-700',
      mixed: 'bg-purple-50 text-purple-700',
    };
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${styles[method] || 'bg-gray-100 text-gray-700'}`}>
        {method?.charAt(0).toUpperCase() + method?.slice(1)}
      </span>
    );
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Sales History</h1>
        <Link href="/pos" className="btn-primary mt-2 sm:mt-0 inline-flex items-center justify-center">
          + New Sale
        </Link>
      </div>

      {/* Filters */}
      <div className="card mb-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <form onSubmit={handleSearch} className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search invoice..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input pl-10"
            />
          </form>
          <div className="relative">
            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input pl-10" />
          </div>
          <div className="relative">
            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="input pl-10" />
          </div>
          <select value={paymentStatus} onChange={(e) => { setPaymentStatus(e.target.value); setPage(1); }} className="input">
            <option value="">All Status</option>
            <option value="paid">Paid</option>
            <option value="partial">Partial</option>
            <option value="due">Due</option>
          </select>
          <button onClick={() => { setPage(1); fetchSales(); }} className="btn-primary flex items-center justify-center gap-2">
            <Filter className="w-4 h-4" /> Filter
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {loading ? (
          <LoadingSpinner />
        ) : sales.length === 0 ? (
          <div className="text-center py-12 text-gray-500">No sales found</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Invoice #</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Customer</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Total</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Paid</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Due</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Payment</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Date</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {sales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3 font-medium text-indigo-600">{sale.invoice_number}</td>
                    <td className="px-4 py-3 text-gray-700">{sale.customer_name || 'Walk-in'}</td>
                    <td className="px-4 py-3 text-right font-semibold">৳{Number(sale.total_amount).toLocaleString()}</td>
                    <td className="px-4 py-3 text-right text-green-600">৳{Number(sale.paid_amount).toLocaleString()}</td>
                    <td className="px-4 py-3 text-right text-red-600">
                      {Number(sale.due_amount) > 0 ? `৳${Number(sale.due_amount).toLocaleString()}` : '-'}
                    </td>
                    <td className="px-4 py-3 text-center">{paymentMethodBadge(sale.payment_method)}</td>
                    <td className="px-4 py-3 text-center">{statusBadge(sale.payment_status)}</td>
                    <td className="px-4 py-3 text-gray-500 text-sm">
                      {new Date(sale.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Link href={`/sales/${sale.id}`} className="text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1">
                        <Eye className="w-4 h-4" /> View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="mt-4">
          <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
};

export default SalesPage;
