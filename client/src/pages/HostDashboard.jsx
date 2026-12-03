import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Check, ArrowRight, Search } from 'lucide-react';
import { apiFetch, formatCr } from '../api';
import { useAuth } from '../context/AuthContext';

export default function HostDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [myRooms, setMyRooms] = useState([]);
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
  const [notice, setNotice] = useState('');

  const loadRooms = async () => {
    try {
      const res = await apiFetch('/api/rooms');
      setMyRooms(res.myRooms || []);
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    if (user) loadRooms();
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
    setNotice('');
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
      setNotice(`Room ${curated.room.room_code} created with ${curated.lots.length} curated players.`);
    } catch (e2) {
      setError(e2.message);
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
      setNotice(`Curated ${updated.lots.length} players into auction pool.`);
    } catch (e2) {
      setError(e2.message);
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
      setNotice(`Saved ${items.length} players and base prices to room ${selectedRoom.room.room_code}.`);
    } catch (e2) {
      setError(e2.message);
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

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-4xl text-[#FFE600]">HOST CONSOLE</h1>
        <p className="text-[#A1A1AA] text-sm">Sign in to create and manage All-Time IPL Auction rooms.</p>
        <button
          onClick={() => navigate('/auth')}
          className="comic-btn px-5 py-2.5 rounded-md bg-[#FFE600] text-[#111216] font-bold text-sm uppercase cursor-pointer"
        >
          Sign In to Continue
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="border-b-2 border-[#B91C1C] pb-4">
        <div className="text-xs font-mono uppercase tracking-wider text-[#FFE600] font-bold">Auction Administration</div>
        <h1 className="font-display text-4xl text-[#F4F4F5]">HOST COMMAND CONSOLE</h1>
        <p className="text-sm text-[#A1A1AA]">
          Configure auction parameters, select 150–160 players, set base prices, and open rooms.
        </p>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-md bg-[#111216] border-2 border-[#EF4444] text-[#FCA5A5] text-sm font-semibold">
          {error}
        </div>
      )}
      {notice && (
        <div className="px-4 py-2.5 rounded-md bg-[#FFE600]/15 border-2 border-[#FFE600] text-[#FFE600] text-sm font-semibold">
          {notice}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleCreateRoom}
          className="lg:col-span-5 comic-panel rounded-lg bg-[#212329] p-5 space-y-4 h-fit border-t-4 border-t-[#B91C1C]"
        >
          <h2 className="font-display text-2xl text-[#FFE600] flex items-center gap-2">
            <Plus className="w-5 h-5" /> CREATE NEW AUCTION ROOM
          </h2>
          <div className="space-y-3 text-sm">
            <div>
              <label className="text-xs text-[#D4D4D8]">Room Name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full mt-1 px-3 py-2 rounded-md bg-[#111216] border-2 border-[#3F3F46] text-[#F4F4F5]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-[#D4D4D8]">Team Purse (₹ Cr)</label>
                <input
                  type="number"
                  value={form.purse}
                  onChange={(e) => setForm({ ...form, purse: Number(e.target.value) })}
                  className="w-full mt-1 px-3 py-2 rounded-md bg-[#111216] border-2 border-[#3F3F46] text-[#F4F4F5] font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-[#D4D4D8]">Squad Size</label>
                <input
                  type="number"
                  min="11"
                  max="25"
                  value={form.squad_size}
                  onChange={(e) => setForm({ ...form, squad_size: Number(e.target.value) })}
                  className="w-full mt-1 px-3 py-2 rounded-md bg-[#111216] border-2 border-[#3F3F46] text-[#F4F4F5] font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-[#D4D4D8]">Auction Pool Limit</label>
                <select
                  value={form.auction_player_limit}
                  onChange={(e) => setForm({ ...form, auction_player_limit: Number(e.target.value) })}
                  className="w-full mt-1 px-3 py-2 rounded-md bg-[#111216] border-2 border-[#3F3F46] text-[#F4F4F5] font-mono"
                >
                  <option value={150}>150 Players</option>
                  <option value={160}>160 Players</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-[#D4D4D8]">Min Base Price (₹ Cr)</label>
                <input
                  type="number"
                  step="0.05"
                  value={form.min_base_price}
                  onChange={(e) => setForm({ ...form, min_base_price: Number(e.target.value) })}
                  className="w-full mt-1 px-3 py-2 rounded-md bg-[#111216] border-2 border-[#3F3F46] text-[#F4F4F5] font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-[#D4D4D8]">Bid Timer (sec)</label>
                <input
                  type="number"
                  min="5"
                  max="90"
                  value={form.bid_timer_seconds}
                  onChange={(e) => setForm({ ...form, bid_timer_seconds: Number(e.target.value) })}
                  className="w-full mt-1 px-3 py-2 rounded-md bg-[#111216] border-2 border-[#3F3F46] text-[#F4F4F5] font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-[#D4D4D8]">Anti-Snipe Ext (sec)</label>
                <input
                  type="number"
                  min="0"
                  max="30"
                  value={form.anti_snipe_seconds}
                  onChange={(e) => setForm({ ...form, anti_snipe_seconds: Number(e.target.value) })}
                  className="w-full mt-1 px-3 py-2 rounded-md bg-[#111216] border-2 border-[#3F3F46] text-[#F4F4F5] font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-[#D4D4D8]">Bid Increment (₹ Cr)</label>
                <input
                  type="number"
                  step="0.05"
                  value={form.bid_increment}
                  onChange={(e) => setForm({ ...form, bid_increment: Number(e.target.value) })}
                  className="w-full mt-1 px-3 py-2 rounded-md bg-[#111216] border-2 border-[#3F3F46] text-[#F4F4F5] font-mono"
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 text-xs text-[#F4F4F5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.enforce_overseas_limit}
                    onChange={(e) => setForm({ ...form, enforce_overseas_limit: e.target.checked })}
                  />
                  Max 4 Overseas in XI
                </label>
              </div>
            </div>
          </div>
          <button
            type="submit"
            disabled={creating}
            className="comic-btn w-full py-2.5 rounded-md bg-[#FFE600] hover:bg-[#FEF08A] text-[#111216] font-bold text-sm uppercase tracking-wide cursor-pointer"
          >
            {creating ? 'Creating Room...' : 'Create Room & Curate Pool'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-5">
          <div className="comic-panel rounded-lg bg-[#212329] p-5 space-y-3">
            <h2 className="font-display text-2xl text-[#F4F4F5]">YOUR ROOMS & HISTORY</h2>
            {myRooms.length === 0 ? (
              <p className="text-sm text-[#A1A1AA]">No rooms created or joined yet.</p>
            ) : (
              <div className="space-y-2">
                {myRooms.map((r) => (
                  <div
                    key={r.id}
                    className={`rounded-md border-2 p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                      selectedRoom?.room?.id === r.id
                        ? 'border-[#FFE600] bg-[#991B1B]/30'
                        : 'border-[#3F3F46] bg-[#111216]'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-[#F4F4F5] text-sm">{r.name}</div>
                      <div className="text-xs text-[#A1A1AA]">
                        Code: <span className="font-mono text-[#FFE600] font-bold">{r.room_code}</span> ·{' '}
                        {r.joined_teams}/8 Teams · {formatCr(r.purse)} ·{' '}
                        <span className="uppercase">{r.status.replace('_', ' ')}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {r.is_host && r.status === 'lobby' && (
                        <button
                          onClick={() => loadRoomDetail(r.id)}
                          className="comic-btn px-3 py-1.5 rounded-md bg-[#991B1B] hover:bg-[#B91C1C] text-xs text-[#F4F4F5] font-bold cursor-pointer"
                        >
                          Manage Pool
                        </button>
                      )}
                      <button
                        onClick={() => {
                          if (r.status === 'live' || r.status === 'paused') navigate(`/room/${r.id}/auction`);
                          else if (r.status === 'xi_selection') navigate(`/room/${r.id}/xi`);
                          else if (r.status === 'finished' || r.status === 'xi_locked') navigate(`/room/${r.id}/results`);
                          else navigate(`/room/${r.id}/lobby`);
                        }}
                        className="comic-btn px-3 py-1.5 rounded-md bg-[#FFE600] hover:bg-[#FEF08A] text-[#111216] font-bold text-xs flex items-center gap-1 cursor-pointer"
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
            <div className="comic-panel rounded-lg bg-[#212329] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-2xl text-[#FFE600]">
                    AUCTION POOL: {selectedRoom.room.name} ({poolMap.size} SELECTED)
                  </h3>
                  <p className="text-xs text-[#A1A1AA]">
                    Select 150 or 160 players and customize individual base auction prices.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => handleAutoCurate(150)}
                    disabled={savingPool}
                    className="comic-btn px-3 py-1.5 rounded-md bg-[#991B1B] hover:bg-[#B91C1C] text-xs text-[#F4F4F5] font-bold cursor-pointer"
                  >
                    Curate 150
                  </button>
                  <button
                    onClick={() => handleAutoCurate(160)}
                    disabled={savingPool}
                    className="comic-btn px-3 py-1.5 rounded-md bg-[#991B1B] hover:bg-[#B91C1C] text-xs text-[#F4F4F5] font-bold cursor-pointer"
                  >
                    Curate 160
                  </button>
                  <button
                    onClick={handleSaveManualPool}
                    disabled={savingPool}
                    className="comic-btn px-3.5 py-1.5 rounded-md bg-[#FFE600] hover:bg-[#FEF08A] text-[#111216] font-bold text-xs cursor-pointer"
                  >
                    Save Pool ({poolMap.size})
                  </button>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-2.5" />
                    <input
                      value={poolSearch}
                      onChange={(e) => setPoolSearch(e.target.value)}
                      placeholder="Add/remove players from almanac..."
                      className="w-full pl-9 pr-3 py-2 rounded-md bg-[#111216] border-2 border-[#3F3F46] text-xs text-[#F4F4F5]"
                    />
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#27272A] rounded-md border-2 border-[#3F3F46] bg-[#111216]">
                    {catalogPlayers.map((p) => {
                      const inPool = poolMap.has(p.id);
                      return (
                        <div
                          key={p.id}
                          onClick={() => togglePlayerInPool(p)}
                          className="px-3 py-2 flex items-center justify-between text-xs hover:bg-[#212329] cursor-pointer"
                        >
                          <div>
                            <div className="font-semibold text-[#F4F4F5]">{p.name}</div>
                            <div className="text-[11px] text-[#A1A1AA]">
                              {p.country} · {p.primary_role} · Rtg {p.calculated_rating ?? 'N/A'}
                            </div>
                          </div>
                          <span
                            className={`w-5 h-5 rounded flex items-center justify-center ${
                              inPool ? 'bg-[#FFE600] text-[#111216]' : 'border-2 border-[#3F3F46]'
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
                  <div className="text-xs font-bold text-[#D4D4D8] py-1">
                    Selected Players & Custom Base Price (₹ Cr)
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#27272A] rounded-md border-2 border-[#3F3F46] bg-[#111216]">
                    {Array.from(poolMap.values()).map((p) => (
                      <div key={p.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="text-[#F4F4F5] font-semibold truncate">{p.name}</div>
                          <div className="text-[11px] text-[#A1A1AA]">{p.primary_role}</div>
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
                            className="w-16 px-2 py-1 rounded bg-[#212329] border-2 border-[#3F3F46] text-right font-mono text-[#FFE600]"
                          />
                          <button
                            type="button"
                            onClick={() => togglePlayerInPool(p)}
                            className="text-[#A1A1AA] hover:text-[#FCA5A5] cursor-pointer"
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
        </div>
      </div>
    </div>
  );
}
