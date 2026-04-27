import { useState } from 'react';
import { NavLink, Outlet, useLocation, Navigate } from 'react-router-dom';
import { useOwnerAuth } from './OwnerAuthContext';
import {
  LayoutDashboard,
  Building2,
  Ticket,
  CreditCard,
  Mail,
  FileClock,
  LogOut,
  Crown,
  Menu,
  X,
  ChevronLeft,
} from 'lucide-react';

const navItems = [
  { path: '/owner', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { path: '/owner/tenants', label: 'Tenants', icon: Building2 },
  { path: '/owner/coupons', label: 'Coupons', icon: Ticket },
  { path: '/owner/gateways', label: 'Payment Gateways', icon: CreditCard },
  { path: '/owner/settings', label: 'Platform Settings', icon: Mail },
  { path: '/owner/audit-log', label: 'Audit Log', icon: FileClock },
];

const getPageTitle = (pathname) => {
  const hit = navItems.find((i) => i.end ? pathname === i.path : pathname.startsWith(i.path));
  return hit ? hit.label : 'Owner Panel';
};

const OwnerLayout = () => {
  const { admin, loading, logout } = useOwnerAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="animate-pulse text-slate-500">Loading owner panel…</div>
      </div>
    );
  }
  if (!admin) return <Navigate to="/owner/login" replace />;

  const pageTitle = getPageTitle(location.pathname);

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Sidebar */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-50 flex flex-col
          bg-gradient-to-b from-slate-950 via-slate-900 to-indigo-950
          transition-all duration-300 ease-in-out
          ${collapsed ? 'w-20' : 'w-64'}
          ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
          lg:translate-x-0 lg:static lg:z-auto
        `}
      >
        <div className="flex items-center justify-between h-16 px-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 shadow-lg shadow-orange-500/30">
              <Crown className="w-5 h-5 text-white" />
            </div>
            {!collapsed && (
              <div>
                <div className="text-sm font-bold text-white leading-tight">EasyPOS</div>
                <div className="text-[10px] uppercase tracking-wider text-amber-400 font-semibold">Owner Panel</div>
              </div>
            )}
          </div>
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:flex items-center justify-center w-7 h-7 rounded-md text-white/60 hover:text-white hover:bg-white/10"
          >
            <ChevronLeft className={`w-4 h-4 transition-transform ${collapsed ? 'rotate-180' : ''}`} />
          </button>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-white/60 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) => `
                  group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition
                  ${isActive ? 'bg-white/15 text-white shadow-sm' : 'text-slate-300 hover:bg-white/10 hover:text-white'}
                  ${collapsed ? 'justify-center' : ''}
                `}
                title={collapsed ? item.label : undefined}
              >
                <Icon className="w-5 h-5 flex-shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        {!collapsed && (
          <div className="p-4 border-t border-white/10">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-sm font-bold text-white">
                {admin?.full_name?.charAt(0) || admin?.username?.charAt(0) || 'O'}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white truncate">{admin?.full_name || admin?.username}</p>
                <p className="text-xs text-amber-400 truncate">{admin?.is_super ? 'Super Admin' : 'Admin'}</p>
              </div>
              <button onClick={logout} title="Log out" className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-white/10">
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </aside>

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="flex items-center justify-between h-16 px-4 sm:px-6 bg-white border-b border-slate-200 shadow-sm flex-shrink-0">
          <div className="flex items-center gap-4">
            <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 -ml-2 text-slate-500 hover:bg-slate-100 rounded-lg">
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-xl font-semibold text-slate-900">{pageTitle}</h1>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-full">
            <Crown className="w-3.5 h-3.5" />
            Platform Owner
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default OwnerLayout;
