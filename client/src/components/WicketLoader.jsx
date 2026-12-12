import React from 'react';

export default function WicketLoader({ label = 'Preparing the pitch...', compact = false }) {
  return (
    <div className={`flex flex-col items-center justify-center ${compact ? 'py-4' : 'py-8'} gap-3 select-none`}>
      <div className="relative w-24 h-20 flex items-end justify-center">
        {/* Three Timber Stumps & Animated Bails */}
        <svg viewBox="0 0 100 84" className="w-24 h-20" aria-hidden="true">
          {/* Crease line */}
          <line x1="12" y1="78" x2="88" y2="78" stroke="#111827" strokeWidth="3" strokeLinecap="round" />

          {/* Stump 1, 2, 3 */}
          <rect x="27" y="22" width="7" height="55" rx="2" fill="#FDE68A" stroke="#111827" strokeWidth="2.5" />
          <rect x="46.5" y="22" width="7" height="55" rx="2" fill="#FDE68A" stroke="#111827" strokeWidth="2.5" />
          <rect x="66" y="22" width="7" height="55" rx="2" fill="#FDE68A" stroke="#111827" strokeWidth="2.5" />

          {/* Hopping Bails */}
          <g className="comic-bail-hop" style={{ transformOrigin: '50px 20px' }}>
            <rect x="26" y="15" width="22" height="5" rx="2" fill="#FACC15" stroke="#111827" strokeWidth="2.2" />
            <rect x="52" y="15" width="22" height="5" rx="2" fill="#FACC15" stroke="#111827" strokeWidth="2.2" />
          </g>
        </svg>

        {/* Rolling Red Leather Cricket Ball */}
        <div
          className="comic-ball-spin absolute bottom-1 w-5 h-5 rounded-full bg-[#B91C1C] border-2 border-[#111827] flex items-center justify-center"
          aria-hidden="true"
        >
          <div className="w-full h-[2px] border-t border-dashed border-[#FEF08A]" />
        </div>
      </div>

      <div className="comic-burst bg-[#FEF9C3] text-[#111827] text-xs uppercase tracking-wider">
        {label}
      </div>
    </div>
  );
}

