import React from 'react';
import WicketLoader from './WicketLoader';

export function SkeletonCard() {
  return (
    <div className="comic-card p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="w-12 h-12 rounded-xl ms-skeleton border-2 border-[#111827]/25 shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-3/4 rounded ms-skeleton" />
          <div className="h-3 w-1/2 rounded ms-skeleton" />
        </div>
        <div className="w-11 h-8 rounded-lg ms-skeleton shrink-0" />
      </div>
      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#111827]/10">
        <div className="h-7 rounded ms-skeleton" />
        <div className="h-7 rounded ms-skeleton" />
        <div className="h-7 rounded ms-skeleton" />
      </div>
    </div>
  );
}

export function SkeletonBlock({ className = 'h-32 w-full rounded-2xl' }) {
  return <div className={`ms-skeleton border-2 border-[#111827]/20 ${className}`} />;
}

export function PageWicketSkeleton({ label = 'Loading stadium data...', cards = 4 }) {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="comic-card p-6">
        <WicketLoader label={label} compact />
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: cards }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    </div>
  );
}
