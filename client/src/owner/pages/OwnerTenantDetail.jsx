import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Building2, Mail, Phone, Calendar, CreditCard, Users, Package, Receipt, DollarSign, LogIn, AlertTriangle, CheckCircle2, Clock, Plus } from 'lucide-react';
import ownerApi from '../ownerApi';

const OwnerTenantDetail = () => {
  const { id } = useParams();
  const [tenant, setTenant] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actioning, setActioning] = useState(false);
  const [extendDays, setExtendDays] = useState(7);

  const fetch = async () => {
    setLoading(true);
    try {
      const res = await ownerApi.get(`/tenants/${id}`);
      setTenant(res.data);
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Failed to load tenant');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetch(); }, [id]);

  const action = async (path, successMsg, extra) => {
    setActioning(true);
    try {
      const body = extra || {};
      await ownerApi.post(`/tenants/${id}/${path}`, body);
      toast.success(successMsg);
      fetch();
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Action failed');
    } finally {
      setActioning(false);
    }
  };

  const updateField = async (fields) => {
    setActioning(true);
    try {
      const res = await ownerApi.patch(`/tenants/${id}`, fields);
      setTenant({ ...tenant, ...res.data });
      toast.success('Updated');
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Update failed');
    } finally {
      setActioning(false);
    }
  };

  const impersonate = async () => {
    setActioning(true);
    try {
      const res = await ownerApi.post(`/tenants/${id}/impersonate`);
      localStorage.setItem('token', res.data.token);
      localStorage.setItem('user', JSON.stringify(res.data.user));
      toast.success(`Opening ${tenant.name}…`);
      setTimeout(() => {
        window.open(`/?impersonating=${encodeURIComponent(tenant.subdomain)}`, '_blank');
      }, 300);
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Impersonation failed');
    } finally {
      setActioning(false);
    }
  };

  if (loading) return <div className="p-8 text-slate-500">Loading tenant…</div>;
  if (!tenant) return <div className="p-8 text-rose-600">Tenant not found.</div>;

  const s = tenant.stats || {};
  const sub = tenant.subscription;

  return (
    <div className="space-y-6 max-w-5xl">
      <Link to="/owner/tenants" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft className="w-4 h-4" />
        All tenants
      </Link>

      {/* Header card */}
      <div className="bg-gradient-to-br from-indigo-900 via-purple-900 to-slate-900 rounded-2xl p-6 text-white">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center">
              <Building2 className="w-8 h-8 text-white" />
            </div>
            <div>
              <h2 className="text-3xl font-bold">{tenant.name}</h2>
              <div className="text-indigo-200 text-sm mt-1">{tenant.subdomain}.easypos</div>
              <div className="flex items-center gap-3 mt-2 text-xs">
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-medium ${
                  tenant.status === 'active' ? 'bg-emerald-500/20 text-emerald-200' :
                  tenant.status === 'trial' ? 'bg-amber-500/20 text-amber-200' :
                  tenant.status === 'suspended' ? 'bg-rose-500/20 text-rose-200' :
                  'bg-slate-500/20 text-slate-300'
                }`}>
                  {tenant.status}
                </span>
                {tenant.trial_ends_at && (
                  <span className="text-indigo-200">
                    Trial ends: {new Date(tenant.trial_ends_at).toLocaleDateString()}
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            onClick={impersonate}
            disabled={actioning}
            className="inline-flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg font-semibold text-sm shadow-lg shadow-amber-500/30 disabled:opacity-60"
          >
            <LogIn className="w-4 h-4" />
            Open as Admin
          </button>
        </div>
      </div>

      {/* Usage stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMini label="Users" value={s.users || 0} icon={Users} />
        <StatMini label="Products" value={s.products || 0} icon={Package} />
        <StatMini label="Sales" value={s.sales || 0} icon={Receipt} />
        <StatMini label="Revenue" value={`${tenant.currency} ${Number(s.revenue || 0).toLocaleString()}`} icon={DollarSign} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Owner info */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h3 className="font-semibold text-slate-900">Owner</h3>
          <Row icon={Building2} label="Business" value={tenant.name} />
          <Row icon={Mail} label="Email" value={tenant.owner_email} />
          {tenant.owner_name && <Row icon={Users} label="Contact" value={tenant.owner_name} />}
          {tenant.owner_phone && <Row icon={Phone} label="Phone" value={tenant.owner_phone} />}
          <Row icon={Calendar} label="Joined" value={new Date(tenant.created_at).toLocaleDateString()} />
        </div>

        {/* Subscription */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h3 className="font-semibold text-slate-900">Subscription</h3>
          {sub ? (
            <>
              <Row icon={CreditCard} label="Plan" value={sub.plan_name} />
              <Row icon={DollarSign} label="Price" value={`${sub.currency} ${Number(sub.amount || 0).toFixed(2)}/${sub.plan_code === 'trial' ? 'trial' : 'mo'}`} />
              <Row icon={Clock} label="Status" value={sub.status} />
              {sub.current_period_end && (
                <Row icon={Calendar} label="Period ends" value={new Date(sub.current_period_end).toLocaleDateString()} />
              )}
            </>
          ) : (
            <div className="text-slate-400 text-sm">No subscription</div>
          )}
        </div>

        {/* Actions */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h3 className="font-semibold text-slate-900">Actions</h3>
          <div className="flex flex-col gap-2">
            {tenant.status !== 'suspended' && (
              <button onClick={() => action('suspend', 'Tenant suspended')} disabled={actioning}
                className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100">
                <AlertTriangle className="w-4 h-4" /> Suspend access
              </button>
            )}
            {tenant.status !== 'active' && (
              <button onClick={() => action('activate', 'Tenant activated')} disabled={actioning}
                className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100">
                <CheckCircle2 className="w-4 h-4" /> Activate
              </button>
            )}
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={extendDays}
                onChange={(e) => setExtendDays(parseInt(e.target.value) || 1)}
                min={1} max={365}
                className="w-16 px-2 py-1.5 text-sm border border-slate-200 rounded-md"
              />
              <button onClick={() => action('extend-trial', 'Trial extended', { days: extendDays })} disabled={actioning}
                className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100">
                <Plus className="w-4 h-4" /> Extend trial
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const StatMini = ({ label, value, icon: Icon }) => (
  <div className="bg-white rounded-xl border border-slate-200 p-4">
    <div className="flex items-center justify-between">
      <div>
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</div>
        <div className="text-xl font-bold text-slate-900 mt-0.5">{value}</div>
      </div>
      <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
        <Icon className="w-4 h-4" />
      </div>
    </div>
  </div>
);

const Row = ({ icon: Icon, label, value }) => (
  <div className="flex items-start gap-3">
    <Icon className="w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0" />
    <div className="min-w-0">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-sm text-slate-900 font-medium truncate">{value}</div>
    </div>
  </div>
);

export default OwnerTenantDetail;
