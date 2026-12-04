import React from 'react';

export function SkeletonCard() {
  return (
    <div className="ms-surface rounded-2xl p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="w-12 h-12 rounded-xl ms-skeleton shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-3/4 rounded ms-skeleton" />
          <div className="h-3 w-1/2 rounded ms-skeleton" />
        </div>
        <div className="w-11 h-8 rounded-lg ms-skeleton shrink-0" />
      </div>
      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/5">
        <div className="h-7 rounded ms-skeleton" />
        <div className="h-7 rounded ms-skeleton" />
        <div className="h-7 rounded ms-skeleton" />
      </div>
    </div>
  );
}

export function SkeletonBlock({ className = 'h-32 w-full rounded-2xl' }) {
  return <div className={`ms-skeleton ${className}`} />;
}

