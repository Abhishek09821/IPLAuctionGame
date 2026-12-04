import React from 'react';

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function PlayerAvatar({ player, size = 'md' }) {
  const sizeClasses = {
    sm: 'w-9 h-9 text-sm',
    md: 'w-12 h-12 text-base',
    lg: 'w-20 h-20 text-2xl',
    xl: 'w-28 h-28 text-3xl',
  }[size] || 'w-12 h-12 text-base';

  if (player?.image_url) {
    return (
      <img
        src={player.image_url}
        alt={player.name}
        className={`${sizeClasses} rounded-md object-cover border-2 border-[#090A0C] shadow-[2px_2px_0px_#090A0C] bg-[#27272A] shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClasses} rounded-md bg-[#991B1B] border-2 border-[#090A0C] shadow-[2px_2px_0px_#090A0C] text-[#22D3EE] flex items-center justify-center font-display tracking-wider shrink-0 select-none`}
    >
      <span>{getInitials(player?.name)}</span>
    </div>
  );
}
