'use client';
import { useState, useEffect } from 'react';
import { Plus, Eye, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import Modal from '@/components/Modal';
import Pagination from '@/components/Pagination';
import LoadingSpinner from '@/components/LoadingSpinner';

const PurchasesPage = () => {
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const [detail, setDetail] = useState(null);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    supplier_id: '', items: [], paid_amount: 0, notes: ''
  });
  const [itemSearch, setItemSearch] = useState('');
  const [searchResults, setSearchResults] = useState([]);

  const fetchPurchases = async () => {
    try {
      setLoading(true);
      const res = await api.get('/purchases', { params: { page, limit: 20 } });
      setPurchases(res.data.data || res.data.purchases || (Array.isArray(res.data) ? res.data : []));
      setTotalPages(res.data.totalPages || res.data.total_pages || 1);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchSuppliers = async () => {
    try {
      const res = await api.get('/suppliers');
      setSuppliers(res.data.data || res.data.suppliers || (Array.isArray(res.data) ? res.data : []));
    } catch (err) { console.error(err); }
  };

  useEffect(() => { fetchPurchases(); fetchSuppliers(); }, [page]);

  const searchProducts = async (q) => {
    setItemSearch(q);
    if (q.length < 2) { setSearchResults([]); return; }
    try {
      const res = await api.get('/products', { params: { search: q, limit: 10 } });
      setSearchResults(res.data.products || res.data.data || []);
    } catch (err) { console.error(err); }
  };

  const addItem = (product) => {
    if (form.items.find(i => i.product_id === product.id)) {
      toast.error('Product already added');
      return;
    }
    setForm({
      ...form,
      items: [...form.items, { product_id: product.id, product_name: product.name, quantity: 1, unit_price: Number(product.cost_price) || 0 }]
    });
    setItemSearch('');
    setSearchResults([]);
  };

  const updateItem = (idx, field, value) => {
    const items = [...form.items];
    items[idx][field] = Number(value);
    setForm({ ...form, items });
  };

  const removeItem = (idx) => {
    setForm({ ...form, items: form.items.filter((_, i) => i !== idx) });
  };

  const total = form.items.reduce((sum, i) => sum + (i.quantity * i.unit_price), 0);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.supplier_id) { toast.error('Select a supplier'); return; }
    if (form.items.length === 0) { toast.error('Add at least one item'); return; }
    try {
      setSaving(true);
      await api.post('/purchases', {
        supplier_id: form.supplier_id,
        items: form.items.map(i => ({ product_id: i.product_id, quantity: i.quantity, unit_price: i.unit_price })),
        paid_amount: Number(form.paid_amount),
        notes: form.notes,
        status: 'received',
      });
      toast.success('Purchase created');
      setShowCreate(false);
      setForm({ supplier_id: '', items: [], paid_amount: 0, notes: '' });
      fetchPurchases();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to create purchase');
    } finally {
      setSaving(false);
    }
  };

  const viewDetail = async (purchase) => {
    try {
      const res = await api.get(`/purchases/${purchase.id}`);
      setDetail(res.data);
      setShowDetail(true);
    } catch (err) {
      toast.error('Failed to load details');
    }
  };

  const statusBadge = (status) => {
    const s = { pending: 'bg-yellow-100 text-yellow-700', received: 'bg-green-100 text-green-700', partial: 'bg-blue-100 text-blue-700' };
    return <span className={`px-2 py-1 rounded-full text-xs font-medium ${s[status] || 'bg-gray-100'}`}>{status?.charAt(0).toUpperCase() + status?.slice(1)}</span>;
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Purchases</h1>
        <button onClick={() => setShowCreate(true)} className="btn-primary mt-2 sm:mt-0 flex items-center gap-2">
          <Plus className="w-4 h-4" /> New Purchase
        </button>
      </div>

      <div className="card overflow-hidden">
        {loading ? <LoadingSpinner /> : purchases.length === 0 ? (
          <div className="text-center py-12 text-gray-500">No purchases found</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Reference #</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Supplier</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Total</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Paid</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Due</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Date</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {purchases.map(p => (
                  <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3 font-medium text-indigo-600">{p.reference_number}</td>
                    <td className="px-4 py-3 text-gray-700">{p.supplier_name || '-'}</td>
                    <td className="px-4 py-3 text-right font-semibold">৳{Number(p.total_amount).toLocaleString()}</td>
                    <td className="px-4 py-3 text-right text-green-600">৳{Number(p.paid_amount).toLocaleString()}</td>
                    <td className="px-4 py-3 text-right text-red-600">
                      {Number(p.due_amount) > 0 ? `৳${Number(p.due_amount).toLocaleString()}` : '-'}
                    </td>
                    <td className="px-4 py-3 text-center">{statusBadge(p.status)}</td>
                    <td className="px-4 py-3 text-gray-500 text-sm">{new Date(p.created_at).toLocaleDateString()}</td>
                    <td className="px-4 py-3 text-center">
                      <button onClick={() => viewDetail(p)} className="text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1">
                        <Eye className="w-4 h-4" /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {totalPages > 1 && <div className="mt-4"><Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} /></div>}

      {/* New Purchase Modal */}
      <Modal isOpen={showCreate} onClose={() => setShowCreate(false)} title="New Purchase" size="xl">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Supplier *</label>
            <select value={form.supplier_id} onChange={(e) => setForm({ ...form, supplier_id: e.target.value })} className="input" required>
              <option value="">Select supplier</option>
              {suppliers.map(s => <option key={s.id} value={s.id}>{s.name} {s.company ? `(${s.company})` : ''}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Add Products</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input type="text" placeholder="Search products..." value={itemSearch} onChange={(e) => searchProducts(e.target.value)} className="input pl-10" />
              {searchResults.length > 0 && (
                <div className="absolute z-10 w-full mt-1 bg-white border rounded-lg shadow-lg max-h-48 overflow-y-auto">
                  {searchResults.map(p => (
                    <button key={p.id} type="button" onClick={() => addItem(p)} className="w-full px-4 py-2 text-left hover:bg-gray-50 flex justify-between">
                      <span>{p.name}</span>
                      <span className="text-gray-500">৳{Number(p.cost_price).toLocaleString()}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {form.items.length > 0 && (
            <table className="w-full">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2 text-sm">Product</th>
                  <th className="text-center py-2 text-sm">Qty</th>
                  <th className="text-right py-2 text-sm">Unit Price</th>
                  <th className="text-right py-2 text-sm">Total</th>
                  <th className="py-2"></th>
                </tr>
              </thead>
              <tbody>
                {form.items.map((item, idx) => (
                  <tr key={idx} className="border-b">
                    <td className="py-2">{item.product_name}</td>
                    <td className="py-2 text-center">
                      <input type="number" min="1" value={item.quantity} onChange={(e) => updateItem(idx, 'quantity', e.target.value)} className="input w-20 text-center" />
                    </td>
                    <td className="py-2 text-right">
                      <input type="number" min="0" value={item.unit_price} onChange={(e) => updateItem(idx, 'unit_price', e.target.value)} className="input w-28 text-right" />
                    </td>
                    <td className="py-2 text-right font-medium">৳{(item.quantity * item.unit_price).toLocaleString()}</td>
                    <td className="py-2 text-center">
                      <button type="button" onClick={() => removeItem(idx)} className="text-red-500 hover:text-red-700 text-sm">Remove</button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2">
                  <td colSpan="3" className="py-2 text-right font-bold">Total:</td>
                  <td className="py-2 text-right font-bold text-lg">৳{total.toLocaleString()}</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Paid Amount</label>
              <input type="number" min="0" value={form.paid_amount} onChange={(e) => setForm({ ...form, paid_amount: e.target.value })} className="input" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
              <input type="text" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="input" />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving...' : 'Create Purchase'}</button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal isOpen={showDetail} onClose={() => setShowDetail(false)} title={`Purchase ${detail?.reference_number || ''}`} size="lg">
        {detail && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><span className="text-gray-500 text-sm">Supplier:</span><p className="font-medium">{detail.supplier_name}</p></div>
              <div><span className="text-gray-500 text-sm">Status:</span><p>{statusBadge(detail.status)}</p></div>
              <div><span className="text-gray-500 text-sm">Date:</span><p>{new Date(detail.created_at).toLocaleDateString()}</p></div>
              <div><span className="text-gray-500 text-sm">Notes:</span><p>{detail.notes || '-'}</p></div>
            </div>
            <table className="w-full">
              <thead><tr className="border-b"><th className="text-left py-2 text-sm">Product</th><th className="text-center py-2 text-sm">Qty</th><th className="text-right py-2 text-sm">Price</th><th className="text-right py-2 text-sm">Total</th></tr></thead>
              <tbody>
                {(detail.items || []).map(item => (
                  <tr key={item.id} className="border-b">
                    <td className="py-2">
                      {item.product_name}
                      {(item.size || item.color || item.product_size || item.product_color) && (
                        <span className="text-xs text-gray-400 ml-1">
                          ({[item.size || item.product_size, item.color || item.product_color].filter(Boolean).join(', ')})
                        </span>
                      )}
                    </td>
                    <td className="py-2 text-center">{item.quantity}</td>
                    <td className="py-2 text-right">৳{Number(item.unit_price).toLocaleString()}</td>
                    <td className="py-2 text-right font-medium">৳{Number(item.total).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex justify-end">
              <div className="w-60 space-y-1">
                <div className="flex justify-between font-bold text-lg border-t pt-2"><span>Total:</span><span>৳{Number(detail.total_amount).toLocaleString()}</span></div>
                <div className="flex justify-between text-green-600"><span>Paid:</span><span>৳{Number(detail.paid_amount).toLocaleString()}</span></div>
                {Number(detail.due_amount) > 0 && <div className="flex justify-between text-red-600"><span>Due:</span><span>৳{Number(detail.due_amount).toLocaleString()}</span></div>}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default PurchasesPage;
