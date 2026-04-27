import { useEffect, useState } from 'react';
import { Building2, Clock, CheckCircle2, AlertTriangle, Ban, Ticket, DollarSign, TrendingUp } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from 'recharts';
import ownerApi from '../ownerApi';

const StatCard = ({ label, value, sub, icon: Icon, color }) => (
  <div className={`rounded-2xl p-5 border bg-gradient-to-br ${color}`}>
    <div className="flex items-start justify-between">
      <div>
        <div className="text-xs font-semibold uppercase tracking-wider opacity-80">{label}</div>
        <div className="text-3xl font-bold mt-1">{value}</div>
        {sub && <div className="text-xs opacity-75 mt-1">{sub}</div>}
      </div>
      <div className="w-10 h-10 rounded-lg bg-white/40 flex items-center justify-center">
        <Icon className="w-5 h-5" />
      </div>
    </div>
  </div>
);

const OwnerDashboard = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    ownerApi.get('/dashboard')
      .then((r) => setData(r.data))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-8 text-slate-500">Loading…</div>;
  if (!data) return <div className="p-8 text-red-600">Failed to load dashboard.</div>;

  const chart = (data.signups_last_30_days || []).map((d) => ({ ...d, label: d.day.slice(5) }));

  return (
    <div className="space-y-6 max-w-7xl">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Platform Overview</h2>
        <p className="text-slate-500 text-sm mt-1">Monitor tenant growth, revenue, and subscriptions.</p>
      </div>

      {/* Primary stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Monthly Recurring Revenue"
          value={`$${Number(data.mrr).toLocaleString('en-US', { minimumFractionDigits: 2 })}`}
          sub="Active paid subscriptions"
          icon={DollarSign}
          color="from-emerald-50 to-emerald-100 border-emerald-200 text-emerald-900"
        />
        <StatCard
          label="Total Tenants"
          value={data.total_tenants}
          sub={`${data.active_tenants} active · ${data.trial_tenants} trial`}
          icon={Building2}
          color="from-indigo-50 to-indigo-100 border-indigo-200 text-indigo-900"
        />
        <StatCard
          label="Active Subscriptions"
          value={data.active_tenants}
          sub="On paid plans"
          icon={CheckCircle2}
          color="from-sky-50 to-sky-100 border-sky-200 text-sky-900"
        />
        <StatCard
          label="On Trial"
          value={data.trial_tenants}
          sub="Free trial period"
          icon={Clock}
          color="from-amber-50 to-amber-100 border-amber-200 text-amber-900"
        />
      </div>

      {/* Secondary stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Suspended" value={data.suspended_tenants} sub="Access blocked" icon={AlertTriangle} color="from-rose-50 to-rose-100 border-rose-200 text-rose-900" />
        <StatCard label="Canceled" value={data.canceled_tenants} sub="Closed accounts" icon={Ban} color="from-slate-50 to-slate-100 border-slate-200 text-slate-900" />
        <StatCard label="Active Coupons" value={data.active_coupons} sub="Currently redeemable" icon={Ticket} color="from-purple-50 to-purple-100 border-purple-200 text-purple-900" />
      </div>

      {/* Signups chart */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-indigo-500" />
              Signups (last 30 days)
            </h3>
            <p className="text-sm text-slate-500">New tenant registrations per day</p>
          </div>
        </div>
        <div className="h-64">
          {chart.length === 0 ? (
            <div className="h-full flex items-center justify-center text-slate-400">No signups in the last 30 days</div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chart}>
                <defs>
                  <linearGradient id="signupFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6366f1" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" stroke="#64748b" fontSize={12} />
                <YAxis stroke="#64748b" fontSize={12} allowDecimals={false} />
                <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0' }} />
                <Area type="monotone" dataKey="count" stroke="#6366f1" strokeWidth={2} fill="url(#signupFill)" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
};

export default OwnerDashboard;
