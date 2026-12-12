import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Gavel, Users, Trophy, Database, ArrowRight, Zap, Globe, PlusCircle } from 'lucide-react';
import { apiFetch, formatCr } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function LandingPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [roomCode, setRoomCode] = useState('');
  const [data, setData] = useState({ myRooms: [], openRooms: [], previousResults: [] });
  const [joining, setJoining] = useState(false);
  const [startingSolo, setStartingSolo] = useState(false);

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

  // One-click simple Solo vs Intelligent AI launch
  const handleQuickSoloVsAI = async () => {
    setStartingSolo(true);
    try {
      let currentUser = user;
      if (!currentUser) {
        await login('host@iplauction.local', 'Host@123');
        const me = await apiFetch('/api/auth/me');
        currentUser = me.user;
      }
      const created = await apiFetch('/api/rooms', {
        method: 'POST',
        body: JSON.stringify({
          name: `${currentUser?.username || 'Solo'}'s Quick XI Cup`,
          purse: 100,
          squad_size: 11,
          auction_player_limit: 64,
          min_base_price: 0.25,
          bid_timer_seconds: 12,
          anti_snipe_seconds: 4,
          bid_increment: 0.25,
          enforce_overseas_limit: true,
          max_overseas_xi: 4,
          ai_fill: true,
        }),
      });
      await apiFetch(`/api/rooms/${created.room.id}/pool`, {
        method: 'POST',
        body: JSON.stringify({ autoCurate: true, limit: 64 }),
      });
      await apiFetch(`/api/rooms/${created.room.id}/join`, {
        method: 'POST',
        body: JSON.stringify({ displayName: currentUser?.username || 'Player 1' }),
      });
      toast.success(`Room #${created.room.room_code} ready! Pick your team or hit Start.`);
      navigate(`/room/${created.room.id}/lobby`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setStartingSolo(false);
    }
  };

  const getRoomLink = (r) => {
    if (r.status === 'live' || r.status === 'paused') return `/room/${r.id}/auction`;
    if (r.status === 'xi_selection') return `/room/${r.id}/xi`;
    if (r.status === 'finished' || r.status === 'xi_locked') return `/room/${r.id}/results`;
    return `/room/${r.id}/lobby`;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-8 comic-animate-in">
      {/* Comic Cover Double-Panel Hero (50/30/10/10 Green Cricket Field Theme) */}
      <section className="grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Left 7 Cols: Green Outfield Comic Cover */}
        <div className="lg:col-span-7 comic-card-green comic-halftone p-6 sm:p-8 flex flex-col justify-between gap-6 relative overflow-hidden">
          <div className="space-y-4 relative z-10">
            <div className="flex flex-wrap items-center gap-2">
              <span className="comic-burst bg-[#FACC15] text-[#111827] text-xs">
                <Gavel className="w-3.5 h-3.5" /> COMIC CRICKET DRAFT
              </span>
              <span className="comic-burst bg-white text-[#111827] text-xs">
                SOLO VS SMART AI OR 8-PLAYER MULTIPLAYER
              </span>
            </div>

            <h1
              className="font-comic text-5xl sm:text-6xl lg:text-7xl text-[#FACC15] leading-[0.95]"
              style={{ textShadow: '3px 3px 0 #111827' }}
            >
              IPL AUCTION GAME
            </h1>

            <p className="text-emerald-50 text-sm sm:text-base max-w-xl font-medium leading-relaxed">
              Grab a franchise, manage your ₹100 Crore purse, outbid friends or intelligent AI
              team bosses on real cricket legends, chat live in your room, and crown the strongest XI!
            </p>
          </div>

          {/* Dead-Simple Primary Play Actions */}
          <div className="relative z-10 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleQuickSoloVsAI}
                disabled={startingSolo}
                className="comic-btn-red px-5 py-3.5 text-sm cursor-pointer"
              >
                <Zap className="w-4 h-4" />
                {startingSolo ? 'Setting Up Pitch...' : 'Quick Play (11-Player vs AI)'}
              </button>

              <button
                onClick={() => navigate(user ? '/host' : '/auth')}
                className="comic-btn-gold px-5 py-3.5 text-sm cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" /> Create Custom Room
              </button>

              <button
                onClick={() => navigate('/players')}
                className="comic-btn-white px-4 py-3.5 text-sm cursor-pointer"
              >
                <Database className="w-4 h-4 text-[#166534]" /> Player Database
              </button>
            </div>

            {/* 3 Simple Rules Strip */}
            <div className="grid grid-cols-3 gap-2.5 pt-2">
              {[
                ['1. Claim Team', 'Solo or invite friends in room chat'],
                ['2. Win Bids', 'Smart AI fills any empty seats'],
                ['3. Auto or Pick XI', 'Best 11 scored out of 100 pts'],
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

        {/* Right 5 Cols: AI-Generated Australia & England Comic Stadium Cards + Join Code */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-4">
            <div className="comic-card overflow-hidden group">
              <div className="relative h-36 sm:h-40 overflow-hidden bg-[#DCFCE7]">
                <img
                  src="/assets/mcg-comic.webp"
                  alt="Comic illustration of Australian Melbourne-style green cricket stadium"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#FACC15] border-2 border-[#111827] text-[10px] font-display font-bold text-[#111827]">
                  🇦🇺 MELBOURNE
                </span>
              </div>
              <div className="px-3 py-2 bg-[#F4FBF7] border-t-2 border-[#111827] text-xs font-display font-bold text-[#166534]">
                Australian Mega Oval
              </div>
            </div>

            <div className="comic-card overflow-hidden group">
              <div className="relative h-36 sm:h-40 overflow-hidden bg-[#DCFCE7]">
                <img
                  src="/assets/lords-comic.webp"
                  alt="Comic illustration of English Lord's-style green cricket ground"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#FACC15] border-2 border-[#111827] text-[10px] font-display font-bold text-[#111827]">
                  🏴󠁧󠁢󠁥󠁮󠁧󠁿 LONDON
                </span>
              </div>
              <div className="px-3 py-2 bg-[#F4FBF7] border-t-2 border-[#111827] text-xs font-display font-bold text-[#166534]">
                English Pavilion Ground
              </div>
            </div>
          </div>

          {/* Join by Room Code Box */}
          <div className="comic-card-gold p-5 flex-1 flex flex-col justify-between gap-4">
            <div>
              <h2 className="font-comic text-2xl text-[#111827] flex items-center gap-2">
                <Users className="w-5 h-5 text-[#B91C1C]" /> JOIN A FRIEND&apos;S ROOM
              </h2>
              <p className="text-xs text-[#374151] font-medium mt-0.5">
                Enter a 6-character code to jump straight into the multiplayer lobby, chat &amp; live bidding.
              </p>
            </div>
            <form onSubmit={handleJoinByCode} className="flex items-stretch gap-2.5">
              <input
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="ROOM CODE"
                maxLength={10}
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white border-2 border-[#111827] font-mono text-sm font-bold tracking-widest uppercase focus:outline-none focus:border-[#166534]"
              />
              <button
                type="submit"
                disabled={joining || !roomCode.trim()}
                className="comic-btn-green px-5 py-2.5 text-xs shrink-0 cursor-pointer"
              >
                {joining ? 'Joining...' : 'Join'} <ArrowRight className="w-4 h-4" />
              </button>
            </form>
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
            onClick={() => navigate(user ? '/host' : '/auth')}
            className="text-xs font-display font-bold text-[#B91C1C] hover:underline cursor-pointer uppercase"
          >
            + Open New Room
          </button>
        </div>

        {(data.openRooms || []).length === 0 ? (
          <div className="comic-card p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="text-sm font-medium text-[#374151]">
              No open lobbies right now. Launch a <strong>Quick Play vs AI</strong> room or create a custom room!
            </div>
            <button onClick={handleQuickSoloVsAI} className="comic-btn-green px-4 py-2 text-xs cursor-pointer">
              Launch Room Now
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
      {user && data.myRooms?.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-comic text-3xl text-[#166534]">YOUR ROOMS</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.myRooms.slice(0, 6).map((r) => (
              <div
                key={r.id}
                onClick={() => navigate(getRoomLink(r))}
                className="comic-card-turf comic-interactive p-4 cursor-pointer space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-display font-bold text-[#111827] text-sm">{r.name}</div>
                    <div className="text-xs font-mono text-[#4B5563]">#{r.room_code}</div>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-[#166534] text-[#FACC15] font-bold uppercase border border-[#111827]">
                    {r.status.replace('_', ' ')}
                  </span>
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

      {/* Hall of Fame with AI-Generated Trophy Art */}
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
                Start a Quick Play room or invite friends, complete the auction, and claim the inaugural comic trophy.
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
