import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const navLink = (to, label) => {
    const active = location.pathname === to || (to !== '/' && location.pathname.startsWith(to));
    return (
      <Link
        to={to}
        className={`px-3 py-1.5 text-sm font-bold uppercase tracking-wide transition-colors border-b-3 ${
          active
            ? 'border-[#22D3EE] text-[#22D3EE]'
            : 'border-transparent text-[#F8FAFC] hover:text-[#22D3EE]'
        }`}
      >
        {label}
      </Link>
    );
  };

  return (
    <header className="sticky top-0 z-40 border-b-2 border-[#111216] bg-[#991B1B]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 group">
          <span className="px-2 py-0.5 rounded bg-[#22D3EE] text-[#111216] font-display text-lg border-2 border-[#111216] shadow-[2px_2px_0px_#111216]">
            IPL
          </span>
          <span className="font-display text-2xl text-[#F8FAFC] group-hover:text-[#22D3EE] transition-colors">
            ALL-TIME AUCTION
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-4 h-full">
          {navLink('/', 'Arena')}
          {navLink('/host', 'Host Console')}
          {navLink('/players', 'Player Almanac')}
        </nav>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <Link
                to="/auth"
                className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#EEF0F4] border-2 border-[#111216] hover:border-[#22D3EE] text-xs font-bold text-[#111216]"
              >
                <User className="w-3.5 h-3.5 text-[#991B1B]" />
                <span>{user.username}</span>
                {user.role === 'admin' && (
                  <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#22D3EE] text-[#111216] border border-[#111216] font-bold">
                    Admin
                  </span>
                )}
              </Link>
              <button
                onClick={() => {
                  logout();
                  navigate('/');
                }}
                className="p-1.5 rounded-md text-[#F8FAFC] hover:text-[#22D3EE] hover:bg-[#7F1D1D] transition-colors cursor-pointer"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          ) : (
            <Link
              to="/auth"
              className="console-arcade-yellow px-4 py-1.5 text-xs"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>

      <div className="md:hidden border-t-2 border-[#111216] px-4 py-1.5 flex justify-around bg-[#7F1D1D]">
        {navLink('/', 'Arena')}
        {navLink('/host', 'Host')}
        {navLink('/players', 'Almanac')}
      </div>
    </header>
  );
}
