import React, { useEffect, useState, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import WicketLoader from './WicketLoader';
import { SkeletonBlock, SkeletonCard } from './Skeleton';

function getRouteLabel(pathname) {
  if (pathname === '/') return 'Returning to Stadium Home...';
  if (pathname.startsWith('/players')) return 'Opening Famous Player Vault...';
  if (pathname.startsWith('/host')) return 'Opening Host Console...';
  if (pathname.startsWith('/auth')) return 'Entering Stadium Gate...';
  if (pathname.includes('/lobby')) return 'Stepping into Franchise Lobby...';
  if (pathname.includes('/auction')) return 'Walking onto Live Auction Pitch...';
  if (pathname.includes('/xi')) return 'Entering Playing XI Locker Room...';
  if (pathname.includes('/vote')) return 'Opening 5-Category Voting Arena...';
  if (pathname.includes('/results')) return 'Setting Championship Trophy Stage...';
  if (pathname.includes('/team/')) return 'Inspecting Franchise Dugout...';
  return 'Stepping onto the Next Pitch...';
}

export default function RouteWicketWindow() {
  const location = useLocation();
  const prevPathRef = useRef(null);
  const [phase, setPhase] = useState('idle'); // 'idle' | 'showing' | 'fading'
  const [label, setLabel] = useState(() => getRouteLabel(location.pathname));

  useEffect(() => {
    const isInitial = prevPathRef.current === null;
    if (prevPathRef.current === location.pathname) return;
    prevPathRef.current = location.pathname;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setPhase('idle');
      return;
    }

    setLabel(getRouteLabel(location.pathname));
    setPhase('showing');

    const holdMs = isInitial ? 360 : 440;
    const fadeTimer = setTimeout(() => setPhase('fading'), holdMs);
    const doneTimer = setTimeout(() => setPhase('idle'), holdMs + 180);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [location.pathname]);

  if (phase === 'idle') return null;

  return (
    <div
      aria-live="polite"
      aria-label={label}
      className={`fixed inset-x-0 top-16 bottom-0 z-30 bg-[#ECFDF5]/95 backdrop-blur-sm overflow-hidden transition-opacity duration-200 ${
        phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="comic-card relative overflow-hidden p-6 sm:p-8 bg-white">
          <img
            src="/assets/mcg-comic.webp"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-[0.08] pointer-events-none select-none"
          />
          <div className="relative z-10">
            <WicketLoader label={label} />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>

        <SkeletonBlock className="h-28 w-full rounded-2xl" />
      </div>
    </div>
  );
}

