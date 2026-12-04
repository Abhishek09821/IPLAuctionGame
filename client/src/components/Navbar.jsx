import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Gavel, LogOut, User, Menu, X, LayoutDashboard, Database, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { to: '/', label: 'Stadium', icon: Sparkles },
    { to: '/host', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/players', label: 'Players', icon: Database },
  ];

  const isActive = (to) => location.pathname === to || (to !== '/' && location.pathname.startsWith(to));

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#080F1C]/85 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-3 group shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#B8F36B] to-[#4DD6C8] text-[#080F1C] flex items-center justify-center shadow-[0_0_20px_rgba(184,243,107,0.3)] transition-transform duration-200 group-hover:scale-105">
            <Gavel className="w-4.5 h-4.5" />
          </div>
          <div className="leading-tight">
            <div className="font-display font-extrabold text-base sm:text-lg text-[#F4F7FC] tracking-tight flex items-center gap-2">
              MIDNIGHT STADIUM
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#4DD6C8]/15 text-[#4DD6C8] border border-[#4DD6C8]/30">
                <span className="w-1.5 h-1.5 rounded-full bg-[#4DD6C8] animate-pulse" />
                LIVE
              </span>
            </div>
            <div className="text-[11px] text-[#91A0B3] font-medium">
              Build Your All-Time XI
            </div>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-1 h-full">
          {navItems.map(({ to, label, icon: Icon }) => {
            const active = isActive(to);
            return (
              <Link
                key={to}
                to={to}
                className={`relative px-4 h-full flex items-center gap-2 text-sm font-semibold transition-colors ${
                  active ? 'text-[#B8F36B]' : 'text-[#91A0B3] hover:text-[#F4F7FC]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
                <span
                  className={`absolute bottom-0 left-3 right-3 h-0.5 rounded-full bg-gradient-to-r from-[#B8F36B] to-[#4DD6C8] transition-all duration-300 ${
                    active ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-0'
                  }`}
                />
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          {user ? (
            <>
              <Link
                to="/auth"
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#101C2C] border border-white/10 hover:border-[#4DD6C8]/50 text-xs font-semibold text-[#F4F7FC] transition-colors"
              >
                <User className="w-3.5 h-3.5 text-[#4DD6C8]" />
                <span className="max-w-[100px] truncate">{user.username}</span>
                {user.role === 'admin' && (
                  <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-[#E6BD70] text-[#080F1C] font-bold">
                    Admin
                  </span>
                )}
              </Link>
              <button
                onClick={() => {
                  logout();
                  navigate('/');
                }}
                className="p-2 rounded-xl text-[#91A0B3] hover:text-red-300 hover:bg-[#1B2A3D] transition-colors cursor-pointer"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          ) : (
            <Link to="/auth" className="ms-btn-primary px-4 py-2 text-xs">
              Sign In
            </Link>
          )}

          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 rounded-xl bg-[#101C2C] border border-white/10 text-[#F4F7FC] cursor-pointer"
            aria-label="Toggle navigation"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-white/10 bg-[#101C2C] px-4 py-3 space-y-1 ms-animate-fade-in">
          {navItems.map(({ to, label, icon: Icon }) => {
            const active = isActive(to);
            return (
              <Link
                key={to}
                to={to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#B8F36B]/15 text-[#B8F36B] border border-[#B8F36B]/30'
                    : 'text-[#91A0B3] hover:bg-[#1B2A3D] hover:text-[#F4F7FC]'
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
