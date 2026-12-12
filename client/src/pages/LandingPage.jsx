import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Gavel, Users, Trophy, Database, ArrowRight, Zap, Globe, PlusCircle, Trash2 } from 'lucide-react';
import { apiFetch, formatCr } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import WicketLoader from '../components/WicketLoader';
import { SkeletonCard } from '../components/Skeleton';

export default function LandingPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [roomCode, setRoomCode] = useState('');
  const [data, setData] = useState({ myRooms: [], openRooms: [], previousResults: [] });
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [joining, setJoining] = useState(false);
  const [startingSolo, setStartingSolo] = useState(false);

  useEffect(() => {
    let active = true;
    const minWait = new Promise((r) => setTimeout(r, 380));
    Promise.all([apiFetch('/api/rooms').catch(() => ({ myRooms: [], openRooms: [], previousResults: [] })), minWait])
      .then(([res]) => {
        if (!active) return;
        setData(res);
        setLoadingRooms(false);
      });
    return () => {
      active = false;
    };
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
      else if (r.status === 'voting') navigate(`/room/${r.id}/vote`);
      else if (r.status === 'finished' || r.status === 'xi_locked') navigate(`/room/${r.id}/results`);
      else navigate(`/room/${r.id}/lobby`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setJoining(false);
    }
  };

  const handleQuickPlay = async (mode = 'solo') => {
    setStartingSolo(true);
    try {
      let currentUser = user;
      if (!currentUser) {
        // Sign into standard player demo account automatically for 1-click play
        await login('host@iplauction.local', 'Host@123');
        const me = await apiFetch('/api/auth/me');
        currentUser = me.user;
      }
      const created = await apiFetch('/api/rooms/quick-play', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          squad_size: 11,
        }),
      });
      toast.success(
        mode === 'solo'
          ? `Solo Room #${created.room.room_code} ready! Choose your team & start.`
          : `Friend Room #${created.room.room_code} created! Choose your team & share code.`
      );
      navigate(`/room/${created.room.id}/lobby`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setStartingSolo(false);
    }
  };

  const handleRemoveRoom = async (e, id) => {
    e.stopPropagation();
    try {
      await apiFetch(`/api/rooms/${id}`, { method: 'DELETE' });
      setData((prev) => ({
        ...prev,
        myRooms: (prev.myRooms || []).filter((r) => r.id !== id),
        openRooms: (prev.openRooms || []).filter((r) => r.id !== id),
      }));
      toast.info('Room removed');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleClearMyRooms = async () => {
    const roomsToClear = data.myRooms || [];
    if (roomsToClear.length === 0) return;
    try {
      await Promise.all(roomsToClear.map((r) => apiFetch(`/api/rooms/${r.id}`, { method: 'DELETE' })));
      const clearedIds = new Set(roomsToClear.map((r) => r.id));
      setData((prev) => ({
        ...prev,
        myRooms: [],
        openRooms: (prev.openRooms || []).filter((r) => !clearedIds.has(r.id)),
      }));
      toast.info('Cleared recent rooms');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const getRoomLink = (r) => {
    if (r.status === 'live' || r.status === 'paused') return `/room/${r.id}/auction`;
    if (r.status === 'xi_selection') return `/room/${r.id}/xi`;
    if (r.status === 'voting') return `/room/${r.id}/vote`;
    if (r.status === 'finished' || r.status === 'xi_locked') return `/room/${r.id}/results`;
    return `/room/${r.id}/lobby`;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-8 comic-animate-in">
      {/* Main Stadium-Backed Comic Hero + Direct Join Console */}
      <section className="grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Left 7 Cols: Green Cricket Field Hero with Australia Stadium Illustration Integrated in Background */}
        <div className="lg:col-span-7 comic-card-green p-6 sm:p-8 flex flex-col justify-between gap-6 relative overflow-hidden">
          <img
            src="/assets/mcg-comic.webp"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none"
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(135deg, rgba(22,101,52,0.92) 0%, rgba(22,101,52,0.72) 55%, rgba(20,83,45,0.88) 100%)',
            }}
          />

          <div className="space-y-4 relative z-10">
            <div className="flex flex-wrap items-center gap-2">
              <span className="comic-burst bg-[#FACC15] text-[#111827] text-xs">
                <Gavel className="w-3.5 h-3.5" /> COMIC CRICKET AUCTION
              </span>
              <span className="comic-burst bg-white text-[#111827] text-xs">
                ~900 FAMOUS CRICKETERS &amp; LEGENDS
              </span>
            </div>

            <h1
              className="font-comic text-5xl sm:text-6xl lg:text-7xl text-[#FACC15] leading-[0.95]"
              style={{ textShadow: '3px 3px 0 #111827' }}
            >
              IPL AUCTION GAME
            </h1>

            <p className="text-emerald-50 text-sm sm:text-base max-w-xl font-medium leading-relaxed">
              Step onto the pitch with a ₹100 Crore purse. Play solo vs intelligent AI or share a
              room code with friends—draft Legends, vote on team units, and crown the champion!
            </p>
          </div>

          <div className="relative z-10 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => handleQuickPlay('solo')}
                disabled={startingSolo}
                className="comic-btn-ball px-5 py-3 text-sm cursor-pointer"
              >
                <Zap className="w-4 h-4" />
                {startingSolo ? 'Setting Up Pitch...' : 'Play Solo vs AI'}
              </button>

              <button
                onClick={() => handleQuickPlay('friends')}
                disabled={startingSolo}
                className="comic-btn-bat px-5 py-3 text-sm cursor-pointer"
              >
                <Users className="w-4 h-4" /> Play With Friends
              </button>

              {user?.role === 'admin' && (
                <button
                  onClick={() => navigate('/host')}
                  className="comic-btn-wickets px-4 py-3 text-sm cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4" /> Host Console
                </button>
              )}

              <button
                onClick={() => navigate('/players')}
                className="comic-btn-crease px-4 py-3 text-sm cursor-pointer"
              >
                <Database className="w-4 h-4 text-[#166534]" /> Player Database
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-1">
              {[
                ['1. Pick Franchise', 'Join solo or with friends'],
                ['2. Outbid Rivals', 'Real-time gavel & room chat'],
                ['3. Crown Champion', 'Auto or custom Playing XI'],
              ].map(([title, sub]) => (
                <div
                  key={title}
                  className="rounded-xl bg-[#14532D]/90 border-2 border-[#111827] px-3 py-2 text-xs"
                >
                  <div className="font-display font-bold text-[#FACC15]">{title}</div>
                  <div className="text-[11px] text-emerald-100 leading-snug mt-0.5">{sub}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right 5 Cols: England Ground Backdrop + Join Code & Ground Specs */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <div className="comic-card-gold relative overflow-hidden p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
            <img
              src="/assets/lords-comic.webp"
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none"
            />
            <div className="relative z-10 space-y-1.5">
              <span className="comic-burst bg-white text-[#111827] text-[11px]">
                <Users className="w-3.5 h-3.5 text-[#B91C1C]" /> MULTIPLAYER ROOM ACCESS
              </span>
              <h2 className="font-comic text-3xl text-[#111827] pt-1">
                JOIN BY ROOM CODE
              </h2>
              <p className="text-xs text-[#374151] font-medium">
                Got an invite code from your host? Enter it below to join the locker chat and claim your franchise.
              </p>
            </div>

            <form onSubmit={handleJoinByCode} className="relative z-10 flex items-stretch gap-2.5">
              <input
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="ENTER CODE"
                maxLength={10}
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white border-2 border-[#111827] font-mono text-sm font-bold tracking-widest uppercase focus:outline-none focus:border-[#166534]"
              />
              <button
                type="submit"
                disabled={joining || !roomCode.trim()}
                className="comic-btn-wickets px-5 py-2.5 text-xs shrink-0 cursor-pointer"
              >
                {joining ? 'Joining...' : 'Join'} <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="relative z-10 grid grid-cols-3 gap-2 pt-3 border-t-2 border-[#111827]/15 text-center">
              <div className="rounded-xl bg-white/90 border-2 border-[#111827] py-2">
                <div className="text-[10px] font-bold text-[#4B5563]">TEAMS</div>
                <div className="font-comic text-2xl text-[#166534]">8</div>
              </div>
              <div className="rounded-xl bg-white/90 border-2 border-[#111827] py-2">
                <div className="text-[10px] font-bold text-[#4B5563]">PURSE</div>
                <div className="font-comic text-2xl text-[#B91C1C]">₹100 Cr</div>
              </div>
              <div className="rounded-xl bg-white/90 border-2 border-[#111827] py-2">
                <div className="text-[10px] font-bold text-[#4B5563]">XI FORMAT</div>
                <div className="font-comic text-2xl text-[#111827]">11 / 16</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Open Multiplayer Room Browser */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="w-5 h-5 text-[#166534]" />
            <h2 className="font-comic text-3xl text-[#111827]">LIVE MULTIPLAYER ROOMS</h2>
          </div>
          <button
            onClick={() => (user?.role === 'admin' ? navigate('/host') : handleQuickPlay('friends'))}
            className="text-xs font-display font-bold text-[#B91C1C] hover:underline cursor-pointer uppercase"
          >
            {user?.role === 'admin' ? '+ Open Host Room' : '+ Play With Friends'}
          </button>
        </div>

        {loadingRooms ? (
          <div className="space-y-4">
            <div className="comic-card p-3">
              <WicketLoader label="Scouting live pitches..." compact />
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          </div>
        ) : (data.openRooms || []).length === 0 ? (
          <div className="comic-card p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="text-sm font-medium text-[#374151]">
              No open lobbies right now. Start a <strong>Quick Play vs AI</strong> match or create a room for friends!
            </div>
            <button onClick={() => handleQuickPlay('solo')} className="comic-btn-wickets px-4 py-2 text-xs cursor-pointer">
              Play Solo vs AI
            </button>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.openRooms.map((r) => (
              <div
                key={r.id}
                onClick={() => navigate(getRoomLink(r))}
                className="comic-card comic-interactive p-4 cursor-pointer space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-display font-bold text-[#111827] text-base">{r.name}</div>
                    <div className="text-xs text-[#4B5563]">
                      Host: <strong>{r.host_username}</strong> ·{' '}
                      <span className="font-mono font-bold text-[#166534]">#{r.room_code}</span>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md border-2 border-[#111827] text-[10px] font-display font-bold uppercase ${
                      r.status === 'live' ? 'bg-[#B91C1C] text-white' : 'bg-[#FACC15] text-[#111827]'
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs pt-2 border-t-2 border-[#111827]/10">
                  <span className="font-mono font-semibold text-[#374151]">
                    {r.joined_teams}/8 Franchises · {r.squad_size} Players
                  </span>
                  <span className="font-display font-bold text-[#166534] uppercase">
                    {r.status === 'lobby' ? 'Join Lobby →' : 'Watch Live →'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* User's Ongoing / Past Rooms */}
      {user && !loadingRooms && data.myRooms?.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-comic text-3xl text-[#166534]">YOUR ROOMS</h2>
            <button
              onClick={handleClearMyRooms}
              className="comic-btn-crease px-3 py-1.5 text-xs cursor-pointer text-[#B91C1C]"
            >
              <Trash2 className="w-3.5 h-3.5" /> Remove All
            </button>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.myRooms.slice(0, 9).map((r) => (
              <div
                key={r.id}
                onClick={() => navigate(getRoomLink(r))}
                className="comic-card-turf comic-interactive p-4 cursor-pointer space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-display font-bold text-[#111827] text-sm truncate">{r.name}</div>
                    <div className="text-xs font-mono text-[#4B5563]">#{r.room_code}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] px-2 py-0.5 rounded bg-[#166534] text-[#FACC15] font-bold uppercase border border-[#111827]">
                      {r.status.replace('_', ' ')}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => handleRemoveRoom(e, r.id)}
                      className="p-1 rounded-lg bg-white border border-[#111827] text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                      title="Remove room"
                      aria-label="Remove room"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs pt-2 border-t border-[#111827]/10">
                  <span>{r.joined_teams}/8 Teams · {formatCr(r.purse)}</span>
                  <span className="text-[#B91C1C] font-bold uppercase">Resume →</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Hall of Fame */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-[#B91C1C]" />
          <h2 className="font-comic text-3xl text-[#111827]">CHAMPIONSHIP HALL OF FAME</h2>
        </div>
        {data.previousResults?.length === 0 ? (
          <div className="comic-card p-6 flex flex-wrap items-center gap-5">
            <img
              src="/assets/trophy-comic.webp"
              alt="Golden Cricket Trophy comic artwork"
              loading="lazy"
              className="w-20 h-20 rounded-xl border-2 border-[#111827] shadow-[3px_3px_0_#111827] object-cover shrink-0"
            />
            <div className="space-y-1">
              <div className="font-display font-bold text-base text-[#111827]">No Champions Crowned Yet!</div>
              <p className="text-xs text-[#4B5563]">
                Launch a Quick Play room or host friends, complete the auction, and claim the championship trophy.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {data.previousResults.map((r) => {
              const champs = (r.standings || []).filter((s) => s.rank === 1);
              return (
                <div
                  key={r.id}
                  onClick={() => navigate(`/room/${r.id}/results`)}
                  className="comic-card comic-interactive p-4 cursor-pointer flex items-center gap-4"
                >
                  <img
                    src="/assets/trophy-comic.webp"
                    alt="Trophy"
                    loading="lazy"
                    className="w-16 h-16 rounded-xl border-2 border-[#111827] object-cover shrink-0"
                  />
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-display font-bold text-[#111827] truncate">{r.name}</div>
                      <span className="px-2 py-0.5 rounded bg-[#FACC15] border border-[#111827] text-[11px] font-bold shrink-0">
                        {champs.map((c) => c.team_name).join(' & ')}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-2 text-xs">
                      {(r.standings || []).slice(0, 4).map((s) => (
                        <div key={s.short_name} className="bg-[#F4FBF7] rounded px-2 py-1 border border-[#111827]/15">
                          <div className="text-[10px] text-[#4B5563]">#{s.rank} {s.short_name}</div>
                          <div className="font-mono font-bold text-[#166534]">{Number(s.final_score).toFixed(1)}</div>
                        </div>
                      ))}
                    </div>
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
