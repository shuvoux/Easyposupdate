import { OwnerAuthProvider } from '@/components/OwnerAuthContext';

export default function Layout({ children }) {
  return <OwnerAuthProvider>{children}</OwnerAuthProvider>;
}
