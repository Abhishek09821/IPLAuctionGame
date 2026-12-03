import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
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
      {/* Editorial Hero */}
      <section className="rounded-lg border border-[#DCDFD8] bg-white p-6 md:p-10 grid lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-5">
          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[#166534]">
            Multiplayer Cricket Auction · 2000–Present Era
          </div>
          <h1 className="font-display text-4xl md:text-5xl font-bold text-[#14213D] leading-[1.1]">
            Assemble the strongest Playing XI across cricket eras.
          </h1>
          <p className="text-[#526071] text-base max-w-2xl leading-relaxed">
            Compete against seven franchise owners in a live, server-authoritative auction. Draft a 16-player
            squad from 1,150+ verified cricketers within a ₹100 Crore purse, finalize your Playing XI, and
            let the transparent statistics engine crown the champion.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              onClick={() => navigate(user ? '/host' : '/auth')}
              className="px-5 py-2.5 rounded-md bg-[#166534] hover:bg-[#14532D] text-white font-medium text-sm flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span>Create Auction Room</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => navigate('/players')}
              className="px-5 py-2.5 rounded-md bg-[#F7F8F5] hover:bg-[#EFEFE9] text-[#14213D] font-medium text-sm border border-[#D4D8CF] transition-colors cursor-pointer"
            >
              Browse Player Almanac
            </button>
          </div>
        </div>

        {/* Join Room Card */}
        <div className="lg:col-span-5 rounded-lg border border-[#DCDFD8] bg-[#FAFBF9] p-6 space-y-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#14213D]">Enter Auction Room</h2>
            <p className="text-xs text-[#526071] mt-1">
              Provide the 6-character room code from your host to join the lobby or resume play.
            </p>
          </div>
          <form onSubmit={handleJoinByCode} className="space-y-3">
            <input
              type="text"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              placeholder="ROOM CODE (E.G. A1B2C3)"
              maxLength={10}
              className="w-full px-3.5 py-2.5 rounded-md bg-white border border-[#CFD4CB] text-[#14213D] font-mono text-sm tracking-widest uppercase focus:outline-none focus:border-[#166534]"
            />
            {error && <p className="text-xs text-[#991B1B]">{error}</p>}
            <button
              type="submit"
              disabled={joining || !roomCode.trim()}
              className="w-full py-2.5 rounded-md bg-[#14213D] hover:bg-[#1D2D4F] disabled:opacity-40 text-white font-medium text-sm transition-colors cursor-pointer"
            >
              {joining ? 'Locating Room...' : 'Join Room'}
            </button>
          </form>

          <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[#DCDFD8] text-center">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#64707D]">Teams</div>
              <div className="font-display text-2xl font-bold text-[#14213D]">8</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#64707D]">Squad</div>
              <div className="font-display text-2xl font-bold text-[#14213D]">16</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#64707D]">Purse</div>
              <div className="font-display text-2xl font-bold text-[#14213D]">₹100 Cr</div>
            </div>
          </div>
        </div>
      </section>

      {/* Architectural Spec Strip */}
      <section className="grid md:grid-cols-3 gap-6 border-y border-[#DCDFD8] py-7">
        <div className="space-y-1.5">
          <div className="text-xs font-mono uppercase tracking-wider text-[#166534]">01 / Live Bidding</div>
          <h3 className="font-display text-xl font-semibold text-[#14213D]">Server-Authoritative Floor</h3>
          <p className="text-sm text-[#526071] leading-relaxed">
            Atomic transactions enforce purse reserves, 16-player limits, anti-sniping extensions, and instant state recovery.
          </p>
        </div>
        <div className="space-y-1.5">
          <div className="text-xs font-mono uppercase tracking-wider text-[#166534]">02 / Almanac Data</div>
          <h3 className="font-display text-xl font-semibold text-[#14213D]">1,150+ Verified Profiles</h3>
          <p className="text-sm text-[#526071] leading-relaxed">
            IPL, T20I, Domestic T20, and 2000+ ODI records computed from Cricsheet data. Missing fields stay marked unavailable.
          </p>
        </div>
        <div className="space-y-1.5">
          <div className="text-xs font-mono uppercase tracking-wider text-[#166534]">03 / Rating Engine</div>
          <h3 className="font-display text-xl font-semibold text-[#14213D]">Transparent Evaluation</h3>
          <p className="text-sm text-[#526071] leading-relaxed">
            Scores Batting (30%), Bowling (30%), All-Round Depth (15%), Keeping (10%), and Balance (15%) with full audit notes.
          </p>
        </div>
      </section>

      {/* User Rooms */}
      {user && data.myRooms?.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#14213D]">Your Auction Rooms</h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.myRooms.map((r) => (
              <div
                key={r.id}
                onClick={() => navigate(getRoomLink(r))}
                className="rounded-lg border border-[#DCDFD8] bg-white hover:border-[#166534] p-4 cursor-pointer transition-colors space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#14213D] text-sm">{r.name}</div>
                    <div className="text-xs text-[#64707D] font-mono">Code: {r.room_code}</div>
                  </div>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-[#EFEFE9] text-[#14213D] uppercase font-medium">
                    {r.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-[#526071] pt-2 border-t border-[#ECEEE8]">
                  <span>{r.joined_teams}/8 Teams · {formatCr(r.purse)}</span>
                  <span className="text-[#166534] font-semibold">{r.is_host ? 'Host' : 'Owner'} →</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Past Championship Ledger */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold text-[#14213D]">Championship Honours Board</h2>
        {data.previousResults?.length === 0 ? (
          <div className="rounded-lg border border-[#DCDFD8] bg-white p-6 text-sm text-[#526071]">
            No completed championships recorded yet. Create a room to crown the inaugural champion.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {data.previousResults.map((r) => {
              const champs = (r.standings || []).filter((s) => s.rank === 1);
              return (
                <div
                  key={r.id}
                  onClick={() => navigate(`/room/${r.id}/results`)}
                  className="rounded-lg border border-[#DCDFD8] bg-white hover:border-[#166534] p-5 cursor-pointer space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#14213D]">{r.name}</div>
                      <div className="text-xs text-[#64707D]">Host: {r.host_username} · {r.room_code}</div>
                    </div>
                    <span className="text-xs px-2.5 py-1 rounded bg-[#166534]/10 text-[#14532D] font-semibold">
                      Champion: {champs.map((c) => c.team_name).join(' & ')}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 pt-2 border-t border-[#ECEEE8]">
                    {(r.standings || []).slice(0, 4).map((s) => (
                      <div key={s.short_name} className="text-xs">
                        <div className="text-[#64707D]">#{s.rank} {s.short_name}</div>
                        <div className="font-mono font-semibold text-[#14213D]">{Number(s.final_score).toFixed(1)}</div>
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
