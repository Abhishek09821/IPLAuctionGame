import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Check, ArrowRight, Search, Trophy, Radio, Clock, SlidersHorizontal } from 'lucide-react';
import { apiFetch, formatCr } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getCountryFlag, getRoleMeta } from '../utils/playerMeta';
import { SkeletonBlock } from '../components/Skeleton';

export default function HostDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [myRooms, setMyRooms] = useState([]);
  const [previousResults, setPreviousResults] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [creating, setCreating] = useState(false);

  const [form, setForm] = useState({
    name: 'All-Time IPL Mega Auction',
    purse: 100,
    squad_size: 16,
    auction_player_limit: 150,
    min_base_price: 0.25,
    bid_timer_seconds: 20,
    anti_snipe_seconds: 5,
    bid_increment: 0.25,
    enforce_overseas_limit: true,
    max_overseas_xi: 4,
  });

  const [poolSearch, setPoolSearch] = useState('');
  const [catalogPlayers, setCatalogPlayers] = useState([]);
  const [poolMap, setPoolMap] = useState(new Map());
  const [savingPool, setSavingPool] = useState(false);
  const [error, setError] = useState('');

  const loadRooms = async () => {
    setLoadingRooms(true);
    try {
      const res = await apiFetch('/api/rooms');
      setMyRooms(res.myRooms || []);
      setPreviousResults(res.previousResults || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    loadRooms();
  }, [user]);

  useEffect(() => {
    apiFetch(`/api/players?limit=40&search=${encodeURIComponent(poolSearch)}&sort=rating_desc`)
      .then((res) => setCatalogPlayers(res.players || []))
      .catch(() => {});
  }, [poolSearch]);

  const loadRoomDetail = async (roomId) => {
    try {
      const state = await apiFetch(`/api/rooms/${roomId}`);
      setSelectedRoom(state);
      const nextMap = new Map();
      for (const lot of state.lots || []) {
        nextMap.set(lot.player_id, {
          id: lot.player_id,
          name: lot.name,
          country: lot.country,
          primary_role: lot.primary_role,
          calculated_rating: lot.calculated_rating,
          base_price: lot.base_price,
        });
      }
      setPoolMap(nextMap);
    } catch (e) {
      setError(e.message);
    }
  };

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      const state = await apiFetch('/api/rooms', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      const curated = await apiFetch(`/api/rooms/${state.room.id}/pool`, {
        method: 'POST',
        body: JSON.stringify({ autoCurate: true, limit: form.auction_player_limit }),
      });
      await loadRooms();
      await loadRoomDetail(curated.room.id);
      toast.success(`Room #${curated.room.room_code} created with ${curated.lots.length} players.`);
    } catch (e2) {
      setError(e2.message);
      toast.error(e2.message);
    } finally {
      setCreating(false);
    }
  };

  const handleAutoCurate = async (limitCount) => {
    if (!selectedRoom) return;
    setSavingPool(true);
    setError('');
    try {
      const updated = await apiFetch(`/api/rooms/${selectedRoom.room.id}/pool`, {
        method: 'POST',
        body: JSON.stringify({ autoCurate: true, limit: limitCount }),
      });
      await loadRoomDetail(updated.room.id);
      toast.success(`Curated ${updated.lots.length} players into auction pool.`);
    } catch (e2) {
      setError(e2.message);
      toast.error(e2.message);
    } finally {
      setSavingPool(false);
    }
  };

  const handleSaveManualPool = async () => {
    if (!selectedRoom) return;
    setSavingPool(true);
    setError('');
    try {
      const items = Array.from(poolMap.values()).map((p) => ({
        player_id: p.id,
        base_price: Number(p.base_price || 0.5),
      }));
      await apiFetch(`/api/rooms/${selectedRoom.room.id}/pool`, {
        method: 'POST',
        body: JSON.stringify({ items }),
      });
      await loadRoomDetail(selectedRoom.room.id);
      toast.success(`Saved ${items.length} players for room #${selectedRoom.room.room_code}.`);
    } catch (e2) {
      setError(e2.message);
      toast.error(e2.message);
    } finally {
      setSavingPool(false);
    }
  };

  const togglePlayerInPool = (p) => {
    const next = new Map(poolMap);
    if (next.has(p.id)) next.delete(p.id);
    else
      next.set(p.id, {
        id: p.id,
        name: p.name,
        country: p.country,
        primary_role: p.primary_role,
        calculated_rating: p.calculated_rating,
        base_price: p.base_price,
      });
    setPoolMap(next);
  };

  const openRoomRoute = (r) => {
    if (r.status === 'live' || r.status === 'paused') navigate(`/room/${r.id}/auction`);
    else if (r.status === 'xi_selection') navigate(`/room/${r.id}/xi`);
    else if (r.status === 'finished' || r.status === 'xi_locked') navigate(`/room/${r.id}/results`);
    else navigate(`/room/${r.id}/lobby`);
  };

  const ongoingRooms = myRooms.filter((r) => ['live', 'paused', 'xi_selection'].includes(r.status));
  const upcomingRooms = myRooms.filter((r) => r.status === 'lobby');

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center ms-animate-fade-up">
        <div className="ms-card-gold rounded-2xl p-8 space-y-5">
          <h1 className="font-display font-extrabold text-3xl text-[#F4F7FC]">Command Dashboard</h1>
          <p className="text-[#91A0B3] text-sm">Sign in to host auctions, curate custom player pools, and track ongoing rooms.</p>
          <button onClick={() => navigate('/auth')} className="ms-btn-primary px-6 py-3 text-sm cursor-pointer">
            Sign In to Continue
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8 ms-animate-fade-up">
      {/* Header Banner */}
      <div className="relative rounded-2xl overflow-hidden ms-surface p-6 sm:p-8 flex flex-wrap items-center justify-between gap-6">
        <img
          src="/assets/stadium-floodlights.webp"
          alt="Stadium Floodlights"
          className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
        />
        <div className="relative z-10 space-y-1.5">
          <div className="text-xs font-bold uppercase tracking-wider text-[#4DD6C8]">
            Midnight Stadium · Host Command Center
          </div>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#F4F7FC]">
            Auctions, Pools &amp; Franchise Hub
          </h1>
          <p className="text-sm text-[#91A0B3]">
            Configure auction budgets, curate 150–160 players, monitor live rooms, and revisit completed championships.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap gap-3">
          <button onClick={() => navigate('/players')} className="ms-btn-secondary px-4 py-2.5 text-xs cursor-pointer">
            Player Database
          </button>
          {selectedRoom && (
            <button
              onClick={() => navigate(`/room/${selectedRoom.room.id}/lobby`)}
              className="ms-btn-primary px-5 py-2.5 text-xs cursor-pointer"
            >
              Enter Selected Lobby <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Quick Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="ms-surface rounded-2xl p-4 space-y-1">
          <div className="text-xs text-[#91A0B3] flex items-center gap-1.5"><Radio className="w-3.5 h-3.5 text-[#4DD6C8]" /> Ongoing Auctions</div>
          <div className="font-num text-3xl font-extrabold text-[#4DD6C8]">{ongoingRooms.length}</div>
        </div>
        <div className="ms-surface rounded-2xl p-4 space-y-1">
          <div className="text-xs text-[#91A0B3] flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-[#B8F36B]" /> Open Lobbies</div>
          <div className="font-num text-3xl font-extrabold text-[#B8F36B]">{upcomingRooms.length}</div>
        </div>
        <div className="ms-surface rounded-2xl p-4 space-y-1">
          <div className="text-xs text-[#91A0B3] flex items-center gap-1.5"><Trophy className="w-3.5 h-3.5 text-[#E6BD70]" /> Completed Seasons</div>
          <div className="font-num text-3xl font-extrabold text-[#E6BD70]">{previousResults.length}</div>
        </div>
        <div className="ms-surface rounded-2xl p-4 space-y-1">
          <div className="text-xs text-[#91A0B3] flex items-center gap-1.5"><SlidersHorizontal className="w-3.5 h-3.5 text-[#91A0B3]" /> Curated Pool</div>
          <div className="font-num text-3xl font-extrabold text-[#F4F7FC]">{poolMap.size || form.auction_player_limit}</div>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-500/15 border border-red-400/40 text-red-200 text-sm font-medium">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Create Room Form */}
        <form onSubmit={handleCreateRoom} className="lg:col-span-5 ms-card-gold rounded-2xl p-6 space-y-5 h-fit">
          <h2 className="font-display font-extrabold text-xl text-[#F4F7FC] flex items-center gap-2">
            <Plus className="w-5 h-5 text-[#E6BD70]" /> Create New Auction Room
          </h2>
          <div className="space-y-3.5 text-sm">
            <div>
              <label className="text-xs text-[#91A0B3] font-semibold">Room Name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] focus:outline-none focus:border-[#B8F36B]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-[#91A0B3] font-semibold">Team Purse (₹ Cr)</label>
                <input
                  type="number"
                  value={form.purse}
                  onChange={(e) => setForm({ ...form, purse: Number(e.target.value) })}
                  className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] font-num font-bold focus:outline-none focus:border-[#B8F36B]"
                />
              </div>
              <div>
                <label className="text-xs text-[#91A0B3] font-semibold">Squad Size</label>
                <input
                  type="number"
                  min="11"
                  max="25"
                  value={form.squad_size}
                  onChange={(e) => setForm({ ...form, squad_size: Number(e.target.value) })}
                  className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] font-num font-bold focus:outline-none focus:border-[#B8F36B]"
                />
              </div>
              <div>
                <label className="text-xs text-[#91A0B3] font-semibold">Auction Pool Limit</label>
                <select
                  value={form.auction_player_limit}
                  onChange={(e) => setForm({ ...form, auction_player_limit: Number(e.target.value) })}
                  className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] font-num font-bold focus:outline-none focus:border-[#B8F36B]"
                >
                  <option value={150}>150 Players</option>
                  <option value={160}>160 Players</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-[#91A0B3] font-semibold">Min Base Price (₹ Cr)</label>
                <input
                  type="number"
                  step="0.05"
                  value={form.min_base_price}
                  onChange={(e) => setForm({ ...form, min_base_price: Number(e.target.value) })}
                  className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] font-num font-bold focus:outline-none focus:border-[#B8F36B]"
                />
              </div>
              <div>
                <label className="text-xs text-[#91A0B3] font-semibold">Bid Timer (sec)</label>
                <input
                  type="number"
                  min="5"
                  max="90"
                  value={form.bid_timer_seconds}
                  onChange={(e) => setForm({ ...form, bid_timer_seconds: Number(e.target.value) })}
                  className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] font-num font-bold focus:outline-none focus:border-[#B8F36B]"
                />
              </div>
              <div>
                <label className="text-xs text-[#91A0B3] font-semibold">Anti-Snipe Ext (sec)</label>
                <input
                  type="number"
                  min="0"
                  max="30"
                  value={form.anti_snipe_seconds}
                  onChange={(e) => setForm({ ...form, anti_snipe_seconds: Number(e.target.value) })}
                  className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] font-num font-bold focus:outline-none focus:border-[#B8F36B]"
                />
              </div>
              <div>
                <label className="text-xs text-[#91A0B3] font-semibold">Bid Increment (₹ Cr)</label>
                <input
                  type="number"
                  step="0.05"
                  value={form.bid_increment}
                  onChange={(e) => setForm({ ...form, bid_increment: Number(e.target.value) })}
                  className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] font-num font-bold focus:outline-none focus:border-[#B8F36B]"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs text-[#F4F7FC] font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.enforce_overseas_limit}
                    onChange={(e) => setForm({ ...form, enforce_overseas_limit: e.target.checked })}
                    className="accent-[#B8F36B]"
                  />
                  Max 4 Overseas in XI
                </label>
              </div>
            </div>
          </div>
          <button type="submit" disabled={creating} className="ms-btn-primary w-full py-3 text-sm cursor-pointer">
            {creating ? 'Creating Room...' : 'Create Room & Auto-Curate Pool'}
          </button>
        </form>

        {/* Right 7 Cols: Rooms & Pool Editor */}
        <div className="lg:col-span-7 space-y-6">
          <div className="ms-surface rounded-2xl p-6 space-y-4">
            <h2 className="font-display font-extrabold text-xl text-[#F4F7FC]">Your Rooms &amp; Active Floor</h2>
            {loadingRooms ? (
              <div className="space-y-3">
                <SkeletonBlock className="h-16 w-full rounded-xl" />
                <SkeletonBlock className="h-16 w-full rounded-xl" />
              </div>
            ) : myRooms.length === 0 ? (
              <p className="text-sm text-[#91A0B3]">No rooms created or joined yet. Create your first auction room on the left.</p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {myRooms.map((r) => (
                  <div
                    key={r.id}
                    className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                      selectedRoom?.room?.id === r.id
                        ? 'border-[#E6BD70]/60 bg-[#E6BD70]/10'
                        : 'border-white/10 bg-[#080F1C]/65 hover:border-white/25'
                    }`}
                  >
                    <div>
                      <div className="font-display font-bold text-[#F4F7FC] text-sm">{r.name}</div>
                      <div className="text-xs text-[#91A0B3] mt-1 flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-[#1B2A3D] text-[#4DD6C8] font-num font-bold">
                          #{r.room_code}
                        </span>
                        <span>{r.joined_teams}/8 Franchises</span>
                        <span className="text-[#E6BD70] font-num font-semibold">{formatCr(r.purse)}</span>
                        <span className="uppercase text-[11px] font-bold text-[#F4F7FC]">{r.status.replace('_', ' ')}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {r.is_host && r.status === 'lobby' && (
                        <button
                          onClick={() => loadRoomDetail(r.id)}
                          className="ms-btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                        >
                          Edit Pool
                        </button>
                      )}
                      <button
                        onClick={() => openRoomRoute(r)}
                        className="ms-btn-primary px-3.5 py-1.5 text-xs cursor-pointer"
                      >
                        Open <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {selectedRoom && (
            <div className="ms-surface rounded-2xl p-6 space-y-4 ms-animate-fade-in">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display font-extrabold text-xl text-[#E6BD70]">
                    Pool Curator: {selectedRoom.room.name} ({poolMap.size})
                  </h3>
                  <p className="text-xs text-[#91A0B3]">
                    Curate 150 or 160 players and tune custom base auction prices.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => handleAutoCurate(150)}
                    disabled={savingPool}
                    className="ms-btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                  >
                    Curate 150
                  </button>
                  <button
                    onClick={() => handleAutoCurate(160)}
                    disabled={savingPool}
                    className="ms-btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                  >
                    Curate 160
                  </button>
                  <button
                    onClick={handleSaveManualPool}
                    disabled={savingPool}
                    className="ms-btn-gold px-4 py-1.5 text-xs cursor-pointer"
                  >
                    Save ({poolMap.size})
                  </button>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#91A0B3] absolute left-3 top-2.5" />
                    <input
                      value={poolSearch}
                      onChange={(e) => setPoolSearch(e.target.value)}
                      placeholder="Add/remove players from database..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#080F1C] border border-white/15 text-xs text-[#F4F7FC] focus:outline-none focus:border-[#B8F36B]"
                    />
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-white/5 rounded-xl border border-white/10 bg-[#080F1C]/75">
                    {catalogPlayers.map((p) => {
                      const inPool = poolMap.has(p.id);
                      const rm = getRoleMeta(p.primary_role);
                      return (
                        <div
                          key={p.id}
                          onClick={() => togglePlayerInPool(p)}
                          className="px-3 py-2.5 flex items-center justify-between text-xs hover:bg-[#1B2A3D]/60 cursor-pointer"
                        >
                          <div>
                            <div className="font-semibold text-[#F4F7FC]">{p.name}</div>
                            <div className="text-[11px] text-[#91A0B3]">
                              {getCountryFlag(p.country)} {p.country} · <span style={{ color: rm.accentHex }}>{p.primary_role}</span> · Rtg {p.calculated_rating ?? 'N/A'}
                            </div>
                          </div>
                          <span
                            className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                              inPool ? 'bg-[#B8F36B] border-[#B8F36B] text-[#080F1C]' : 'border-white/20'
                            }`}
                          >
                            {inPool && <Check className="w-3.5 h-3.5" />}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#91A0B3] py-1">
                    Selected Pool &amp; Base Price (₹ Cr)
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-white/5 rounded-xl border border-white/10 bg-[#080F1C]/75">
                    {Array.from(poolMap.values()).map((p) => (
                      <div key={p.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="text-[#F4F7FC] font-semibold truncate">{p.name}</div>
                          <div className="text-[11px] text-[#91A0B3]">{p.primary_role}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            type="number"
                            step="0.25"
                            min={selectedRoom.room.min_base_price}
                            value={p.base_price}
                            onChange={(e) => {
                              const next = new Map(poolMap);
                              next.set(p.id, { ...p, base_price: Number(e.target.value) });
                              setPoolMap(next);
                            }}
                            className="w-16 px-2 py-1 rounded-lg bg-[#101C2C] border border-white/15 text-right font-num text-[#E6BD70] font-bold focus:outline-none focus:border-[#B8F36B]"
                          />
                          <button
                            type="button"
                            onClick={() => togglePlayerInPool(p)}
                            className="text-[#91A0B3] hover:text-red-400 cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Previous Results Quick Strip */}
          {previousResults.length > 0 && (
            <div className="ms-surface rounded-2xl p-6 space-y-3">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#E6BD70]" />
                <h3 className="font-display font-bold text-base text-[#F4F7FC]">Recent Champions</h3>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {previousResults.slice(0, 4).map((r) => {
                  const champs = (r.standings || []).filter((s) => s.rank === 1);
                  return (
                    <div
                      key={r.id}
                      onClick={() => navigate(`/room/${r.id}/results`)}
                      className="rounded-xl bg-[#080F1C]/70 border border-white/10 hover:border-[#E6BD70]/50 p-3.5 cursor-pointer transition-colors"
                    >
                      <div className="text-xs font-bold text-[#F4F7FC] truncate">{r.name}</div>
                      <div className="text-xs text-[#E6BD70] font-semibold mt-0.5 truncate">
                        {champs.map((c) => c.team_name).join(' & ')} · {Number(champs[0]?.final_score || 0).toFixed(1)} pts
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
