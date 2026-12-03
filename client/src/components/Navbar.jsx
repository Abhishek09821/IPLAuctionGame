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
        className={`px-3 py-1.5 text-sm font-medium transition-colors border-b-2 ${
          active
            ? 'border-[#166534] text-[#14532D]'
            : 'border-transparent text-[#526071] hover:text-[#14213D]'
        }`}
      >
        {label}
      </Link>
    );
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#DCDFD8] bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 group">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#166534]" />
          <span className="font-display font-bold text-xl text-[#14213D] tracking-tight">
            All-Time IPL Auction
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
                className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#F7F8F5] border border-[#DCDFD8] hover:border-[#B8BEB2] text-xs font-medium text-[#14213D]"
              >
                <User className="w-3.5 h-3.5 text-[#166534]" />
                <span>{user.username}</span>
                {user.role === 'admin' && (
                  <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#14213D] text-white">
                    Admin
                  </span>
                )}
              </Link>
              <button
                onClick={() => {
                  logout();
                  navigate('/');
                }}
                className="p-1.5 rounded-md text-[#526071] hover:text-[#991B1B] hover:bg-[#F7F8F5] transition-colors cursor-pointer"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          ) : (
            <Link
              to="/auth"
              className="px-4 py-1.5 rounded-md bg-[#166534] hover:bg-[#14532D] text-white font-medium text-xs transition-colors"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>

      <div className="md:hidden border-t border-[#DCDFD8] px-4 py-1.5 flex justify-around bg-[#FAFBF9]">
        {navLink('/', 'Arena')}
        {navLink('/host', 'Host')}
        {navLink('/players', 'Almanac')}
      </div>
    </header>
  );
}
