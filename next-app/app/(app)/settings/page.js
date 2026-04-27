'use client';
import { useState, useEffect } from 'react';
import { Save, Building, Receipt, DollarSign, Settings as SettingsIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import LoadingSpinner from '@/components/LoadingSpinner';

const SettingsPage = () => {
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const res = await api.get('/settings');
      setSettings(res.data || {});
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchSettings(); }, []);

  const update = (key, value) => {
    setSettings({ ...settings, [key]: value });
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      await api.put('/settings', settings);
      toast.success('Settings saved successfully');
    } catch (err) {
      toast.error('Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner />;

  const sections = [
    {
      title: 'Company Information',
      icon: <Building className="w-5 h-5 text-indigo-600" />,
      fields: [
        { key: 'company_name', label: 'Company Name', type: 'text', placeholder: 'Your Business Name' },
        { key: 'company_address', label: 'Address', type: 'text', placeholder: '123 Business Street' },
        { key: 'company_phone', label: 'Phone', type: 'text', placeholder: '+880-1XXX-XXXXXX' },
        { key: 'company_email', label: 'Email', type: 'email', placeholder: 'info@yourbusiness.com' },
      ]
    },
    {
      title: 'Tax Settings',
      icon: <Receipt className="w-5 h-5 text-green-600" />,
      fields: [
        { key: 'vat_percentage', label: 'VAT Percentage (%)', type: 'number', placeholder: '5' },
        { key: 'vat_registration', label: 'VAT Registration Number', type: 'text', placeholder: 'VAT-XXXXX' },
      ]
    },
    {
      title: 'Currency Settings',
      icon: <DollarSign className="w-5 h-5 text-amber-600" />,
      fields: [
        { key: 'currency_symbol', label: 'Currency Symbol', type: 'text', placeholder: '৳' },
        { key: 'currency_name', label: 'Currency Name', type: 'text', placeholder: 'BDT' },
      ]
    },
    {
      title: 'POS Settings',
      icon: <SettingsIcon className="w-5 h-5 text-purple-600" />,
      fields: [
        { key: 'default_payment_method', label: 'Default Payment Method', type: 'select', options: ['cash', 'bank', 'bkash'] },
        { key: 'invoice_prefix', label: 'Invoice Prefix', type: 'text', placeholder: 'INV' },
        { key: 'low_stock_threshold', label: 'Default Low Stock Threshold', type: 'number', placeholder: '10' },
      ]
    }
  ];

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
        <button onClick={handleSave} disabled={saving} className="btn-primary flex items-center gap-2">
          <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save All Settings'}
        </button>
      </div>

      <div className="space-y-6">
        {sections.map(section => (
          <div key={section.title} className="card">
            <div className="flex items-center gap-3 mb-6 pb-4 border-b border-gray-100">
              {section.icon}
              <h2 className="text-lg font-semibold text-gray-900">{section.title}</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {section.fields.map(field => (
                <div key={field.key}>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{field.label}</label>
                  {field.type === 'select' ? (
                    <select
                      value={settings[field.key] || ''}
                      onChange={(e) => update(field.key, e.target.value)}
                      className="input"
                    >
                      {field.options.map(opt => (
                        <option key={opt} value={opt}>{opt.charAt(0).toUpperCase() + opt.slice(1)}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={field.type}
                      value={settings[field.key] || ''}
                      onChange={(e) => update(field.key, e.target.value)}
                      placeholder={field.placeholder}
                      className="input"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Default Login Credentials Info */}
      <div className="card mt-6 bg-blue-50 border-blue-200">
        <h3 className="text-sm font-semibold text-blue-800 mb-2">Default Login Credentials</h3>
        <p className="text-sm text-blue-700">Username: <code className="bg-blue-100 px-1 rounded">admin</code> | Password: <code className="bg-blue-100 px-1 rounded">admin123</code></p>
        <p className="text-xs text-blue-600 mt-1">Change your password from the profile menu for security.</p>
      </div>
    </div>
  );
};

export default SettingsPage;
