import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Gavel, LogOut, User } from 'lucide-react';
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
        className={`px-3 py-1.5 text-sm font-display font-bold uppercase tracking-wider transition-colors border-b-2 ${
          active
            ? 'border-[#F59E0B] text-[#FBBF24]'
            : 'border-transparent text-slate-300 hover:text-white'
        }`}
      >
        {label}
      </Link>
    );
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#07090F]/85 backdrop-blur-md">
      {/* Top Broadcast Auction Ticker */}
      <div className="bg-[#0B101E] border-b border-slate-800/80 py-1 overflow-hidden text-[11px] font-mono">
        <div className="ticker-track flex items-center gap-8 text-slate-300">
          {[1, 2].map((dup) => (
            <div key={dup} className="flex items-center gap-8 shrink-0">
              <span className="text-[#FBBF24] font-bold flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#E11D48] animate-pulse" />
                LIVE AUCTION ARENA
              </span>
              <span>8 FRANCHISE OWNERS · ₹100 CR PURSE</span>
              <span className="text-[#22D3EE]">1,150+ PLAYERS (2000–PRESENT)</span>
              <span>SQUAD CAP: 16 · PLAYING XI: 11</span>
              <span className="text-[#F59E0B]">REAL-TIME GAVEL · ANTI-SNIPE +5S</span>
              <span>AUTOMATED TEAM RATING ENGINE</span>
            </div>
          ))}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="w-8 h-8 rounded-md bg-gradient-to-br from-[#FBBF24] to-[#D97706] text-[#07090F] flex items-center justify-center shadow-[0_0_14px_rgba(245,158,11,0.45)]">
            <Gavel className="w-4 h-4" />
          </div>
          <div className="leading-none">
            <div className="font-display font-bold text-xl text-white group-hover:text-[#FBBF24] transition-colors">
              ALL-TIME IPL AUCTION
            </div>
            <div className="text-[10px] font-mono text-[#22D3EE] tracking-widest uppercase">
              Multiplayer Bidding Arena
            </div>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-4 h-full">
          {navLink('/', 'Auction Arena')}
          {navLink('/host', 'Host Deck')}
          {navLink('/players', 'Player Vault')}
        </nav>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <Link
                to="/auth"
                className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#0F172A] border border-slate-700 hover:border-[#F59E0B] text-xs font-semibold text-slate-100"
              >
                <User className="w-3.5 h-3.5 text-[#22D3EE]" />
                <span>{user.username}</span>
                {user.role === 'admin' && (
                  <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#F59E0B] text-[#07090F] font-bold">
                    Admin
                  </span>
                )}
              </Link>
              <button
                onClick={() => {
                  logout();
                  navigate('/');
                }}
                className="p-1.5 rounded-md text-slate-400 hover:text-[#F43F5E] hover:bg-slate-800/80 transition-colors cursor-pointer"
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

      <div className="md:hidden border-t border-slate-800 px-4 py-1.5 flex justify-around bg-[#0B101E]">
        {navLink('/', 'Arena')}
        {navLink('/host', 'Host')}
        {navLink('/players', 'Vault')}
      </div>
    </header>
  );
}
