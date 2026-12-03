import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Plus, Database } from 'lucide-react';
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-12">
      {/* Silver-Age Comic Hero (60% Silver + 30% Red + 10% Electric Yellow) */}
      <section className="comic-panel rounded-lg bg-[#EEF0F4] p-6 md:p-10 grid lg:grid-cols-12 gap-8 items-start border-t-8 border-t-[#B91C1C]">
        <div className="lg:col-span-7 space-y-5">
          <div className="inline-block px-3 py-1 rounded bg-[#FFE600] text-[#111216] border-2 border-[#111216] shadow-[2px_2px_0px_#111216] text-xs font-bold uppercase tracking-wider">
            Issue #01 · 2000–Present Cricket Era
          </div>
          <h1 className="font-display text-5xl md:text-6xl text-[#111216] leading-[1.02]">
            DRAFT THE ULTIMATE PLAYING XI ACROSS ERAS!
          </h1>
          <p className="text-[#374151] text-base max-w-2xl leading-relaxed">
            Step into the auction arena against seven rival owners. Bid in real time on 1,150+ verified
            legends and active stars within a ₹100 Crore purse, lock your 11-player lineup, and let the
            transparent stats engine crown the champion.
          </p>

          <div className="flex flex-wrap items-center gap-6 pt-3 pb-2">
            <button
              onClick={() => navigate(user ? '/host' : '/auth')}
              className="console-circle-yellow w-28 h-28 p-2 gap-1 cursor-pointer"
            >
              <Plus className="w-6 h-6 stroke-[2.75]" />
              <span className="text-[11px] leading-tight font-extrabold">Create Room</span>
            </button>
            <button
              onClick={() => navigate('/players')}
              className="console-circle-red w-28 h-28 p-2 gap-1 cursor-pointer"
            >
              <Database className="w-6 h-6 stroke-[2.25]" />
              <span className="text-[11px] leading-tight font-extrabold">Player Almanac</span>
            </button>
          </div>
        </div>

        {/* Join Panel */}
        <div className="lg:col-span-5 comic-panel rounded-lg bg-[#E2E5EC] p-6 space-y-4">
          <div>
            <h2 className="font-display text-3xl text-[#991B1B]">ENTER AUCTION ROOM</h2>
            <p className="text-xs text-[#4B5563] mt-1">
              Drop in the 6-character room code from your host to jump into the lobby or rejoin live bidding.
            </p>
          </div>
          <form onSubmit={handleJoinByCode} className="space-y-4">
            <div className="flex items-center gap-4">
              <input
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="ROOM CODE"
                maxLength={10}
                className="flex-1 min-w-0 px-3.5 py-3 rounded-md bg-white border-2 border-[#111216] text-[#111216] font-mono text-sm tracking-widest uppercase focus:outline-none focus:border-[#991B1B]"
              />
              <button
                type="submit"
                disabled={joining || !roomCode.trim()}
                className="console-circle-red w-18 h-18 shrink-0 text-[#FFE600] text-xs gap-0.5 cursor-pointer"
              >
                <ArrowRight className="w-4 h-4" />
                <span>{joining ? '...' : 'JOIN'}</span>
              </button>
            </div>
            {error && <p className="text-xs text-[#991B1B] font-bold">{error}</p>}
          </form>

          <div className="grid grid-cols-3 gap-3 pt-3 border-t-2 border-[#CBD2DC] text-center">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#4B5563] font-semibold">Teams</div>
              <div className="font-display text-2xl text-[#111216]">8</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#4B5563] font-semibold">Squad</div>
              <div className="font-display text-2xl text-[#111216]">16</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#4B5563] font-semibold">Purse</div>
              <div className="inline-block px-2 py-0.5 rounded bg-[#111216] font-display text-xl text-[#FFE600]">₹100 Cr</div>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Panel Comic Strip */}
      <section className="grid md:grid-cols-3 gap-5">
        <div className="comic-panel rounded-lg bg-[#EEF0F4] p-5 space-y-2 border-t-4 border-t-[#B91C1C]">
          <div className="inline-block px-2 py-0.5 rounded bg-[#991B1B] text-[#FFE600] font-mono text-xs font-bold">
            PANEL 01
          </div>
          <h3 className="font-display text-2xl text-[#111216]">SERVER-AUTHORITATIVE BIDDING</h3>
          <p className="text-sm text-[#374151] leading-relaxed">
            Atomic transactions enforce purse reserves, 16-player limits, anti-sniping extensions, and instant reconnect sync.
          </p>
        </div>
        <div className="comic-panel rounded-lg bg-[#EEF0F4] p-5 space-y-2 border-t-4 border-t-[#B91C1C]">
          <div className="inline-block px-2 py-0.5 rounded bg-[#991B1B] text-[#FFE600] font-mono text-xs font-bold">
            PANEL 02
          </div>
          <h3 className="font-display text-2xl text-[#111216]">1,150+ VERIFIED CRICKETERS</h3>
          <p className="text-sm text-[#374151] leading-relaxed">
            Real IPL, T20I, Domestic T20, and 2000+ ODI records computed from Cricsheet data. Missing fields stay marked unavailable.
          </p>
        </div>
        <div className="comic-panel rounded-lg bg-[#EEF0F4] p-5 space-y-2 border-t-4 border-t-[#B91C1C]">
          <div className="inline-block px-2 py-0.5 rounded bg-[#991B1B] text-[#FFE600] font-mono text-xs font-bold">
            PANEL 03
          </div>
          <h3 className="font-display text-2xl text-[#111216]">EXPLAINABLE RATING ENGINE</h3>
          <p className="text-sm text-[#374151] leading-relaxed">
            Scores Batting (30%), Bowling (30%), All-Round Depth (15%), Keeping (10%), and Balance (15%) with full audit notes.
          </p>
        </div>
      </section>

      {user && data.myRooms?.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-3xl text-[#111216]">YOUR AUCTION ROOMS</h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.myRooms.map((r) => (
              <div
                key={r.id}
                onClick={() => navigate(getRoomLink(r))}
                className="comic-panel rounded-lg bg-[#EEF0F4] hover:border-[#111216] p-4 cursor-pointer transition-colors space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-[#111216] text-sm">{r.name}</div>
                    <div className="text-xs text-[#4B5563] font-mono">Code: {r.room_code}</div>
                  </div>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-[#991B1B] text-[#FFE600] uppercase font-mono font-bold">
                    {r.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-[#374151] pt-2 border-t border-[#CBD2DC]">
                  <span>{r.joined_teams}/8 Teams · {formatCr(r.purse)}</span>
                  <span className="text-[#991B1B] font-bold uppercase">{r.is_host ? 'Host' : 'Owner'} →</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-4">
        <h2 className="font-display text-3xl text-[#111216]">CHAMPIONSHIP HONOURS BOARD</h2>
        {data.previousResults?.length === 0 ? (
          <div className="comic-panel-grey rounded-lg bg-[#EEF0F4] p-6 text-sm text-[#374151]">
            No completed championships recorded yet. Create a room to crown the inaugural champion!
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {data.previousResults.map((r) => {
              const champs = (r.standings || []).filter((s) => s.rank === 1);
              return (
                <div
                  key={r.id}
                  onClick={() => navigate(`/room/${r.id}/results`)}
                  className="comic-panel rounded-lg bg-[#EEF0F4] hover:border-[#111216] p-5 cursor-pointer space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#111216]">{r.name}</div>
                      <div className="text-xs text-[#4B5563]">Host: {r.host_username} · {r.room_code}</div>
                    </div>
                    <span className="text-xs px-2.5 py-1 rounded bg-[#FFE600] border border-[#111216] text-[#111216] font-bold">
                      Champion: {champs.map((c) => c.team_name).join(' & ')}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 pt-2 border-t border-[#CBD2DC]">
                    {(r.standings || []).slice(0, 4).map((s) => (
                      <div key={s.short_name} className="text-xs">
                        <div className="text-[#4B5563]">#{s.rank} {s.short_name}</div>
                        <div className="font-mono font-bold text-[#111216]">{Number(s.final_score).toFixed(1)}</div>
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
