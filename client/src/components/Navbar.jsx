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
            ? 'border-[#FFE600] text-[#FFE600]'
            : 'border-transparent text-[#DDD6FE] hover:text-[#FFE600]'
        }`}
      >
        {label}
      </Link>
    );
  };

  return (
    <header className="sticky top-0 z-40 border-b-2 border-[#05020A] bg-[#231042]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 group">
          <span className="px-2 py-0.5 rounded bg-[#FFE600] text-[#0E071B] font-display text-lg border-2 border-[#05020A] shadow-[2px_2px_0px_#05020A]">
            IPL
          </span>
          <span className="font-display text-2xl text-[#FAF5FF] group-hover:text-[#FFE600] transition-colors">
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
                className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#0E071B] border-2 border-[#5B21B6] hover:border-[#FFE600] text-xs font-semibold text-[#FAF5FF]"
              >
                <User className="w-3.5 h-3.5 text-[#FFE600]" />
                <span>{user.username}</span>
                {user.role === 'admin' && (
                  <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#FFE600] text-[#0E071B] font-bold">
                    Admin
                  </span>
                )}
              </Link>
              <button
                onClick={() => {
                  logout();
                  navigate('/');
                }}
                className="p-1.5 rounded-md text-[#C4B5FD] hover:text-[#FF3B5C] hover:bg-[#0E071B] transition-colors cursor-pointer"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          ) : (
            <Link
              to="/auth"
              className="comic-btn px-4 py-1.5 rounded-md bg-[#FFE600] hover:bg-[#FEF08A] text-[#0E071B] font-bold text-xs uppercase tracking-wide"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>

      <div className="md:hidden border-t-2 border-[#05020A] px-4 py-1.5 flex justify-around bg-[#180B30]">
        {navLink('/', 'Arena')}
        {navLink('/host', 'Host')}
        {navLink('/players', 'Almanac')}
      </div>
    </header>
  );
}
