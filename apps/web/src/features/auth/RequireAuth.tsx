import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { LoadingState } from '@/components/ui';
import { useAuth } from '@/stores/auth';

export const RequireAuth = () => {
  const status = useAuth((s) => s.status);
  const location = useLocation();
  if (status === 'loading') return <LoadingState className="h-full" label="Restoring session…" />;
  if (status === 'anonymous') return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  return <Outlet />;
};
