import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Gavel, ArrowRight, Trophy, ShieldCheck, BarChart3, Users } from 'lucide-react';
import { apiFetch, formatCr } from '../api';
import { useAuth } from '../context/AuthContext';

export default function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [roomCode, setRoomCode] = useState('');
  const [data, setData] = useState({ myRooms: [], previousResults: [] });
  const [error, setError] = useState('');
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    apiFetch('/api/rooms')
      .then(setData)
      .catch(() => {});
  }, [user]);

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

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-10">
      {/* Hero */}
      <section className="rounded-2xl border border-slate-800 bg-[#0d1422] p-6 md:p-10 grid lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold uppercase tracking-wider">
            <Gavel className="w-3.5 h-3.5" />
            2000–Present Era · 8 Franchises · ₹100 Cr Purse
          </div>
          <h1 className="font-display text-4xl md:text-5xl font-extrabold tracking-tight text-white uppercase leading-[1.05]">
            All-Time IPL Auction
          </h1>
          <p className="text-slate-300 text-base md:text-lg max-w-2xl leading-relaxed">
            Bid in real time against seven rival owners across 1,150+ cricketers from every era since 2000.
            Assemble a 16-player squad, submit your optimal Playing XI, and let the transparent statistical
            rating engine crown the champion.
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              onClick={() => navigate(user ? '/host' : '/auth')}
              className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span>Create Auction Room</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => navigate('/players')}
              className="px-5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm border border-slate-700 transition-colors cursor-pointer"
            >
              Explore 1,150+ Players
            </button>
          </div>
        </div>

        {/* Join Room Card */}
        <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#080c14] p-6 space-y-4">
          <h2 className="font-display text-xl font-bold uppercase tracking-wide text-white">
            Join an Auction Room
          </h2>
          <p className="text-xs text-slate-400">
            Enter the 6-character room code shared by your host to enter the franchise lobby or rejoin an active auction.
          </p>
          <form onSubmit={handleJoinByCode} className="space-y-3">
            <input
              type="text"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              placeholder="ROOM CODE (E.G. A1B2C3)"
              maxLength={10}
              className="w-full px-4 py-3 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono tracking-widest uppercase focus:outline-none focus:border-amber-500"
            />
            {error && <p className="text-xs text-rose-400">{error}</p>}
            <button
              type="submit"
              disabled={joining || !roomCode.trim()}
              className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
            >
              {joining ? 'Locating Room...' : 'Enter Room'}
            </button>
          </form>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800/80 text-center">
            <div className="p-2 rounded bg-slate-900/60">
              <div className="text-xs text-slate-400">Teams</div>
              <div className="font-display text-lg font-bold text-white">8</div>
            </div>
            <div className="p-2 rounded bg-slate-900/60">
              <div className="text-xs text-slate-400">Squad</div>
              <div className="font-display text-lg font-bold text-white">16</div>
            </div>
            <div className="p-2 rounded bg-slate-900/60">
              <div className="text-xs text-slate-400">Playing XI</div>
              <div className="font-display text-lg font-bold text-white">11</div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Pillars */}
      <section className="grid md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#0d1422] p-5 space-y-2">
          <ShieldCheck className="w-5 h-5 text-emerald-400" />
          <h3 className="font-semibold text-white">Server-Authoritative Bidding</h3>
          <p className="text-sm text-slate-400">
            Atomic PostgreSQL transactions enforce purse reserves, 16-player caps, anti-sniping timer extensions, and safe reconnection.
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0d1422] p-5 space-y-2">
          <Users className="w-5 h-5 text-sky-400" />
          <h3 className="font-semibold text-white">1,150+ Verified Players</h3>
          <p className="text-sm text-slate-400">
            Real IPL, T20I, Domestic T20, and 2000+ ODI statistics computed from Cricsheet match records. Missing stats stay marked unavailable.
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0d1422] p-5 space-y-2">
          <BarChart3 className="w-5 h-5 text-amber-400" />
          <h3 className="font-semibold text-white">Explainable Rating Engine</h3>
          <p className="text-sm text-slate-400">
            Evaluates Batting (30%), Bowling (30%), All-Rounder Depth (15%), Wicketkeeping (10%), and Team Balance (15%) with zero double-counting.
          </p>
        </div>
      </section>

      {/* My Active & Recent Rooms */}
      {user && data.myRooms?.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-bold uppercase text-white">Your Auction Rooms</h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.myRooms.map((r) => (
              <div
                key={r.id}
                onClick={() => navigate(getRoomLink(r))}
                className="rounded-xl border border-slate-800 bg-[#0d1422] hover:border-amber-500/40 p-4 cursor-pointer transition-colors space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-white">{r.name}</div>
                    <div className="text-xs text-slate-400 font-mono">Code: {r.room_code}</div>
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-amber-300 uppercase font-medium">
                    {r.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-slate-800">
                  <span>{r.joined_teams}/8 Teams · {formatCr(r.purse)}</span>
                  <span className="text-amber-400 font-medium">{r.is_host ? 'Host' : 'Owner'} →</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Previous Game Results */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-amber-400" />
          <h2 className="font-display text-2xl font-bold uppercase text-white">Previous Championship Results</h2>
        </div>
        {data.previousResults?.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-[#0d1422] p-6 text-sm text-slate-400">
            No completed championships yet. Create a room and crown the first All-Time IPL Auction champion.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {data.previousResults.map((r) => {
              const champs = (r.standings || []).filter((s) => s.rank === 1);
              return (
                <div
                  key={r.id}
                  onClick={() => navigate(`/room/${r.id}/results`)}
                  className="rounded-xl border border-slate-800 bg-[#0d1422] hover:border-amber-500/40 p-5 cursor-pointer space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-white">{r.name}</div>
                      <div className="text-xs text-slate-400">Host: {r.host_username} · Code: {r.room_code}</div>
                    </div>
                    <span className="text-xs px-2.5 py-1 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
                      Champion: {champs.map((c) => c.team_name).join(' & ')}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-800/80">
                    {(r.standings || []).slice(0, 4).map((s) => (
                      <div key={s.short_name} className="text-xs">
                        <div className="text-slate-400">#{s.rank} {s.short_name}</div>
                        <div className="font-mono font-semibold text-slate-200">{Number(s.final_score).toFixed(1)}</div>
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

