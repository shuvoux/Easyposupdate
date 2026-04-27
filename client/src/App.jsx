import { Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import LoadingSpinner from './components/LoadingSpinner';
import LoginPage from './pages/LoginPage';

// Lazy load feature pages (to be created by other agents)
import { lazy, Suspense } from 'react';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const POSPage = lazy(() => import('./pages/POSPage'));
const ProductsPage = lazy(() => import('./pages/ProductsPage'));
const CategoriesPage = lazy(() => import('./pages/CategoriesPage'));
const BrandsPage = lazy(() => import('./pages/BrandsPage'));
const SuppliersPage = lazy(() => import('./pages/SuppliersPage'));
const SalesPage = lazy(() => import('./pages/SalesPage'));
const SaleDetailPage = lazy(() => import('./pages/SaleDetailPage'));
const PurchasesPage = lazy(() => import('./pages/PurchasesPage'));
const CustomersPage = lazy(() => import('./pages/CustomersPage'));
const ExpensesPage = lazy(() => import('./pages/ExpensesPage'));
const TransactionsPage = lazy(() => import('./pages/TransactionsPage'));
const EmployeesPage = lazy(() => import('./pages/EmployeesPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const RolesPage = lazy(() => import('./pages/RolesPage'));
const UserAccessPage = lazy(() => import('./pages/UserAccessPage'));

// Owner Panel
import { OwnerAuthProvider } from './owner/OwnerAuthContext';
import OwnerLayout from './owner/OwnerLayout';
const OwnerLogin = lazy(() => import('./owner/pages/OwnerLogin'));
const OwnerDashboard = lazy(() => import('./owner/pages/OwnerDashboard'));
const OwnerTenants = lazy(() => import('./owner/pages/OwnerTenants'));
const OwnerTenantDetail = lazy(() => import('./owner/pages/OwnerTenantDetail'));
const OwnerCoupons = lazy(() => import('./owner/pages/OwnerCoupons'));
const OwnerGateways = lazy(() => import('./owner/pages/OwnerGateways'));
const OwnerSettings = lazy(() => import('./owner/pages/OwnerSettings'));
const OwnerAuditLog = lazy(() => import('./owner/pages/OwnerAuditLog'));

// Protected route wrapper
const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <LoadingSpinner size="lg" text="Loading EasyPOS..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return children;
};

// Suspense fallback
const PageLoader = () => (
  <div className="flex items-center justify-center py-20">
    <LoadingSpinner text="Loading page..." />
  </div>
);

const AppRoutes = () => {
  return (
    <Routes>
      {/* Public route */}
      <Route path="/login" element={<LoginPage />} />

      {/* Protected routes */}
      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route
          path="/"
          element={
            <Suspense fallback={<PageLoader />}>
              <Dashboard />
            </Suspense>
          }
        />
        <Route
          path="/pos"
          element={
            <Suspense fallback={<PageLoader />}>
              <POSPage />
            </Suspense>
          }
        />
        <Route
          path="/products"
          element={
            <Suspense fallback={<PageLoader />}>
              <ProductsPage />
            </Suspense>
          }
        />
        <Route
          path="/categories"
          element={
            <Suspense fallback={<PageLoader />}>
              <CategoriesPage />
            </Suspense>
          }
        />
        <Route
          path="/brands"
          element={
            <Suspense fallback={<PageLoader />}>
              <BrandsPage />
            </Suspense>
          }
        />
        <Route
          path="/suppliers"
          element={
            <Suspense fallback={<PageLoader />}>
              <SuppliersPage />
            </Suspense>
          }
        />
        <Route
          path="/sales"
          element={
            <Suspense fallback={<PageLoader />}>
              <SalesPage />
            </Suspense>
          }
        />
        <Route
          path="/sales/:id"
          element={
            <Suspense fallback={<PageLoader />}>
              <SaleDetailPage />
            </Suspense>
          }
        />
        <Route
          path="/purchases"
          element={
            <Suspense fallback={<PageLoader />}>
              <PurchasesPage />
            </Suspense>
          }
        />
        <Route
          path="/customers"
          element={
            <Suspense fallback={<PageLoader />}>
              <CustomersPage />
            </Suspense>
          }
        />
        <Route
          path="/expenses"
          element={
            <Suspense fallback={<PageLoader />}>
              <ExpensesPage />
            </Suspense>
          }
        />
        <Route
          path="/transactions"
          element={
            <Suspense fallback={<PageLoader />}>
              <TransactionsPage />
            </Suspense>
          }
        />
        <Route
          path="/employees"
          element={
            <Suspense fallback={<PageLoader />}>
              <EmployeesPage />
            </Suspense>
          }
        />
        <Route
          path="/reports"
          element={
            <Suspense fallback={<PageLoader />}>
              <ReportsPage />
            </Suspense>
          }
        />
        <Route
          path="/settings"
          element={
            <Suspense fallback={<PageLoader />}>
              <SettingsPage />
            </Suspense>
          }
        />
        <Route
          path="/roles"
          element={
            <Suspense fallback={<PageLoader />}>
              <RolesPage />
            </Suspense>
          }
        />
        <Route
          path="/user-access"
          element={
            <Suspense fallback={<PageLoader />}>
              <UserAccessPage />
            </Suspense>
          }
        />
      </Route>

      {/* Owner Panel */}
      <Route path="/owner/login" element={<Suspense fallback={<PageLoader />}><OwnerLogin /></Suspense>} />
      <Route path="/owner" element={<OwnerLayout />}>
        <Route index element={<Suspense fallback={<PageLoader />}><OwnerDashboard /></Suspense>} />
        <Route path="tenants" element={<Suspense fallback={<PageLoader />}><OwnerTenants /></Suspense>} />
        <Route path="tenants/:id" element={<Suspense fallback={<PageLoader />}><OwnerTenantDetail /></Suspense>} />
        <Route path="coupons" element={<Suspense fallback={<PageLoader />}><OwnerCoupons /></Suspense>} />
        <Route path="gateways" element={<Suspense fallback={<PageLoader />}><OwnerGateways /></Suspense>} />
        <Route path="settings" element={<Suspense fallback={<PageLoader />}><OwnerSettings /></Suspense>} />
        <Route path="audit" element={<Suspense fallback={<PageLoader />}><OwnerAuditLog /></Suspense>} />
      </Route>

      {/* Catch-all redirect */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

const App = () => {
  return (
    <AuthProvider>
      <OwnerAuthProvider>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3000,
          style: {
            background: '#fff',
            color: '#1f2937',
            boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1), 0 4px 6px -4px rgba(0,0,0,0.1)',
            borderRadius: '12px',
            padding: '12px 16px',
            fontSize: '14px',
          },
          success: {
            iconTheme: {
              primary: '#059669',
              secondary: '#fff',
            },
          },
          error: {
            iconTheme: {
              primary: '#dc2626',
              secondary: '#fff',
            },
          },
        }}
      />
      <AppRoutes />
      </OwnerAuthProvider>
    </AuthProvider>
  );
};

export default App;
