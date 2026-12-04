import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Gavel, Trophy, Users, Shield, Sparkles, ChevronRight } from 'lucide-react';
import { apiFetch, formatCr } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [roomCode, setRoomCode] = useState('');
  const [data, setData] = useState({ myRooms: [], previousResults: [] });
  const [joining, setJoining] = useState(false);
  const [allowVideo, setAllowVideo] = useState(true);

  const joinSectionRef = useRef(null);
  const codeInputRef = useRef(null);

  useEffect(() => {
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const saveData = navigator.connection?.saveData;
    if (reducedMotion || saveData) setAllowVideo(false);
  }, []);

  useEffect(() => {
    apiFetch('/api/rooms')
      .then(setData)
      .catch(() => {});
  }, [user]);

  const handleJoinByCode = async (e) => {
    e.preventDefault();
    if (!roomCode.trim()) return;
    setJoining(true);
    try {
      const res = await apiFetch(`/api/rooms/by-code/${encodeURIComponent(roomCode.trim().toUpperCase())}`);
      const r = res.room;
      if (r.status === 'live' || r.status === 'paused') navigate(`/room/${r.id}/auction`);
      else if (r.status === 'xi_selection') navigate(`/room/${r.id}/xi`);
      else if (r.status === 'finished' || r.status === 'xi_locked') navigate(`/room/${r.id}/results`);
      else navigate(`/room/${r.id}/lobby`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setJoining(false);
    }
  };

  const getRoomLink = (r) => {
    if (r.status === 'live' || r.status === 'paused') return `/room/${r.id}/auction`;
    if (r.status === 'xi_selection') return `/room/${r.id}/xi`;
    if (r.status === 'finished' || r.status === 'xi_locked') return `/room/${r.id}/results`;
    return `/room/${r.id}/lobby`;
  };

  const scrollToJoin = () => {
    joinSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => codeInputRef.current?.focus(), 420);
  };

  return (
    <div className="space-y-16 pb-16">
      {/* Immersive Full-Screen Midnight Stadium Hero */}
      <section className="relative min-h-[82vh] flex items-center overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 -z-10 overflow-hidden bg-[#080F1C]">
          {allowVideo ? (
            <video
              autoPlay
              muted
              loop
              playsInline
              poster="/assets/stadium-night.webp"
              className="w-full h-full object-cover scale-105 opacity-70"
            >
              <source src="/assets/stadium-hero.webm" type="video/webm" />
              <source src="/assets/stadium-hero.mp4" type="video/mp4" />
            </video>
          ) : (
            <img
              src="/assets/stadium-night.webp"
              alt="Night cricket stadium illuminated by floodlights"
              className="w-full h-full object-cover opacity-65"
            />
          )}
          {/* Broadcast Vignette & Depth Overlays */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(8,15,28,0.68) 0%, rgba(8,15,28,0.52) 45%, rgba(8,15,28,0.96) 100%)',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 22% 42%, rgba(8,15,28,0.82) 0%, transparent 65%)',
            }}
          />
        </div>

        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-16 md:py-24">
          <div className="max-w-3xl space-y-7 ms-animate-fade-up">
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#101C2C]/90 border border-[#4DD6C8]/35 text-[#4DD6C8] text-xs font-semibold tracking-wide backdrop-blur-md">
              <span className="w-2 h-2 rounded-full bg-[#4DD6C8] animate-pulse" />
              MIDNIGHT STADIUM · REAL-TIME FRANCHISE DRAFT
            </div>

            <div className="space-y-4">
              <h1 className="font-display font-extrabold text-5xl sm:text-6xl lg:text-7xl text-[#F4F7FC] leading-[1.02] tracking-tight">
                BUILD YOUR{' '}
                <span className="bg-gradient-to-r from-[#B8F36B] via-[#E6BD70] to-[#4DD6C8] bg-clip-text text-transparent">
                  ALL-TIME XI.
                </span>
              </h1>
              <p className="font-display font-bold text-base sm:text-xl tracking-widest text-[#E6BD70] uppercase">
                ONE AUCTION. 1200 LEGENDS. ONE CHAMPION.
              </p>
              <p className="text-[#91A0B3] text-sm sm:text-base max-w-2xl leading-relaxed">
                Step onto the floodlit floor with a ₹100 Crore purse. Outsmart rivals across live anti-snipe
                bidding wars, draft a balanced 16-player squad from two decades of Cricsheet cricket history,
                and let our 5-pillar statistical rating engine crown the ultimate franchise.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                onClick={() => navigate(user ? '/host' : '/auth')}
                className="ms-btn-primary px-7 py-3.5 text-sm sm:text-base cursor-pointer"
              >
                <Gavel className="w-4.5 h-4.5" />
                CREATE AUCTION
              </button>
              <button
                onClick={scrollToJoin}
                className="ms-btn-secondary px-7 py-3.5 text-sm sm:text-base cursor-pointer"
              >
                <Users className="w-4.5 h-4.5 text-[#4DD6C8]" />
                JOIN ROOM
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Key Broadcast Metrics Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 -mt-12 relative z-20">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 ms-animate-fade-up">
          {[
            { label: 'Era-Spanning Legends', value: '1,150+', sub: 'Cricsheet 2000–Present', color: 'text-[#B8F36B]' },
            { label: 'Franchise Purse', value: '₹100 Cr', sub: 'Real-Time Reserve Cap', color: 'text-[#E6BD70]' },
            { label: 'Squad / Playing XI', value: '16 / 11', sub: 'Max 4 Overseas Rule', color: 'text-[#4DD6C8]' },
            { label: 'Rating Pillars', value: '5 Metrics', sub: 'Bat · Bowl · AR · WK · Bal', color: 'text-[#F4F7FC]' },
          ].map((stat) => (
            <div key={stat.label} className="ms-surface ms-card-interactive rounded-2xl p-5 space-y-1">
              <div className="text-xs font-medium text-[#91A0B3]">{stat.label}</div>
              <div className={`font-num text-3xl sm:text-4xl font-extrabold ${stat.color}`}>{stat.value}</div>
              <div className="text-[11px] text-[#91A0B3]/80">{stat.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Visual Stadium Journey & Room Entry */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 grid sm:grid-cols-3 gap-4">
          {[
            {
              step: '01',
              title: 'Scout The Vault',
              desc: 'Explore 1,150+ IPL & T20 greats with verified batting, bowling, and era-normalized scores.',
              img: '/assets/stadium-aerial.webp',
              alt: 'Aerial view of cricket stadium and central pitch',
              accent: 'text-[#4DD6C8]',
            },
            {
              step: '02',
              title: 'Master The Hammer',
              desc: 'Dynamic 20s timers, +5s anti-snipe extensions, Round 2 unsold steals, and solo or group play.',
              img: '/assets/stadium-pitch.webp',
              alt: 'Cricket pitch view inside illuminated stadium',
              accent: 'text-[#B8F36B]',
            },
            {
              step: '03',
              title: 'Claim The Crown',
              desc: 'Drag-and-drop your Playing XI, lock Captain & Keeper, and audit transparent 100-point ratings.',
              img: '/assets/trophy-gold.webp',
              alt: 'Golden championship trophy under dark stadium lights',
              accent: 'text-[#E6BD70]',
            },
          ].map((card) => (
            <div key={card.step} className="ms-surface ms-card-interactive rounded-2xl overflow-hidden flex flex-col group">
              <div className="relative h-36 overflow-hidden bg-[#101C2C]">
                <img
                  src={card.img}
                  alt={card.alt}
                  loading="lazy"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 opacity-80"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#101C2C] via-[#101C2C]/35 to-transparent" />
                <span className={`absolute top-3 left-3 text-xs font-extrabold px-2.5 py-1 rounded-lg bg-[#080F1C]/85 border border-white/10 ${card.accent}`}>
                  STAGE {card.step}
                </span>
              </div>
              <div className="p-4 space-y-2 flex-1 flex flex-col">
                <h3 className="font-display font-bold text-base text-[#F4F7FC]">{card.title}</h3>
                <p className="text-xs text-[#91A0B3] leading-relaxed flex-1">{card.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Join Room Console */}
        <div ref={joinSectionRef} className="lg:col-span-5 ms-card-gold rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-5 relative overflow-hidden">
          <img
            src="/assets/stadium-floodlights.webp"
            alt="Stadium floodlights"
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none"
          />
          <div className="relative z-10 space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#E6BD70]">
              <Shield className="w-4 h-4" /> DIRECT ARENA ACCESS
            </div>
            <h2 className="font-display font-extrabold text-2xl text-[#F4F7FC]">
              Enter Existing Room
            </h2>
            <p className="text-xs sm:text-sm text-[#91A0B3]">
              Have a 6-character room code? Jump straight into the lobby, live auction stage, or championship standings.
            </p>
          </div>

          <form onSubmit={handleJoinByCode} className="relative z-10 space-y-3">
            <div className="flex items-stretch gap-2.5">
              <input
                ref={codeInputRef}
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="ENTER CODE (E.G. A4F9B2)"
                maxLength={10}
                className="flex-1 min-w-0 px-4 py-3 rounded-xl bg-[#080F1C]/90 border border-white/15 text-[#F4F7FC] font-num font-bold text-sm tracking-widest uppercase focus:outline-none focus:border-[#B8F36B]"
              />
              <button
                type="submit"
                disabled={joining || !roomCode.trim()}
                className="ms-btn-gold px-5 py-3 text-sm shrink-0 cursor-pointer"
              >
                <span>{joining ? 'Joining...' : 'Join'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>

          <div className="relative z-10 flex items-center justify-between pt-3 border-t border-white/10 text-xs text-[#91A0B3]">
            <button
              type="button"
              onClick={() => navigate('/players')}
              className="text-[#4DD6C8] hover:text-[#B8F36B] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              Browse 1,150+ Player Database <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <span className="inline-flex items-center gap-1 text-[#E6BD70]">
              <Sparkles className="w-3.5 h-3.5" /> Solo or Multiplayer
            </span>
          </div>
        </div>
      </section>

      {/* Active & Recent Rooms */}
      {user && data.myRooms?.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-extrabold text-2xl text-[#F4F7FC]">Your Ongoing & Past Rooms</h2>
            <button
              onClick={() => navigate('/host')}
              className="text-xs font-semibold text-[#B8F36B] hover:underline cursor-pointer"
            >
              Open Full Dashboard →
            </button>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.myRooms.slice(0, 6).map((r) => (
              <div
                key={r.id}
                onClick={() => navigate(getRoomLink(r))}
                className="ms-surface ms-card-interactive rounded-2xl p-5 cursor-pointer space-y-3 hover:border-[#B8F36B]/45"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-display font-bold text-[#F4F7FC] text-base">{r.name}</div>
                    <div className="text-xs text-[#91A0B3] mt-0.5 font-num">Code: {r.room_code}</div>
                  </div>
                  <span
                    className={`text-[11px] px-2.5 py-0.5 rounded-full uppercase font-bold border ${
                      r.status === 'live'
                        ? 'bg-[#4DD6C8]/15 text-[#4DD6C8] border-[#4DD6C8]/40'
                        : 'bg-[#E6BD70]/15 text-[#E6BD70] border-[#E6BD70]/35'
                    }`}
                  >
                    {r.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-[#91A0B3] pt-3 border-t border-white/10">
                  <span className="font-num">{r.joined_teams}/8 Franchises · {formatCr(r.purse)}</span>
                  <span className="text-[#B8F36B] font-bold">{r.is_host ? 'Host Room' : 'Enter'} →</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Championship Hall of Fame */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-[#E6BD70]" />
            <h2 className="font-display font-extrabold text-2xl text-[#F4F7FC]">Championship Hall of Fame</h2>
          </div>
        </div>
        {data.previousResults?.length === 0 ? (
          <div className="ms-surface rounded-2xl p-8 text-center space-y-3">
            <img
              src="/assets/trophy-gold.webp"
              alt="Championship Trophy"
              loading="lazy"
              className="w-16 h-16 rounded-2xl object-cover mx-auto border border-[#E6BD70]/40"
            />
            <div className="font-display font-bold text-lg text-[#F4F7FC]">Inaugural Trophy Awaits</div>
            <p className="text-sm text-[#91A0B3] max-w-md mx-auto">
              Complete a live auction and lock Playing XIs to immortalize the winning franchise here.
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-5">
            {data.previousResults.map((r) => {
              const champs = (r.standings || []).filter((s) => s.rank === 1);
              return (
                <div
                  key={r.id}
                  onClick={() => navigate(`/room/${r.id}/results`)}
                  className="ms-card-gold ms-card-interactive rounded-2xl p-5 cursor-pointer space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-display font-bold text-lg text-[#F4F7FC]">{r.name}</div>
                      <div className="text-xs text-[#91A0B3]">Host: {r.host_username} · #{r.room_code}</div>
                    </div>
                    <span className="text-xs px-3 py-1 rounded-full bg-[#E6BD70] text-[#080F1C] font-bold shrink-0">
                      {champs.map((c) => c.team_name).join(' & ')}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 pt-3 border-t border-white/10">
                    {(r.standings || []).slice(0, 4).map((s) => (
                      <div key={s.short_name} className="rounded-xl bg-[#080F1C]/60 px-2.5 py-2 text-xs">
                        <div className="text-[#91A0B3] font-medium">#{s.rank} {s.short_name}</div>
                        <div className="font-num font-bold text-sm text-[#F4F7FC]">{Number(s.final_score).toFixed(1)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
