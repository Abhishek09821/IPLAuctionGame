import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Gavel, LogOut, User, Menu, X, Home, Database, PlusCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isAdmin = user?.role === 'admin';
  const navItems = [
    { to: '/', label: 'Home & Rooms', icon: Home },
    ...(isAdmin ? [{ to: '/host', label: 'Host Console', icon: PlusCircle }] : []),
    { to: '/players', label: 'Player Database', icon: Database },
  ];

  const isActive = (to) => location.pathname === to || (to !== '/' && location.pathname.startsWith(to));

  return (
    <header className="sticky top-0 z-40 bg-[#166534] text-white border-b-[3px] border-[#111827] shadow-[0_3px_0_#111827]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-3 group shrink-0">
          <div className="w-10 h-10 rounded-xl bg-[#FACC15] text-[#111827] border-2 border-[#111827] shadow-[2px_2px_0_#111827] flex items-center justify-center transition-transform group-hover:-rotate-6">
            <Gavel className="w-5 h-5" />
          </div>
          <div className="leading-none">
            <div className="font-comic text-2xl sm:text-3xl text-[#FACC15] tracking-wider drop-shadow-[1px_1px_0_#111827]">
              IPL AUCTION GAME
            </div>
            <div className="text-[11px] font-semibold text-emerald-100">
              All-Time Cricket Draft Arena
            </div>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-2">
          {navItems.map(({ to, label, icon: Icon }) => {
            const active = isActive(to);
            return (
              <Link
                key={to}
                to={to}
                className={`px-3.5 py-2 rounded-xl text-xs font-display font-bold uppercase tracking-wide flex items-center gap-1.5 border-2 transition-all ${
                  active
                    ? 'bg-[#FACC15] text-[#111827] border-[#111827] shadow-[2px_2px_0_#111827]'
                    : 'bg-transparent text-emerald-50 border-transparent hover:bg-[#15803D] hover:border-[#111827]/40'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <Link
                to="/auth"
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white text-[#111827] border-2 border-[#111827] shadow-[2px_2px_0_#111827] text-xs font-bold hover:bg-[#FEF9C3]"
              >
                <User className="w-3.5 h-3.5 text-[#166534]" />
                <span className="max-w-[96px] truncate">{user.username}</span>
                {user.role === 'admin' && (
                  <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#B91C1C] text-white font-bold">
                    Admin
                  </span>
                )}
              </Link>
              <button
                onClick={() => {
                  logout();
                  navigate('/');
                }}
                className="p-2 rounded-xl bg-[#B91C1C] text-white border-2 border-[#111827] shadow-[2px_2px_0_#111827] hover:brightness-110 cursor-pointer"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          ) : (
            <Link to="/auth" className="comic-btn-gold px-4 py-2 text-xs">
              Sign In
            </Link>
          )}

          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 rounded-xl bg-[#15803D] border-2 border-[#111827] text-white cursor-pointer"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t-2 border-[#111827] bg-[#14532D] px-4 py-3 space-y-1.5">
          {navItems.map(({ to, label, icon: Icon }) => {
            const active = isActive(to);
            return (
              <Link
                key={to}
                to={to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-display font-bold uppercase border-2 ${
                  active
                    ? 'bg-[#FACC15] text-[#111827] border-[#111827]'
                    : 'text-white border-transparent hover:bg-[#166534]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </Link>
            );
          })}
        </div>
      )}
    </header>
  );
}
