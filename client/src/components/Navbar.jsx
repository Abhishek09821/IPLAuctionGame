import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Trophy, Users, Database, Gavel, LogOut, UserCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const navLink = (to, label, Icon) => {
    const active = location.pathname === to || (to !== '/' && location.pathname.startsWith(to));
    return (
      <Link
        to={to}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
          active
            ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
            : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
        }`}
      >
        <Icon className="w-4 h-4" />
        <span>{label}</span>
      </Link>
    );
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/90 bg-[#080c14]/95 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400">
            <Gavel className="w-4 h-4" />
          </div>
          <div className="leading-tight">
            <div className="font-display font-bold text-lg tracking-wide text-white group-hover:text-amber-400 transition-colors">
              ALL-TIME IPL AUCTION
            </div>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-1">
          {navLink('/', 'Arena', Trophy)}
          {navLink('/host', 'Host Console', Users)}
          {navLink('/players', 'Player Database', Database)}
        </nav>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <Link
                to="/auth"
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-sm"
              >
                <UserCircle className="w-4 h-4 text-amber-400" />
                <span className="font-medium text-slate-200">{user.username}</span>
                {user.role === 'admin' && (
                  <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    Admin
                  </span>
                )}
              </Link>
              <button
                onClick={() => {
                  logout();
                  navigate('/');
                }}
                className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800/70 transition-colors"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          ) : (
            <Link
              to="/auth"
              className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>

      {/* Mobile bottom nav strip */}
      <div className="md:hidden border-t border-slate-800/80 px-3 py-1.5 flex justify-around bg-[#0b101b]">
        {navLink('/', 'Arena', Trophy)}
        {navLink('/host', 'Host', Users)}
        {navLink('/players', 'Players', Database)}
      </div>
    </header>
  );
}

