import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Search, Building2, Eye, Clock, CheckCircle2, AlertTriangle, Ban, LogIn, MoreVertical } from 'lucide-react';
import ownerApi from '../ownerApi';

const STATUS_STYLES = {
  trial: 'bg-amber-100 text-amber-800 border-amber-200',
  active: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  past_due: 'bg-orange-100 text-orange-800 border-orange-200',
  suspended: 'bg-rose-100 text-rose-800 border-rose-200',
  canceled: 'bg-slate-200 text-slate-700 border-slate-300',
};

const STATUS_ICONS = {
  trial: Clock,
  active: CheckCircle2,
  past_due: AlertTriangle,
  suspended: AlertTriangle,
  canceled: Ban,
};

const OwnerTenants = () => {
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [impersonating, setImpersonating] = useState(null);

  const fetch = async () => {
    setLoading(true);
    try {
      const params = {};
      if (search) params.search = search;
      if (status) params.status = status;
      const res = await ownerApi.get('/tenants', { params });
      setTenants(res.data.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Failed to load tenants');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetch(); }, [status]);

  const onSearch = (e) => { e.preventDefault(); fetch(); };

  const impersonate = async (tenant) => {
    setImpersonating(tenant.id);
    try {
      const res = await ownerApi.post(`/tenants/${tenant.id}/impersonate`);
      // Store tenant token under main `token` key so the tenant app picks it up
      localStorage.setItem('token', res.data.token);
      localStorage.setItem('user', JSON.stringify(res.data.user));
      toast.success(`Opened ${tenant.name} as ${res.data.user.username}`);
      // Open tenant app in new tab
      setTimeout(() => {
        window.open(`/?impersonating=${encodeURIComponent(tenant.subdomain)}`, '_blank');
      }, 300);
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Impersonation failed');
    } finally {
      setImpersonating(null);
    }
  };

  const setTenantStatus = async (tenant, action) => {
    try {
      await ownerApi.post(`/tenants/${tenant.id}/${action}`);
      toast.success(`${tenant.name}: ${action}d`);
      fetch();
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Action failed');
    }
  };

  return (
    <div className="space-y-4 max-w-7xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Tenants</h2>
          <p className="text-slate-500 text-sm mt-1">Manage shops, subscriptions, and access.</p>
        </div>
      </div>

      {/* Filter bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap gap-3 items-center">
        <form onSubmit={onSearch} className="flex-1 min-w-[240px] relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, subdomain, or email"
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
          />
        </form>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">All statuses</option>
          <option value="trial">Trial</option>
          <option value="active">Active</option>
          <option value="past_due">Past Due</option>
          <option value="suspended">Suspended</option>
          <option value="canceled">Canceled</option>
        </select>
      </div>

      {/* Tenants table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="text-left px-4 py-3 font-semibold text-slate-700">Tenant</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-700">Status</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-700">Plan</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-700">Users</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-700">Currency</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-700">Created</th>
                <th className="text-right px-4 py-3 font-semibold text-slate-700">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>
              )}
              {!loading && tenants.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">No tenants found.</td></tr>
              )}
              {tenants.map((t) => {
                const StatusIcon = STATUS_ICONS[t.status] || Clock;
                return (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-indigo-100 to-purple-100 border border-indigo-200 flex items-center justify-center">
                          <Building2 className="w-5 h-5 text-indigo-600" />
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900">{t.name}</div>
                          <div className="text-xs text-slate-500">{t.subdomain}.easypos · {t.owner_email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border ${STATUS_STYLES[t.status] || STATUS_STYLES.trial}`}>
                        <StatusIcon className="w-3 h-3" />
                        {t.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{t.plan_name || '—'}</td>
                    <td className="px-4 py-3 text-slate-700">{t.user_count}</td>
                    <td className="px-4 py-3 text-slate-700">{t.currency}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{new Date(t.created_at).toLocaleDateString()}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          to={`/owner/tenants/${t.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-indigo-600 bg-indigo-50 border border-indigo-200 rounded-md hover:bg-indigo-100"
                        >
                          <Eye className="w-3 h-3" />
                          View
                        </Link>
                        <button
                          onClick={() => impersonate(t)}
                          disabled={impersonating === t.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100 disabled:opacity-60"
                          title="Open this tenant as its admin"
                        >
                          <LogIn className="w-3 h-3" />
                          {impersonating === t.id ? '…' : 'Open'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default OwnerTenants;
