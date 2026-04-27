import { OwnerAuthProvider } from '@/components/OwnerAuthContext';
import OwnerLayout from '@/components/OwnerLayout';

export default function Layout({ children }) {
  return (
    <OwnerAuthProvider>
      <OwnerLayout>{children}</OwnerLayout>
    </OwnerAuthProvider>
  );
}
