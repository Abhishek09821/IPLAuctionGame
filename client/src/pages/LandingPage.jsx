import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Gavel, Database, Trophy, Flame, Shield } from 'lucide-react';
import { apiFetch, formatCr } from '../api';
import { useAuth } from '../context/AuthContext';

const SHOWCASE_LOTS = [
  {
    name: 'VIRAT KOHLI',
    country: 'India',
    role: 'Batter',
    rating: '74.1',
    bid: 18.5,
    bidder: 'Mumbai Kings (MUK)',
    rival: 'Chennai Super Stars',
    timer: 14,
  },
  {
    name: 'JASPRIT BUMRAH',
    country: 'India',
    role: 'Fast Bowler',
    rating: '75.5',
    bid: 17.25,
    bidder: 'Bangalore Challengers (BGC)',
    rival: 'Delhi Capitals XI',
    timer: 9,
  },
  {
    name: 'MS DHONI',
    country: 'India',
    role: 'Wicketkeeper',
    rating: '70.2',
    bid: 15.0,
    bidder: 'Chennai Super Stars (CSS)',
    rival: 'Rajasthan Royals XI',
    timer: 11,
  },
];

export default function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [roomCode, setRoomCode] = useState('');
  const [data, setData] = useState({ myRooms: [], previousResults: [] });
  const [error, setError] = useState('');
  const [joining, setJoining] = useState(false);
  const [lotIdx, setLotIdx] = useState(0);
  const [demoBid, setDemoBid] = useState(SHOWCASE_LOTS[0].bid);
  const [demoTimer, setDemoTimer] = useState(SHOWCASE_LOTS[0].timer);

  useEffect(() => {
    apiFetch('/api/rooms')
      .then(setData)
      .catch(() => {});
  }, [user]);

  // Animated live auction stage preview cycle
  useEffect(() => {
    const iv = setInterval(() => {
      setDemoTimer((t) => {
        if (t <= 4) {
          setLotIdx((prev) => {
            const next = (prev + 1) % SHOWCASE_LOTS.length;
            setDemoBid(SHOWCASE_LOTS[next].bid);
            return next;
          });
          return 15;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, []);

  const handleJoinByCode = async (e) => {
    e.preventDefault();
    setError('');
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
      setError(err.message);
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

  const activeShowcase = SHOWCASE_LOTS[lotIdx];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      {/* Main Gaming Auction Hero */}
      <section className="grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Left 7 Cols: Hero Stage & Circular Console Triggers */}
        <div className="lg:col-span-7 arena-panel hud-chamfer rounded-xl p-6 md:p-9 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#FBBF24] text-xs font-mono uppercase tracking-wider">
              <Gavel className="w-3.5 h-3.5 animate-gavel" />
              Live Cricket Bidding Arena · 2000–2026 Legends
            </div>
            <h1 className="font-display text-4xl md:text-6xl font-bold text-white uppercase leading-[1.02]">
              OUTBID RIVALS.
              <span className="block text-[#FBBF24]">BUILD THE CHAMPION XI.</span>
            </h1>
            <p className="text-slate-300 text-sm md:text-base max-w-2xl leading-relaxed">
              Enter the real-time 8-franchise IPL auction floor. Manage a ₹100 Crore purse, lock heads
              over 1,150+ era-spanning superstars in anti-snipe bidding wars, draft 16 players, and
              let the statistical rating engine crown the champion.
            </p>
          </div>

          {/* Circular Arcade Console Action Deck */}
          <div className="flex flex-wrap items-center gap-6 pt-2">
            <button
              onClick={() => navigate(user ? '/host' : '/auth')}
              className="console-circle-yellow w-28 h-28 p-2 gap-1.5 cursor-pointer"
            >
              <Gavel className="w-6 h-6" />
              <span className="text-[11px] leading-tight">Host Auction</span>
            </button>
            <button
              onClick={() => navigate('/players')}
              className="console-circle-red w-28 h-28 p-2 gap-1.5 cursor-pointer"
            >
              <Database className="w-6 h-6" />
              <span className="text-[11px] leading-tight">Player Vault</span>
            </button>
            <div className="hidden sm:flex flex-col gap-1 text-xs font-mono text-slate-300 border-l border-slate-700 pl-5">
              <span className="text-[#22D3EE] font-bold">ARENA SPECIFICATIONS</span>
              <span>• 8 Franchises · ₹100.00 Cr Purse</span>
              <span>• 150–160 Lot Pool · 20s Hammer Timer</span>
              <span>• Transparent 5-Pillar Rating Engine</span>
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Live Auction Preview Card + Room Entry Console */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* Interactive Live Auction Preview Widget */}
          <div className="arena-panel-gold rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#E11D48] text-white font-bold uppercase">
                <Flame className="w-3.5 h-3.5" /> On The Block (Preview)
              </span>
              <span className={`font-bold text-sm ${demoTimer <= 5 ? 'text-[#F43F5E]' : 'text-[#22D3EE]'}`}>
                {demoTimer}s LEFT
              </span>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-[11px] font-mono text-[#22D3EE] uppercase">
                  {activeShowcase.country} · {activeShowcase.role}
                </div>
                <div className="font-display text-3xl font-bold text-white leading-tight">
                  {activeShowcase.name}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Player Rating: <strong className="text-[#FBBF24] font-mono">{activeShowcase.rating}</strong>
                </div>
              </div>
              <div className="text-right bg-[#07090F] border border-[#F59E0B]/40 rounded-lg px-3.5 py-2">
                <div className="text-[10px] font-mono uppercase text-slate-400">Current Bid</div>
                <div className="font-mono text-2xl font-bold text-[#FBBF24] tabular-nums">
                  ₹{demoBid.toFixed(2)} Cr
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800 text-xs">
              <span className="text-slate-300 truncate">
                Leading: <strong className="text-white">{activeShowcase.bidder}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setDemoBid((b) => Math.round((b + 0.25) * 100) / 100);
                  setDemoTimer((t) => Math.max(t, 6));
                }}
                className="console-btn-yellow px-3 py-1 text-[11px] cursor-pointer shrink-0"
              >
                Test Bid +₹0.25 Cr
              </button>
            </div>
          </div>

          {/* Join Auction Arena by Room Code */}
          <div className="arena-panel rounded-xl p-5 space-y-4 flex-1 flex flex-col justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-white uppercase flex items-center gap-2">
                <Shield className="w-5 h-5 text-[#22D3EE]" /> Join Auction Room
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Enter your host&apos;s 6-character code to claim a franchise slot or reconnect.
              </p>
            </div>
            <form onSubmit={handleJoinByCode} className="space-y-3">
              <div className="flex items-center gap-4">
                <input
                  type="text"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="ROOM CODE"
                  maxLength={10}
                  className="flex-1 min-w-0 px-3.5 py-3 rounded-lg bg-[#07090F] border border-slate-700 text-white font-mono text-sm tracking-widest uppercase focus:outline-none focus:border-[#F59E0B]"
                />
                <button
                  type="submit"
                  disabled={joining || !roomCode.trim()}
                  className="console-circle-red w-18 h-18 shrink-0 text-xs gap-0.5 cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>{joining ? '...' : 'JOIN'}</span>
                </button>
              </div>
              {error && <p className="text-xs text-[#F43F5E] font-semibold">{error}</p>}
            </form>

            <div className="grid grid-cols-4 gap-2 pt-3 border-t border-slate-800 text-center text-xs">
              <div className="p-2 rounded bg-[#07090F]/80 border border-slate-800">
                <div className="text-[10px] text-slate-400">TEAMS</div>
                <div className="font-display text-lg font-bold text-white">8</div>
              </div>
              <div className="p-2 rounded bg-[#07090F]/80 border border-slate-800">
                <div className="text-[10px] text-slate-400">SQUAD</div>
                <div className="font-display text-lg font-bold text-white">16</div>
              </div>
              <div className="p-2 rounded bg-[#07090F]/80 border border-slate-800">
                <div className="text-[10px] text-slate-400">XI</div>
                <div className="font-display text-lg font-bold text-[#22D3EE]">11</div>
              </div>
              <div className="p-2 rounded bg-[#07090F]/80 border border-slate-800">
                <div className="text-[10px] text-slate-400">PURSE</div>
                <div className="font-display text-lg font-bold text-[#FBBF24]">100Cr</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Stage Game Loop */}
      <section className="grid md:grid-cols-3 gap-5">
        <div className="arena-panel rounded-xl p-5 space-y-2 border-t-2 border-t-[#22D3EE]">
          <div className="text-xs font-mono font-bold text-[#22D3EE]">STAGE 01 // DRAFT POOL</div>
          <h3 className="font-display text-xl font-bold text-white uppercase">1,150+ Era Cricketers</h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            Real Cricsheet IPL, T20I, Domestic T20, and 2000+ ODI numbers. Host curates 150–160 lots with custom base prices.
          </p>
        </div>
        <div className="arena-panel rounded-xl p-5 space-y-2 border-t-2 border-t-[#F59E0B]">
          <div className="text-xs font-mono font-bold text-[#FBBF24]">STAGE 02 // LIVE BID WAR</div>
          <h3 className="font-display text-xl font-bold text-white uppercase">Atomic Gavel & Anti-Snipe</h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            Server-authoritative bidding enforces purse reserves, 16-player caps, Round 2 unsold re-auctions, and reconnect state sync.
          </p>
        </div>
        <div className="arena-panel rounded-xl p-5 space-y-2 border-t-2 border-t-[#E11D48]">
          <div className="text-xs font-mono font-bold text-[#F43F5E]">STAGE 03 // XI SHOWDOWN</div>
          <h3 className="font-display text-xl font-bold text-white uppercase">Explainable Champion Engine</h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            Drag-and-drop your best Playing XI, designate Captain & Keeper, and compete on Batting, Bowling, Keeping & Balance scores.
          </p>
        </div>
      </section>

      {/* User Rooms */}
      {user && data.myRooms?.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold uppercase text-[#FBBF24]">Your Active & Past Rooms</h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.myRooms.map((r) => (
              <div
                key={r.id}
                onClick={() => navigate(getRoomLink(r))}
                className="arena-panel rounded-xl hover:border-[#F59E0B] p-4 cursor-pointer transition-colors space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-white text-sm">{r.name}</div>
                    <div className="text-xs text-slate-400 font-mono">Code: {r.room_code}</div>
                  </div>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#FBBF24] uppercase font-mono font-bold">
                    {r.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-300 pt-2 border-t border-slate-800">
                  <span>{r.joined_teams}/8 Teams · {formatCr(r.purse)}</span>
                  <span className="text-[#22D3EE] font-bold uppercase">{r.is_host ? 'Host' : 'Owner'} →</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Hall of Fame */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-[#FBBF24]" />
          <h2 className="font-display text-2xl font-bold uppercase text-white">Championship Hall of Fame</h2>
        </div>
        {data.previousResults?.length === 0 ? (
          <div className="arena-panel rounded-xl p-6 text-sm text-slate-300">
            No completed championships recorded yet. Host an auction room to crown the inaugural champion.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {data.previousResults.map((r) => {
              const champs = (r.standings || []).filter((s) => s.rank === 1);
              return (
                <div
                  key={r.id}
                  onClick={() => navigate(`/room/${r.id}/results`)}
                  className="arena-panel rounded-xl hover:border-[#F59E0B] p-5 cursor-pointer space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-white">{r.name}</div>
                      <div className="text-xs text-slate-400">Host: {r.host_username} · {r.room_code}</div>
                    </div>
                    <span className="text-xs px-2.5 py-1 rounded bg-[#F59E0B] text-[#07090F] font-bold">
                      Champion: {champs.map((c) => c.team_name).join(' & ')}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-800">
                    {(r.standings || []).slice(0, 4).map((s) => (
                      <div key={s.short_name} className="text-xs">
                        <div className="text-slate-400">#{s.rank} {s.short_name}</div>
                        <div className="font-mono font-bold text-white">{Number(s.final_score).toFixed(1)}</div>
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
