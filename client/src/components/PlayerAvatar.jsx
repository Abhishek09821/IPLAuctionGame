import React from 'react';

const COUNTRY_COLORS = {
  India: 'from-sky-600/30 to-blue-900/60 border-sky-500/40 text-sky-300',
  Australia: 'from-amber-500/25 to-yellow-900/50 border-amber-400/40 text-amber-300',
  England: 'from-indigo-500/25 to-slate-900/60 border-indigo-400/40 text-indigo-300',
  'South Africa': 'from-emerald-600/25 to-green-950/60 border-emerald-500/40 text-emerald-300',
  'New Zealand': 'from-slate-600/30 to-zinc-950/80 border-slate-400/40 text-slate-200',
  'West Indies': 'from-rose-700/30 to-red-950/60 border-rose-500/40 text-rose-300',
  Pakistan: 'from-green-600/25 to-emerald-950/60 border-green-500/40 text-green-300',
  'Sri Lanka': 'from-blue-600/25 to-indigo-950/60 border-blue-500/40 text-blue-300',
  Afghanistan: 'from-cyan-600/25 to-slate-900/60 border-cyan-500/40 text-cyan-300',
  Bangladesh: 'from-teal-600/25 to-emerald-950/60 border-teal-500/40 text-teal-300',
};

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function PlayerAvatar({ player, size = 'md' }) {
  const sizeClasses = {
    sm: 'w-10 h-10 text-xs',
    md: 'w-14 h-14 text-sm',
    lg: 'w-24 h-24 text-2xl',
    xl: 'w-32 h-32 text-3xl',
  }[size] || 'w-14 h-14 text-sm';

  if (player?.image_url) {
    return (
      <img
        src={player.image_url}
        alt={player.name}
        className={`${sizeClasses} rounded-xl object-cover border border-slate-700 bg-slate-900 shrink-0`}
      />
    );
  }

  const palette =
    COUNTRY_COLORS[player?.country] || 'from-slate-700/40 to-slate-900/80 border-slate-600/50 text-slate-300';

  return (
    <div
      className={`${sizeClasses} rounded-xl bg-gradient-to-br ${palette} border flex flex-col items-center justify-center font-display font-bold tracking-wider shrink-0 select-none`}
    >
      <span>{getInitials(player?.name)}</span>
    </div>
  );
}

