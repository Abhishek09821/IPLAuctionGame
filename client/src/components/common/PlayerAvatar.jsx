import React, { useState } from 'react';
import { apiUrl } from '@/services/api';
import { getRoleMeta, isLegendPlayer } from '@/utils/playerMeta';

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
  const legend = isLegendPlayer(player);
  const rm = getRoleMeta(player?.primary_role);

  const borderCls = legend
    ? 'border-2 border-[#111827] shadow-[3px_3px_0_#111827] bg-[#FEF08A]'
    : 'border-2 border-[#111827] shadow-[2px_2px_0_#111827] bg-[#DCFCE7]';

  if (player?.image_url && !imgFailed) {
    return (
      <div className={`${sizeClasses} relative overflow-hidden ${borderCls} shrink-0 ${className}`}>
        <img
          src={apiUrl(player.image_url)}
          alt={player.name || 'Cricketer'}
          loading={eager ? 'eager' : 'lazy'}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClasses} relative overflow-hidden ${borderCls} flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {/* Crisp Comic Athlete Silhouette */}
      <svg
        viewBox="0 0 64 64"
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 w-full h-[86%] opacity-25"
        fill={legend ? '#B91C1C' : '#166534'}
      >
        <circle cx="32" cy="21" r="10" />
        <path d="M13 58c1.5-11.5 9-18 19-18s17.5 6.5 19 18H13z" />
      </svg>

      <span
        className={`relative z-10 font-comic tracking-wider ${
          legend ? 'text-[#991B1B]' : 'text-[#14532D]'
        }`}
        style={{ textShadow: '1px 1px 0 rgba(255,255,255,0.85)' }}
      >
        {getInitials(player?.name)}
      </span>
      <span
        className="sr-only"
        data-role={rm.short}
      />
    </div>
  );
}
