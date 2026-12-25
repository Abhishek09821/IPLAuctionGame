import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Check, ArrowRight, Search, Zap, Trophy, SlidersHorizontal, Bot, Trash2 } from 'lucide-react';
import { apiFetch, formatCr } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { getCountryFlag } from '@/utils/playerMeta';
import WicketLoader from '@/components/common/WicketLoader';
import { SkeletonBlock } from '@/components/common/Skeleton';

const PRESETS = {
  quick: {
    label: 'Quick Blitz (Easy & Fast)',
    desc: '11-player XI · 64 top stars · 12s timer · AI fills open seats',
    squad_size: 11,
    auction_player_limit: 64,
    bid_timer_seconds: 12,
    anti_snipe_seconds: 4,
    purse: 100,
    min_base_price: 0.25,
    bid_increment: 0.25,
    enforce_overseas_limit: true,
    max_overseas_xi: 4,
    ai_fill: true,
  },
  mega: {
    label: 'Classic Mega Auction',
    desc: '16-player squad · 150 legends · 20s timer · AI fills open seats',
    squad_size: 16,
    auction_player_limit: 150,
    bid_timer_seconds: 20,
    anti_snipe_seconds: 5,
    purse: 100,
    min_base_price: 0.25,
    bid_increment: 0.25,
    enforce_overseas_limit: true,
    max_overseas_xi: 4,
    ai_fill: true,
  },
};

export default function HostDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [myRooms, setMyRooms] = useState([]);
  const [openRooms, setOpenRooms] = useState([]);
  const [previousResults, setPreviousResults] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [creating, setCreating] = useState(false);
  const [presetKey, setPresetKey] = useState('quick');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [form, setForm] = useState({
    name: 'Quick XI Cup',
    ...PRESETS.quick,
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
      setOpenRooms(res.openRooms || []);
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

  const applyPreset = (key) => {
    setPresetKey(key);
    setForm((prev) => ({
      ...prev,
      name: key === 'quick' ? 'Quick XI Cup' : 'All-Time IPL Mega Auction',
      ...PRESETS[key],
    }));
  };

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
      await apiFetch(`/api/rooms/${curated.room.id}/join`, {
        method: 'POST',
        body: JSON.stringify({ displayName: user.username }),
      });
      await loadRooms();
      toast.success(`Room #${curated.room.room_code} ready! Taking you to the lobby.`);
      navigate(`/room/${curated.room.id}/lobby`);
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
      toast.success(`Curated ${updated.lots.length} players!`);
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
      toast.success(`Saved ${items.length} players to room #${selectedRoom.room.room_code}`);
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

  const openRoomRoute = (r) => {
    if (r.status === 'live' || r.status === 'paused') navigate(`/room/${r.id}/auction`);
    else if (r.status === 'xi_selection') navigate(`/room/${r.id}/xi`);
    else if (r.status === 'finished' || r.status === 'xi_locked') navigate(`/room/${r.id}/results`);
    else navigate(`/room/${r.id}/lobby`);
  };

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center comic-animate-in">
        <div className="comic-card p-8 space-y-4">
          <h1 className="font-comic text-4xl text-[#166534]">HOST / ADMIN CONSOLE</h1>
          <p className="text-[#4B5563] text-sm">
            Custom Host room administration is restricted to the Admin Host account. As a player, you can launch Solo vs AI matches or Play With Friends directly from Home!
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button onClick={() => navigate('/')} className="comic-btn-ball px-6 py-3 text-sm cursor-pointer">
              Play Solo / Friends →
            </button>
            {!user && (
              <button onClick={() => navigate('/auth')} className="comic-btn-crease px-5 py-3 text-sm cursor-pointer">
                Admin Sign In
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-6 comic-animate-in">
      <div className="comic-card-green p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="comic-burst bg-[#FACC15] text-[#111827] text-[11px]">HOST COMMAND</span>
          <h1 className="font-comic text-4xl text-white mt-1.5" style={{ textShadow: '2px 2px 0 #111827' }}>
            CREATE OR JOIN AN AUCTION ROOM
          </h1>
          <p className="text-xs sm:text-sm text-emerald-100">
            Configure custom rules, curate shuffled Legend decks, and manage multiplayer rooms.
          </p>
        </div>
        <button onClick={() => navigate('/players')} className="comic-btn-crease px-4 py-2.5 text-xs cursor-pointer">
          View Famous Player Vault
        </button>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-[#FEE2E2] border-2 border-[#111827] text-[#991B1B] text-sm font-bold">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left 5 Cols: Simple Room Setup */}
        <form onSubmit={handleCreateRoom} className="lg:col-span-5 comic-card p-5 space-y-4 h-fit">
          <h2 className="font-comic text-3xl text-[#166534] flex items-center gap-2">
            <Plus className="w-5 h-5 text-[#B91C1C]" /> NEW AUCTION ROOM
          </h2>

          {/* Mode Presets */}
          <div className="grid grid-cols-2 gap-2.5">
            {Object.entries(PRESETS).map(([key, p]) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className={`p-3 rounded-xl border-2 border-[#111827] text-left cursor-pointer transition-all ${
                  presetKey === key
                    ? 'bg-[#FEF9C3] shadow-[3px_3px_0_#111827]'
                    : 'bg-[#F4FBF7] hover:bg-white'
                }`}
              >
                <div className="font-display font-bold text-xs text-[#111827] flex items-center gap-1">
                  {key === 'quick' ? <Zap className="w-3.5 h-3.5 text-[#B91C1C]" /> : <Trophy className="w-3.5 h-3.5 text-[#166534]" />}
                  {p.label}
                </div>
                <div className="text-[11px] text-[#4B5563] mt-1 leading-snug">{p.desc}</div>
              </button>
            ))}
          </div>

          <div className="space-y-3 text-sm">
            <div>
              <label className="text-xs font-bold text-[#374151]">Room Name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full mt-1 px-3 py-2 rounded-xl bg-white border-2 border-[#111827] text-sm focus:outline-none focus:border-[#166534]"
              />
            </div>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#ECFDF5] border-2 border-[#111827] cursor-pointer">
              <div className="flex items-center gap-2.5">
                <Bot className="w-4 h-4 text-[#166534] shrink-0" />
                <div>
                  <div className="text-xs font-bold text-[#111827]">Smart AI Mode (Auto-Fill Empty Seats)</div>
                  <div className="text-[11px] text-[#4B5563]">Start solo or with any number of friends</div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={form.ai_fill}
                onChange={(e) => setForm({ ...form, ai_fill: e.target.checked })}
                className="w-4 h-4 accent-[#166534]"
              />
            </label>

            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="text-xs font-display font-bold text-[#166534] flex items-center gap-1.5 hover:underline cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {showAdvanced ? 'Hide Custom Rules' : 'Customize Purse, Squad Size & Timer'}
            </button>

            {showAdvanced && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="text-xs font-bold text-[#374151]">Purse (₹ Cr)</label>
                  <input
                    type="number"
                    value={form.purse}
                    onChange={(e) => setForm({ ...form, purse: Number(e.target.value) })}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-white border-2 border-[#111827] font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#374151]">Squad Size</label>
                  <input
                    type="number"
                    min="11"
                    max="25"
                    value={form.squad_size}
                    onChange={(e) => setForm({ ...form, squad_size: Number(e.target.value) })}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-white border-2 border-[#111827] font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#374151]">Player Pool Size</label>
                  <select
                    value={form.auction_player_limit}
                    onChange={(e) => setForm({ ...form, auction_player_limit: Number(e.target.value) })}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-white border-2 border-[#111827] font-mono text-xs"
                  >
                    <option value={64}>64 Stars (Fast)</option>
                    <option value={96}>96 Players (Medium)</option>
                    <option value={150}>150 Legends (Mega)</option>
                    <option value={160}>160 Legends (Mega+)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-[#374151]">Bid Timer (sec)</label>
                  <input
                    type="number"
                    min="5"
                    max="60"
                    value={form.bid_timer_seconds}
                    onChange={(e) => setForm({ ...form, bid_timer_seconds: Number(e.target.value) })}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-white border-2 border-[#111827] font-mono text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          <button type="submit" disabled={creating} className="comic-btn-red w-full py-3 text-sm cursor-pointer">
            {creating ? 'Opening Room...' : 'Launch Room & Enter Lobby →'}
          </button>
        </form>

        {/* Right 7 Cols: Your Rooms, Open Lobbies & Pool Editor */}
        <div className="lg:col-span-7 space-y-5">
          <div className="comic-card p-5 space-y-3">
            <h2 className="font-comic text-2xl text-[#111827]">YOUR ROOMS &amp; OPEN MULTIPLAYER LOBBIES</h2>
            {loadingRooms ? (
              <div className="space-y-3 py-2">
                <WicketLoader compact label="Checking open cricket rooms..." />
                <SkeletonBlock className="h-16 rounded-xl" />
                <SkeletonBlock className="h-16 rounded-xl" />
              </div>
            ) : myRooms.length === 0 && openRooms.length === 0 ? (
              <p className="text-sm text-[#4B5563]">No rooms active yet. Create one on the left!</p>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {myRooms.map((r) => (
                  <div
                    key={r.id}
                    className={`rounded-xl border-2 border-[#111827] p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                      selectedRoom?.room?.id === r.id ? 'bg-[#FEF9C3]' : 'bg-[#F4FBF7]'
                    }`}
                  >
                    <div>
                      <div className="font-display font-bold text-[#111827] text-sm">{r.name}</div>
                      <div className="text-xs text-[#4B5563] mt-0.5 flex flex-wrap items-center gap-2">
                        <span className="font-mono bg-[#166534] text-[#FACC15] px-2 py-0.5 rounded font-bold">
                          #{r.room_code}
                        </span>
                        <span>{r.joined_teams}/8 Franchises</span>
                        <span>{r.squad_size} Players</span>
                        <span className="uppercase font-bold text-[#B91C1C]">{r.status.replace('_', ' ')}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {r.is_host && r.status === 'lobby' && (
                        <button
                          onClick={() => loadRoomDetail(r.id)}
                          className="comic-btn-white px-3 py-1.5 text-xs cursor-pointer"
                        >
                          Edit Pool
                        </button>
                      )}
                      <button
                        onClick={() => openRoomRoute(r)}
                        className="comic-btn-wickets px-3.5 py-1.5 text-xs cursor-pointer"
                      >
                        Enter <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={async () => {
                          try {
                            await apiFetch(`/api/rooms/${r.id}`, { method: 'DELETE' });
                            setMyRooms((prev) => prev.filter((x) => x.id !== r.id));
                            toast.info('Room deleted');
                          } catch (err) {
                            toast.error(err.message);
                          }
                        }}
                        className="comic-btn-crease p-1.5 text-[#B91C1C] cursor-pointer"
                        title="Delete room"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {selectedRoom && (
            <div className="comic-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-comic text-2xl text-[#166534]">
                    CUSTOMIZE POOL: {selectedRoom.room.name} ({poolMap.size})
                  </h3>
                  <p className="text-xs text-[#4B5563]">Pick 64, 96, 150, or custom players before kicking off.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[64, 150].map((cnt) => (
                    <button
                      key={cnt}
                      onClick={() => handleAutoCurate(cnt)}
                      disabled={savingPool}
                      className="comic-btn-white px-3 py-1.5 text-xs cursor-pointer"
                    >
                      Curate {cnt}
                    </button>
                  ))}
                  <button
                    onClick={handleSaveManualPool}
                    disabled={savingPool}
                    className="comic-btn-gold px-3.5 py-1.5 text-xs cursor-pointer"
                  >
                    Save ({poolMap.size})
                  </button>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#4B5563] absolute left-3 top-2.5" />
                    <input
                      value={poolSearch}
                      onChange={(e) => setPoolSearch(e.target.value)}
                      placeholder="Search players to add..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border-2 border-[#111827] text-xs"
                    />
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-[#111827]/10 rounded-xl border-2 border-[#111827] bg-white">
                    {catalogPlayers.map((p) => {
                      const inPool = poolMap.has(p.id);
                      return (
                        <div
                          key={p.id}
                          onClick={() => togglePlayerInPool(p)}
                          className="px-3 py-2 flex items-center justify-between text-xs hover:bg-[#ECFDF5] cursor-pointer"
                        >
                          <div>
                            <div className="font-bold text-[#111827]">{p.name}</div>
                            <div className="text-[11px] text-[#4B5563]">
                              {getCountryFlag(p.country)} {p.country} · {p.primary_role} · Rtg {p.calculated_rating ?? 'N/A'}
                            </div>
                          </div>
                          <span
                            className={`w-5 h-5 rounded flex items-center justify-center border-2 border-[#111827] ${
                              inPool ? 'bg-[#166534] text-[#FACC15]' : 'bg-white'
                            }`}
                          >
                            {inPool && <Check className="w-3.5 h-3.5" />}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-[#111827]/10 rounded-xl border-2 border-[#111827] bg-white">
                  {Array.from(poolMap.values()).map((p) => (
                    <div key={p.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="text-[#111827] font-bold truncate">{p.name}</div>
                        <div className="text-[11px] text-[#4B5563]">{p.primary_role}</div>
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
                          className="w-16 px-2 py-1 rounded-lg bg-[#FEF9C3] border-2 border-[#111827] text-right font-mono font-bold"
                        />
                        <button
                          type="button"
                          onClick={() => togglePlayerInPool(p)}
                          className="text-[#B91C1C] font-bold cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {previousResults.length > 0 && (
            <div className="comic-card p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#B91C1C]" />
                <h3 className="font-comic text-2xl text-[#111827]">PAST WINNERS</h3>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {previousResults.slice(0, 4).map((r) => {
                  const champs = (r.standings || []).filter((s) => s.rank === 1);
                  return (
                    <div
                      key={r.id}
                      onClick={() => navigate(`/room/${r.id}/results`)}
                      className="rounded-xl bg-[#FEF9C3] border-2 border-[#111827] p-3 cursor-pointer hover:bg-[#FEF08A]"
                    >
                      <div className="text-xs font-bold text-[#111827] truncate">{r.name}</div>
                      <div className="text-xs text-[#166534] font-bold mt-0.5 truncate">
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
