'use client';
import { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, UserCheck, UserX } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import Modal from '@/components/Modal';
import DeleteConfirmModal from '@/components/DeleteConfirmModal';
import LoadingSpinner from '@/components/LoadingSpinner';

const EmployeesPage = () => {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [selected, setSelected] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '', email: '', phone: '', role: 'Cashier', salary: '', join_date: '', is_active: 1
  });

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      const res = await api.get('/employees');
      setEmployees(res.data.data || res.data.employees || (Array.isArray(res.data) ? res.data : []));
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchEmployees(); }, []);

  const openAdd = () => {
    setSelected(null);
    setForm({ name: '', email: '', phone: '', role: 'Cashier', salary: '', join_date: new Date().toISOString().split('T')[0], is_active: 1 });
    setShowModal(true);
  };

  const openEdit = (emp) => {
    setSelected(emp);
    setForm({
      name: emp.name, email: emp.email || '', phone: emp.phone || '',
      role: emp.role || 'Cashier', salary: emp.salary || '',
      join_date: emp.join_date || '', is_active: emp.is_active ?? 1
    });
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) { toast.error('Name is required'); return; }
    try {
      setSaving(true);
      const data = { ...form, salary: Number(form.salary) || 0 };
      if (selected) {
        await api.put(`/employees/${selected.id}`, data);
        toast.success('Employee updated');
      } else {
        await api.post('/employees', data);
        toast.success('Employee added');
      }
      setShowModal(false);
      fetchEmployees();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    try {
      await api.delete(`/employees/${selected.id}`);
      toast.success('Employee deleted');
      setShowDelete(false);
      setSelected(null);
      fetchEmployees();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete');
    }
  };

  const toggleStatus = async (emp) => {
    try {
      await api.put(`/employees/${emp.id}`, { ...emp, is_active: emp.is_active ? 0 : 1 });
      toast.success(`Employee ${emp.is_active ? 'deactivated' : 'activated'}`);
      fetchEmployees();
    } catch (err) {
      toast.error('Failed to update status');
    }
  };

  const roles = ['Manager', 'Cashier', 'Sales', 'Stock', 'Other'];

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Employees</h1>
        <button onClick={openAdd} className="btn-primary mt-2 sm:mt-0 flex items-center gap-2">
          <Plus className="w-4 h-4" /> Add Employee
        </button>
      </div>

      <div className="card overflow-hidden">
        {loading ? <LoadingSpinner /> : employees.length === 0 ? (
          <div className="text-center py-12 text-gray-500">No employees found</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Name</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Email</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Phone</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Role</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Salary</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Join Date</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Status</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {employees.map(emp => (
                  <tr key={emp.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3 font-medium text-gray-900">{emp.name}</td>
                    <td className="px-4 py-3 text-gray-600">{emp.email || '-'}</td>
                    <td className="px-4 py-3 text-gray-600">{emp.phone || '-'}</td>
                    <td className="px-4 py-3"><span className="px-2 py-1 bg-indigo-50 text-indigo-700 rounded-full text-xs font-medium">{emp.role}</span></td>
                    <td className="px-4 py-3 text-right font-semibold">৳{Number(emp.salary || 0).toLocaleString()}</td>
                    <td className="px-4 py-3 text-gray-500 text-sm">{emp.join_date || '-'}</td>
                    <td className="px-4 py-3 text-center">
                      <button onClick={() => toggleStatus(emp)} title={emp.is_active ? 'Deactivate' : 'Activate'}>
                        {emp.is_active ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded-full text-xs font-medium">
                            <UserCheck className="w-3 h-3" /> Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-1 bg-red-100 text-red-700 rounded-full text-xs font-medium">
                            <UserX className="w-3 h-3" /> Inactive
                          </span>
                        )}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button onClick={() => openEdit(emp)} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg"><Edit2 className="w-4 h-4" /></button>
                        <button onClick={() => { setSelected(emp); setShowDelete(true); }} className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={selected ? 'Edit Employee' : 'Add Employee'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Name *</label>
            <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input" required />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
              <input type="text" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="input" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="input">
                {roles.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Salary</label>
              <input type="number" min="0" value={form.salary} onChange={(e) => setForm({ ...form, salary: e.target.value })} className="input" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Join Date</label>
            <input type="date" value={form.join_date} onChange={(e) => setForm({ ...form, join_date: e.target.value })} className="input" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving...' : selected ? 'Update' : 'Add Employee'}</button>
          </div>
        </form>
      </Modal>

      <DeleteConfirmModal isOpen={showDelete} onClose={() => setShowDelete(false)} onConfirm={handleDelete} title="Delete Employee" message={`Are you sure you want to delete "${selected?.name}"?`} />
    </div>
  );
};

export default EmployeesPage;
