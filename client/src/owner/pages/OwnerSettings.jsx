import { useEffect, useState } from 'react';
import { Settings as SettingsIcon, Loader2, Mail } from 'lucide-react';
import toast from 'react-hot-toast';
import ownerApi from '../ownerApi';

const FIELDS = [
  { key: 'smtp_host', label: 'SMTP Host', type: 'text', placeholder: 'smtp.gmail.com' },
  { key: 'smtp_port', label: 'SMTP Port', type: 'number', placeholder: '587' },
  { key: 'smtp_user', label: 'SMTP Username', type: 'text', placeholder: 'you@example.com' },
  { key: 'smtp_password', label: 'SMTP Password', type: 'password', placeholder: '••••••••' },
  { key: 'smtp_from_email', label: 'From Email', type: 'email', placeholder: 'noreply@easypos.app' },
  { key: 'smtp_from_name', label: 'From Name', type: 'text', placeholder: 'EasyPOS' },
  { key: 'smtp_secure', label: 'Use TLS/SSL (true/false)', type: 'text', placeholder: 'true' },
];

export default function OwnerSettings() {
  const [values, setValues] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testTo, setTestTo] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await ownerApi.get('/settings');
      setValues(data.settings || data || {});
    } catch {
      toast.error('Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...values };
      // Don't overwrite masked password
      if (payload.smtp_password === '********') delete payload.smtp_password;
      await ownerApi.put('/settings', payload);
      toast.success('Settings saved');
      load();
    } catch (e) {
      toast.error(e.response?.data?.error || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const sendTest = async () => {
    if (!testTo) return toast.error('Enter a recipient email');
    setTesting(true);
    try {
      await ownerApi.post('/settings/test-email', { to: testTo });
      toast.success(`Test email sent to ${testTo}`);
    } catch (e) {
      toast.error(e.response?.data?.error || 'Test failed');
    } finally {
      setTesting(false);
    }
  };

  if (loading) return <div className="p-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>;

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <SettingsIcon className="w-6 h-6 text-slate-600" /> Platform Settings
        </h1>
        <p className="text-sm text-slate-500 mt-1">Configure email delivery for signups, receipts and alerts.</p>
      </div>

      <form onSubmit={save} className="bg-white rounded-xl shadow-sm border border-slate-200">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
          <Mail className="w-5 h-5 text-indigo-500" />
          <h2 className="font-semibold text-slate-900">SMTP Configuration</h2>
        </div>
        <div className="p-6 grid md:grid-cols-2 gap-4">
          {FIELDS.map((f) => (
            <div key={f.key} className={f.key === 'smtp_from_email' || f.key === 'smtp_from_name' ? '' : ''}>
              <label className="block text-sm font-medium text-slate-700 mb-1">{f.label}</label>
              <input
                type={f.type}
                value={values[f.key] || ''}
                onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
                placeholder={f.placeholder}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          ))}
        </div>
        <div className="px-6 py-4 border-t border-slate-100 flex justify-end">
          <button type="submit" disabled={saving}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg font-medium inline-flex items-center gap-2">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Settings
          </button>
        </div>
      </form>

      <div className="mt-6 bg-white rounded-xl shadow-sm border border-slate-200">
        <div className="px-6 py-4 border-b border-slate-100">
          <h2 className="font-semibold text-slate-900">Send Test Email</h2>
          <p className="text-xs text-slate-500 mt-1">Verify SMTP settings work end-to-end.</p>
        </div>
        <div className="p-6 flex gap-2">
          <input
            type="email"
            value={testTo}
            onChange={(e) => setTestTo(e.target.value)}
            placeholder="recipient@example.com"
            className="flex-1 px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
          />
          <button onClick={sendTest} disabled={testing}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white rounded-lg font-medium inline-flex items-center gap-2">
            {testing && <Loader2 className="w-4 h-4 animate-spin" />}
            Send Test
          </button>
        </div>
      </div>
    </div>
  );
}
