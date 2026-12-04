import React, { useState } from 'react';
import { getRoleMeta, isLegendRating } from '../utils/playerMeta';

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/);
  if (!parts[0]) return 'CR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function PlayerAvatar({ player, size = 'md', eager = false, className = '' }) {
  const [imgFailed, setImgFailed] = useState(false);

  const sizeMap = {
    sm: 'w-9 h-9 text-xs rounded-lg',
    md: 'w-12 h-12 text-sm rounded-xl',
    lg: 'w-20 h-20 text-xl rounded-2xl',
    xl: 'w-28 h-28 md:w-32 md:h-32 text-2xl rounded-2xl',
  };
  const sizeClasses = sizeMap[size] || sizeMap.md;
  const legend = isLegendRating(player?.calculated_rating);
  const roleMeta = getRoleMeta(player?.primary_role);

  const borderClass = legend
    ? 'border-[#E6BD70]/70 shadow-[0_0_24px_rgba(230,189,112,0.22)]'
    : 'border-white/15 shadow-[0_8px_20px_rgba(0,0,0,0.4)]';

  if (player?.image_url && !imgFailed) {
    return (
      <div className={`${sizeClasses} relative overflow-hidden border ${borderClass} bg-[#101C2C] shrink-0 ${className}`}>
        <img
          src={player.image_url}
          alt={player.name || 'Player portrait'}
          loading={eager ? 'eager' : 'lazy'}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClasses} relative overflow-hidden border ${borderClass} bg-gradient-to-br from-[#1B2A3D] via-[#101C2C] to-[#080F1C] flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {/* Clean Athlete Silhouette Vector */}
      <svg
        viewBox="0 0 64 64"
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 w-full h-[88%] opacity-25"
        fill={legend ? '#E6BD70' : roleMeta.accentHex}
      >
        <circle cx="32" cy="21" r="10" />
        <path d="M13 58c1.5-11.5 9-18 19-18s17.5 6.5 19 18H13z" />
      </svg>

      {/* Subtle Corner Accent Light */}
      <div
        className="absolute inset-0 opacity-20"
        style={{
          background: `radial-gradient(circle at 25% 20%, ${legend ? '#E6BD70' : roleMeta.accentHex}, transparent 65%)`,
        }}
      />

      <span
        className={`relative z-10 font-display font-extrabold tracking-wide ${
          legend ? 'text-[#E6BD70]' : 'text-[#F4F7FC]'
        }`}
      >
        {getInitials(player?.name)}
      </span>
    </div>
  );
}
