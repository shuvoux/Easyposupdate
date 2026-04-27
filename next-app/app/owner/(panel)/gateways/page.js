'use client';
import { useEffect, useState } from 'react';
import { CreditCard, Loader2, Check, X } from 'lucide-react';
import toast from 'react-hot-toast';
import ownerApi from '@/lib/ownerApi';

const DEFS = {
  stripe: {
    name: 'Stripe',
    currency: 'USD',
    fields: [
      { key: 'publishable_key', label: 'Publishable key', type: 'text' },
      { key: 'secret_key', label: 'Secret key', type: 'password' },
      { key: 'webhook_secret', label: 'Webhook signing secret', type: 'password' },
    ],
  },
  sslcommerz: {
    name: 'SSLCommerz',
    currency: 'BDT',
    fields: [
      { key: 'store_id', label: 'Store ID', type: 'text' },
      { key: 'store_password', label: 'Store password', type: 'password' },
      { key: 'sandbox', label: 'Sandbox mode (0 or 1)', type: 'text' },
    ],
  },
  bkash: {
    name: 'bKash',
    currency: 'BDT',
    fields: [
      { key: 'app_key', label: 'App key', type: 'text' },
      { key: 'app_secret', label: 'App secret', type: 'password' },
      { key: 'username', label: 'Username', type: 'text' },
      { key: 'password', label: 'Password', type: 'password' },
      { key: 'sandbox', label: 'Sandbox mode (0 or 1)', type: 'text' },
    ],
  },
};

export default function OwnerGatewaysPage() {
  const [gateways, setGateways] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState({});

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await ownerApi.get('/gateways');
      const map = {};
      (data.gateways || data || []).forEach((g) => {
        map[g.provider] = {
          id: g.id,
          is_active: !!g.is_active,
          credentials: typeof g.credentials === 'string' ? JSON.parse(g.credentials || '{}') : (g.credentials || {}),
        };
      });
      setGateways(map);
    } catch {
      toast.error('Failed to load gateways');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const updateField = (provider, key, val) => {
    setGateways((g) => ({
      ...g,
      [provider]: {
        ...(g[provider] || { is_active: false, credentials: {} }),
        credentials: { ...(g[provider]?.credentials || {}), [key]: val },
      },
    }));
  };

  const toggleActive = (provider) => {
    setGateways((g) => ({
      ...g,
      [provider]: { ...(g[provider] || { credentials: {} }), is_active: !g[provider]?.is_active },
    }));
  };

  const save = async (provider) => {
    setSaving((s) => ({ ...s, [provider]: true }));
    try {
      const g = gateways[provider] || { is_active: false, credentials: {} };
      await ownerApi.put(`/gateways/${provider}`, {
        provider,
        currency: DEFS[provider].currency,
        is_active: g.is_active ? 1 : 0,
        credentials: g.credentials,
      });
      toast.success(`${DEFS[provider].name} saved`);
      load();
    } catch (e) {
      toast.error(e.response?.data?.error || 'Save failed');
    } finally {
      setSaving((s) => ({ ...s, [provider]: false }));
    }
  };

  if (loading) return <div className="p-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>;

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <CreditCard className="w-6 h-6 text-indigo-500" /> Payment Gateways
        </h1>
        <p className="text-sm text-slate-500 mt-1">Configure credentials for the processors that collect subscription payments.</p>
      </div>

      <div className="space-y-5">
        {Object.entries(DEFS).map(([provider, def]) => {
          const g = gateways[provider] || { is_active: false, credentials: {} };
          return (
            <div key={provider} className="bg-white rounded-xl shadow-sm border border-slate-200">
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold">
                    {def.name[0]}
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900">{def.name}</h3>
                    <p className="text-xs text-slate-500">{def.currency}</p>
                  </div>
                </div>
                <button
                  onClick={() => toggleActive(provider)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium ${
                    g.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {g.is_active ? <><Check className="w-3 h-3" /> Active</> : <><X className="w-3 h-3" /> Inactive</>}
                </button>
              </div>
              <div className="p-6 grid md:grid-cols-2 gap-4">
                {def.fields.map((f) => (
                  <div key={f.key}>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{f.label}</label>
                    <input
                      type={f.type}
                      value={g.credentials[f.key] || ''}
                      onChange={(e) => updateField(provider, f.key, e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                      placeholder={f.type === 'password' ? '••••••••' : ''}
                    />
                  </div>
                ))}
              </div>
              <div className="px-6 py-4 border-t border-slate-100 flex justify-end">
                <button
                  onClick={() => save(provider)}
                  disabled={saving[provider]}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg font-medium inline-flex items-center gap-2"
                >
                  {saving[provider] && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save {def.name}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
