import ProtectedRoute from '@/components/ProtectedRoute';

export default function AppLayout({ children }) {
  return <ProtectedRoute>{children}</ProtectedRoute>;
}
