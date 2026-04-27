'use client';
import { useEffect, useState } from 'react';
import { ScrollText, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import ownerApi from '@/lib/ownerApi';

export default function OwnerAuditLogPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const { data } = await ownerApi.get('/audit-log');
        setRows(data.entries || data.log || data || []);
      } catch {
        toast.error('Failed to load audit log');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = rows.filter((r) => {
    if (!filter) return true;
    const q = filter.toLowerCase();
    return (
      (r.action || '').toLowerCase().includes(q) ||
      (r.target_type || '').toLowerCase().includes(q) ||
      (r.admin_username || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <ScrollText className="w-6 h-6 text-slate-600" /> Audit Log
        </h1>
        <p className="text-sm text-slate-500 mt-1">Every action performed from the Owner Panel.</p>
      </div>

      <input
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder="Filter by action, target, or admin…"
        className="w-full mb-4 px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
      />

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-slate-500">No audit entries.</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-left text-xs uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3">When</th>
                <th className="px-4 py-3">Admin</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Meta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{r.created_at ? new Date(r.created_at).toLocaleString() : '—'}</td>
                  <td className="px-4 py-3 text-slate-700">{r.admin_username || r.admin_id || '—'}</td>
                  <td className="px-4 py-3"><span className="px-2 py-1 bg-indigo-50 text-indigo-700 rounded text-xs font-mono">{r.action}</span></td>
                  <td className="px-4 py-3 text-slate-700">{r.target_type}{r.target_id ? ` #${r.target_id}` : ''}</td>
                  <td className="px-4 py-3 text-slate-500 font-mono text-xs max-w-xs truncate" title={typeof r.meta === 'string' ? r.meta : JSON.stringify(r.meta)}>
                    {r.meta ? (typeof r.meta === 'string' ? r.meta : JSON.stringify(r.meta)) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
