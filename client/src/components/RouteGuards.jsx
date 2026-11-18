/** Route guards: redirect anonymous users to /login, non-admins away from /admin. */
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { PageLoader } from './ui.jsx';

export function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader label="Checking your session…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}

export function AdminRoute() {
  const { user, loading, isAdmin } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader label="Checking your session…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!isAdmin) return <Navigate to="/" replace />;
  return <Outlet />;
}

/**
 * Login/Register: once a user is signed in (already, or just now via the form) send them on.
 * This guard is the single place that performs the post-login redirect, so the pages
 * themselves never navigate and there is no race between two redirects.
 */
export function GuestOnlyRoute() {
  const { user, loading, isAdmin } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader />;
  if (user) {
    const fallback = isAdmin ? '/admin' : location.pathname === '/register' ? '/dashboard' : '/';
    return <Navigate to={location.state?.from || fallback} replace />;
  }
  return <Outlet />;
}
