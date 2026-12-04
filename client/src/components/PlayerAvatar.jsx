import React from 'react';

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function PlayerAvatar({ player, size = 'md' }) {
  const sizeClasses = {
    sm: 'w-9 h-9 text-xs',
    md: 'w-12 h-12 text-sm',
    lg: 'w-20 h-20 text-xl',
    xl: 'w-28 h-28 text-2xl',
  }[size] || 'w-12 h-12 text-sm';

  if (player?.image_url) {
    return (
      <img
        src={player.image_url}
        alt={player.name}
        className={`${sizeClasses} rounded-lg object-cover border border-[#F59E0B]/50 shadow-[0_0_16px_rgba(245,158,11,0.2)] bg-[#0F172A] shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClasses} rounded-lg bg-gradient-to-br from-[#1E293B] to-[#0B101E] border border-[#22D3EE]/40 shadow-[0_0_16px_rgba(34,211,238,0.16)] text-[#FBBF24] flex items-center justify-center font-display font-bold tracking-wider shrink-0 select-none`}
    >
      <span>{getInitials(player?.name)}</span>
    </div>
  );
}
