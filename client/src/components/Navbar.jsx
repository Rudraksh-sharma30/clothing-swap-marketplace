import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Avatar } from './ui.jsx';

const linkCls = ({ isActive }) =>
  `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive ? 'bg-brand-50 text-brand-800' : 'text-gray-700 hover:bg-gray-100'}`;

export default function Navbar() {
  const { user, isAdmin, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  // Close the mobile menu on navigation.
  useEffect(() => setOpen(false), [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const links = (
    <>
      <NavLink to="/" end className={linkCls}>
        Browse
      </NavLink>
      {user && (
        <NavLink to="/dashboard" className={linkCls}>
          Dashboard
        </NavLink>
      )}
      {isAdmin && (
        <NavLink to="/admin" className={linkCls}>
          Admin
        </NavLink>
      )}
    </>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/95 backdrop-blur">
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6" aria-label="Main">
        <Link to="/" className="flex items-center gap-2 text-lg font-bold text-brand-800">
          <span aria-hidden="true" className="text-2xl">♻️</span>
          <span>SwapMarket</span>
        </Link>

        {/* Desktop */}
        <div className="hidden items-center gap-1 md:flex">{links}</div>
        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <>
              <Link to="/dashboard/listings/new" className="btn-primary">
                + List an item
              </Link>
              <div className="flex items-center gap-2">
                <Avatar name={user.name} size="h-8 w-8 text-xs" />
                <span className="max-w-32 truncate text-sm font-medium text-gray-800">{user.name}</span>
              </div>
              <button onClick={handleLogout} className="btn-ghost">
                Log out
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-ghost">
                Log in
              </Link>
              <Link to="/register" className="btn-primary">
                Sign up
              </Link>
            </>
          )}
        </div>

        {/* Mobile toggle */}
        <button
          className="btn-ghost px-2 md:hidden"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label="Toggle menu"
        >
          <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </nav>

      {open && (
        <div id="mobile-menu" className="border-t border-gray-200 bg-white px-4 pb-4 pt-2 md:hidden">
          <div className="flex flex-col gap-1">{links}</div>
          <div className="mt-3 border-t border-gray-100 pt-3">
            {user ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 px-1">
                  <Avatar name={user.name} size="h-8 w-8 text-xs" />
                  <span className="truncate text-sm font-medium">{user.name}</span>
                </div>
                <Link to="/dashboard/listings/new" className="btn-primary">
                  + List an item
                </Link>
                <button onClick={handleLogout} className="btn-secondary">
                  Log out
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link to="/login" className="btn-secondary">
                  Log in
                </Link>
                <Link to="/register" className="btn-primary">
                  Sign up
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
