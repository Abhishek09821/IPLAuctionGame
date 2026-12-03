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
        className={`${sizeClasses} rounded-md object-cover border border-[#D8DCD3] bg-[#EFEFE9] shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClasses} rounded-md bg-[#EFEFE9] border border-[#D8DCD3] text-[#14213D] flex items-center justify-center font-display font-semibold tracking-wide shrink-0 select-none`}
    >
      <span>{getInitials(player?.name)}</span>
    </div>
  );
}
