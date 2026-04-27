'use client';
import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Printer, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import Modal from '@/components/Modal';
import LoadingSpinner from '@/components/LoadingSpinner';

const SaleDetailPage = () => {
  const { id } = useParams();
  const [sale, setSale] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showReturn, setShowReturn] = useState(false);
  const [returnItems, setReturnItems] = useState([]);
  const [returnReason, setReturnReason] = useState('');
  const [processing, setProcessing] = useState(false);

  const fetchSale = async () => {
    try {
      setLoading(true);
      const res = await api.get(`/sales/${id}`);
      setSale(res.data);
      setReturnItems((res.data.items || []).map(item => ({ ...item, return_qty: 0 })));
    } catch (err) {
      toast.error('Failed to load sale details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchSale(); }, [id]);

  const handlePrint = () => {
    window.print();
  };

  const handleReturn = async () => {
    const items = returnItems.filter(i => i.return_qty > 0).map(i => ({
      product_id: i.product_id,
      quantity: i.return_qty,
      unit_price: i.unit_price,
    }));
    if (items.length === 0) { toast.error('Select items to return'); return; }
    try {
      setProcessing(true);
      await api.post(`/sales/${id}/return`, { items, reason: returnReason });
      toast.success('Return processed successfully');
      setShowReturn(false);
      fetchSale();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Return failed');
    } finally {
      setProcessing(false);
    }
  };

  const statusBadge = (status) => {
    const s = { paid: 'bg-green-100 text-green-700', partial: 'bg-yellow-100 text-yellow-700', due: 'bg-red-100 text-red-700' };
    return <span className={`px-3 py-1 rounded-full text-sm font-medium ${s[status] || 'bg-gray-100'}`}>{status?.charAt(0).toUpperCase() + status?.slice(1)}</span>;
  };

  if (loading) return <LoadingSpinner />;
  if (!sale) return <div className="text-center py-12 text-gray-500">Sale not found</div>;

  return (
    <div>
      <div className="flex items-center gap-4 mb-6">
        <Link href="/sales" className="text-gray-500 hover:text-gray-700"><ArrowLeft className="w-5 h-5" /></Link>
        <h1 className="text-2xl font-bold text-gray-900">Invoice {sale.invoice_number}</h1>
        {statusBadge(sale.payment_status)}
      </div>

      {/* Print-friendly invoice */}
      <div className="card mb-6 print:shadow-none print:border" id="invoice">
        <div className="flex justify-between items-start mb-8 border-b pb-6">
          <div>
            <h2 className="text-2xl font-bold text-indigo-600">EasyPOS</h2>
            <p className="text-gray-500 text-sm mt-1">Invoice</p>
          </div>
          <div className="text-right">
            <p className="font-bold text-lg">{sale.invoice_number}</p>
            <p className="text-gray-500 text-sm">{new Date(sale.created_at).toLocaleString()}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 mb-8">
          <div>
            <h3 className="text-sm font-semibold text-gray-500 uppercase mb-2">Customer</h3>
            <p className="font-medium">{sale.customer_name || 'Walk-in Customer'}</p>
            {sale.customer_phone && <p className="text-gray-500 text-sm">{sale.customer_phone}</p>}
            {sale.customer_email && <p className="text-gray-500 text-sm">{sale.customer_email}</p>}
          </div>
          <div className="text-right">
            <h3 className="text-sm font-semibold text-gray-500 uppercase mb-2">Payment</h3>
            <p className="font-medium capitalize">{sale.payment_method}</p>
            <p className="text-gray-500 text-sm">Cashier: {sale.user_name || 'Admin'}</p>
          </div>
        </div>

        {/* Items Table */}
        <table className="w-full mb-6">
          <thead>
            <tr className="border-b-2 border-gray-200">
              <th className="text-left py-2 text-sm font-semibold text-gray-600">#</th>
              <th className="text-left py-2 text-sm font-semibold text-gray-600">Product</th>
              <th className="text-center py-2 text-sm font-semibold text-gray-600">Size/Color</th>
              <th className="text-center py-2 text-sm font-semibold text-gray-600">Qty</th>
              <th className="text-right py-2 text-sm font-semibold text-gray-600">Price</th>
              <th className="text-right py-2 text-sm font-semibold text-gray-600">Discount</th>
              <th className="text-right py-2 text-sm font-semibold text-gray-600">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {(sale.items || []).map((item, idx) => (
              <tr key={item.id}>
                <td className="py-3 text-sm text-gray-500">{idx + 1}</td>
                <td className="py-3 font-medium">{item.product_name}</td>
                <td className="py-3 text-center text-sm text-gray-500">
                  {(item.size || item.color) ? [item.size, item.color].filter(Boolean).join(' / ') : '-'}
                </td>
                <td className="py-3 text-center">{item.quantity}</td>
                <td className="py-3 text-right">৳{Number(item.unit_price).toLocaleString()}</td>
                <td className="py-3 text-right text-red-500">{Number(item.discount) > 0 ? `৳${Number(item.discount).toLocaleString()}` : '-'}</td>
                <td className="py-3 text-right font-medium">৳{Number(item.total).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Summary */}
        <div className="flex justify-end">
          <div className="w-72">
            <div className="flex justify-between py-2 text-gray-600">
              <span>Subtotal</span>
              <span>৳{Number(sale.subtotal).toLocaleString()}</span>
            </div>
            {Number(sale.discount_amount) > 0 && (
              <div className="flex justify-between py-2 text-red-600">
                <span>Discount {sale.discount_type === 'percentage' ? `(${sale.discount_amount}%)` : ''}</span>
                <span>-৳{Number(sale.discount_amount).toLocaleString()}</span>
              </div>
            )}
            {Number(sale.vat_amount) > 0 && (
              <div className="flex justify-between py-2 text-gray-600">
                <span>VAT ({sale.vat_percentage}%)</span>
                <span>৳{Number(sale.vat_amount).toLocaleString()}</span>
              </div>
            )}
            <div className="flex justify-between py-3 border-t-2 border-gray-900 font-bold text-lg">
              <span>Total</span>
              <span>৳{Number(sale.total_amount).toLocaleString()}</span>
            </div>
            <div className="flex justify-between py-2 text-green-600">
              <span>Paid</span>
              <span>৳{Number(sale.paid_amount).toLocaleString()}</span>
            </div>
            {Number(sale.due_amount) > 0 && (
              <div className="flex justify-between py-2 text-red-600 font-semibold">
                <span>Due</span>
                <span>৳{Number(sale.due_amount).toLocaleString()}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-3 print:hidden">
        <button onClick={handlePrint} className="btn-primary flex items-center gap-2">
          <Printer className="w-4 h-4" /> Print Invoice
        </button>
        <button onClick={() => setShowReturn(true)} className="btn-secondary flex items-center gap-2">
          <RotateCcw className="w-4 h-4" /> Process Return
        </button>
      </div>

      {/* Return Modal */}
      <Modal isOpen={showReturn} onClose={() => setShowReturn(false)} title="Process Return" size="lg">
        <div className="space-y-4">
          <p className="text-gray-600 text-sm">Select items and quantity to return:</p>
          <table className="w-full">
            <thead>
              <tr className="border-b">
                <th className="text-left py-2 text-sm">Product</th>
                <th className="text-center py-2 text-sm">Sold</th>
                <th className="text-center py-2 text-sm">Return Qty</th>
              </tr>
            </thead>
            <tbody>
              {returnItems.map((item, idx) => (
                <tr key={item.id} className="border-b">
                  <td className="py-2">{item.product_name}</td>
                  <td className="py-2 text-center">{item.quantity}</td>
                  <td className="py-2 text-center">
                    <input
                      type="number"
                      min="0"
                      max={item.quantity}
                      value={item.return_qty}
                      onChange={(e) => {
                        const updated = [...returnItems];
                        updated[idx].return_qty = Math.min(Number(e.target.value), item.quantity);
                        setReturnItems(updated);
                      }}
                      className="input w-20 text-center"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Reason</label>
            <textarea value={returnReason} onChange={(e) => setReturnReason(e.target.value)} className="input" rows="2" placeholder="Reason for return..." />
          </div>
          <div className="flex justify-end gap-3">
            <button onClick={() => setShowReturn(false)} className="btn-secondary">Cancel</button>
            <button onClick={handleReturn} disabled={processing} className="btn-danger">
              {processing ? 'Processing...' : 'Confirm Return'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default SaleDetailPage;
