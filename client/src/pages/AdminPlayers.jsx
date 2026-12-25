import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Search,
  Plus,
  Upload,
  AlertTriangle,
  Sliders,
  X,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Image as ImageIcon,
  Crown,
} from 'lucide-react';
import { apiFetch, formatCr, formatNum } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import PlayerAvatar from '@/components/common/PlayerAvatar';
import WicketLoader from '@/components/common/WicketLoader';
import { SkeletonCard } from '@/components/common/Skeleton';
import { getCountryFlag, getRoleMeta, isLegendPlayer } from '@/utils/playerMeta';

export default function AdminPlayers() {
  const { user } = useAuth();
  const toast = useToast();

  const [players, setPlayers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [filters, setFilters] = useState({ countries: [], roles: [], statuses: [] });
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('All');
  const [role, setRole] = useState('All');
  const [status, setStatus] = useState('All');
  const [legendFilter, setLegendFilter] = useState('All');
  const [sort, setSort] = useState('rating_desc');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [editModal, setEditModal] = useState(null);
  const [csvModal, setCsvModal] = useState(false);
  const [dupModal, setDupModal] = useState(null);
  const [weightsModal, setWeightsModal] = useState(null);
  const gridTopRef = useRef(null);

  useEffect(() => {
    apiFetch('/api/players/filters').then(setFilters).catch(() => {});
  }, []);

  const fetchPlayers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '24',
        search,
        country,
        role,
        status,
        legend: legendFilter,
        sort,
      });
      const minNaturalDelay = new Promise((r) => setTimeout(r, 450));
      const [res] = await Promise.all([apiFetch(`/api/players?${params.toString()}`), minNaturalDelay]);
      setPlayers(res.players || []);
      setPagination(res.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [page, search, country, role, status, legendFilter, sort]);

  const changePage = (nextPage) => {
    setPage(nextPage);
    gridTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  useEffect(() => {
    const t = setTimeout(fetchPlayers, 180);
    return () => clearTimeout(t);
  }, [fetchPlayers]);

  const openDetail = async (id) => {
    try {
      const res = await apiFetch(`/api/players/${id}`);
      setSelectedPlayer(res.player);
    } catch (e) {
      toast.error(e.message);
    }
  };

  const handleSavePlayer = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...editModal,
        career_start: editModal.career_start ? Number(editModal.career_start) : null,
        career_end: editModal.career_end ? Number(editModal.career_end) : null,
        base_price: Number(editModal.base_price || 0.5),
      };
      if (editModal.id) {
        await apiFetch(`/api/players/${editModal.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
        toast.success(`Updated ${editModal.name}`);
      } else {
        await apiFetch('/api/players', { method: 'POST', body: JSON.stringify(payload) });
        toast.success(`Added ${editModal.name}`);
      }
      setEditModal(null);
      fetchPlayers();
    } catch (e2) {
      toast.error(e2.message);
    }
  };

  const handleCsvUpload = async (e) => {
    e.preventDefault();
    const form = new FormData(e.target);
    try {
      const res = await apiFetch('/api/players/import-csv', { method: 'POST', body: form });
      toast.success(`Imported ${res.imported} player(s). Skipped ${res.skippedDuplicates?.length || 0} duplicate(s).`);
      setCsvModal(false);
      fetchPlayers();
    } catch (e2) {
      toast.error(e2.message);
    }
  };

  const handleImageUpload = async (playerId, file) => {
    if (!file) return;
    const form = new FormData();
    form.append('image', file);
    try {
      const res = await apiFetch(`/api/players/${playerId}/image`, { method: 'POST', body: form });
      setSelectedPlayer((prev) => (prev ? { ...prev, image_url: res.player.image_url } : prev));
      fetchPlayers();
      toast.success('Player photograph updated.');
    } catch (e2) {
      toast.error(e2.message);
    }
  };

  const openDuplicates = async () => {
    try {
      const res = await apiFetch('/api/players/duplicates');
      setDupModal(res.duplicates);
    } catch (e2) {
      toast.error(e2.message);
    }
  };

  const openWeights = async () => {
    try {
      const res = await apiFetch('/api/players/settings/rating-weights');
      setWeightsModal(res.weights);
    } catch (e2) {
      toast.error(e2.message);
    }
  };

  const saveWeights = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/players/settings/rating-weights', {
        method: 'PUT',
        body: JSON.stringify({ weights: weightsModal }),
      });
      toast.success('Rating weights saved.');
      setWeightsModal(null);
    } catch (e2) {
      toast.error(e2.message);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-6 comic-animate-in">
      {/* Header Banner */}
      <div className="comic-card-green relative overflow-hidden p-6 flex flex-wrap items-end justify-between gap-4">
        <img
          src="/assets/mcg-comic.webp"
          alt="Australian Cricket Ground Illustration"
          className="absolute inset-0 w-full h-full object-cover opacity-18 pointer-events-none"
        />
        <div className="relative z-10">
          <span className="comic-burst bg-[#FACC15] text-[#111827] text-[11px]">PLAYER ALMANAC</span>
          <h1 className="font-comic text-4xl text-white mt-1.5" style={{ textShadow: '2px 2px 0 #111827' }}>
            CRICKET PLAYER DATABASE ({pagination.total.toLocaleString()})
          </h1>
          <p className="text-xs sm:text-sm text-emerald-100">
            Cricsheet stats (2000–present) · Gold comic frames mark Legend-tier stars (75+ rating).
          </p>
        </div>

        {user?.role === 'admin' && (
          <div className="relative z-10 flex flex-wrap items-center gap-2">
            <button
              onClick={() =>
                setEditModal({
                  name: '',
                  country: 'India',
                  primary_role: 'Batter',
                  secondary_role: '',
                  batting_style: '',
                  bowling_style: '',
                  career_start: '',
                  career_end: '',
                  status: 'Active',
                  base_price: 0.5,
                  image_url: '',
                })
              }
              className="comic-btn-bat px-3.5 py-2 text-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Player
            </button>
            <button onClick={() => setCsvModal(true)} className="comic-btn-crease px-3.5 py-2 text-xs cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[#166534]" /> CSV Import
            </button>
            <button onClick={openDuplicates} className="comic-btn-crease px-3.5 py-2 text-xs cursor-pointer">
              <AlertTriangle className="w-3.5 h-3.5 text-[#B91C1C]" /> Duplicates
            </button>
            <button onClick={openWeights} className="comic-btn-crease px-3.5 py-2 text-xs cursor-pointer">
              <Sliders className="w-3.5 h-3.5 text-[#166534]" /> Weights
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div ref={gridTopRef} className="comic-card grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 p-4 scroll-mt-20">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-[#4B5563] absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search player name or ID..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border-2 border-[#111827] text-sm focus:outline-none focus:border-[#166534]"
          />
        </div>
        <select
          value={country}
          onChange={(e) => {
            setCountry(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl bg-white border-2 border-[#111827] text-sm"
        >
          <option value="All">All Countries</option>
          {filters.countries.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl bg-white border-2 border-[#111827] text-sm"
        >
          <option value="All">All Roles</option>
          <option value="Batter">Batter</option>
          <option value="Wicketkeeper">Wicketkeeper</option>
          <option value="All-Rounder">All-Rounder</option>
          <option value="Bowler">All Bowlers</option>
          <option value="Fast Bowler">Fast Bowler</option>
          <option value="Spin Bowler">Spin Bowler</option>
        </select>
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl bg-white border-2 border-[#111827] text-sm"
        >
          <option value="All">Active &amp; Retired</option>
          <option value="Active">Active</option>
          <option value="Retired">Retired</option>
        </select>
        <select
          value={legendFilter}
          onChange={(e) => {
            setLegendFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl bg-white border-2 border-[#111827] text-sm font-semibold"
        >
          <option value="All">All Tiers</option>
          <option value="legends">Legends Only ★</option>
          <option value="stars">Stars &amp; Active</option>
        </select>
        <select
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl bg-white border-2 border-[#111827] text-sm"
        >
          <option value="rating_desc">Rating: High → Low</option>
          <option value="rating_asc">Rating: Low → High</option>
          <option value="base_price_desc">Base Price: High → Low</option>
          <option value="name_asc">Name: A → Z</option>
        </select>
      </div>

      {/* Player Cards */}
      {loading ? (
        <div className="space-y-4">
          <div className="comic-card p-4">
            <WicketLoader label="Stepping onto the crease — loading players..." compact />
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {players.map((p) => {
            const primaryStat = p.stats?.[0];
            const legend = isLegendPlayer(p);
            const rm = getRoleMeta(p.primary_role);
            return (
              <div
                key={p.id}
                onClick={() => openDetail(p.id)}
                className={`group comic-interactive p-4 cursor-pointer flex flex-col justify-between gap-3 ${
                  legend ? 'comic-card-gold' : 'comic-card'
                }`}
              >
                <div className="flex items-start gap-3">
                  <PlayerAvatar player={p} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {legend && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#B91C1C] text-[#FACC15] border border-[#111827] text-[9px] font-extrabold uppercase shrink-0">
                          <Crown className="w-2.5 h-2.5" /> Legend
                        </span>
                      )}
                      <div className="font-display font-bold text-[#111827] text-sm truncate group-hover:text-[#166534]">
                        {p.name}
                      </div>
                    </div>
                    {legend && p.nickname && (
                      <div className="text-[11px] font-bold italic text-[#B91C1C] truncate mt-0.5">
                        “{p.nickname}”
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px]">
                      <span className="font-semibold text-[#374151]">
                        {getCountryFlag(p.country)} {p.country}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded border font-bold ${rm.badgeClass}`}>{rm.short}</span>
                    </div>
                    <div className="text-[11px] text-[#4B5563] mt-1">
                      {p.status} · {p.career_start || '?'}–{p.career_end || '?'}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="inline-block px-2 py-0.5 rounded-lg bg-[#166534] text-[#FACC15] border-2 border-[#111827] font-mono text-sm font-bold">
                      {p.calculated_rating !== null ? Number(p.calculated_rating).toFixed(1) : 'N/A'}
                    </div>
                    <div className="text-[10px] text-[#4B5563] uppercase font-bold mt-0.5">OVR</div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2.5 border-t-2 border-[#111827]/10 text-xs">
                  <div>
                    <div className="text-[10px] text-[#4B5563] uppercase font-bold">{primaryStat?.format || 'Stats'} M</div>
                    <div className="font-mono font-bold text-[#111827]">{formatNum(primaryStat?.matches)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#4B5563] uppercase font-bold">Runs / Wkts</div>
                    <div className="font-mono font-bold text-[#111827]">
                      {primaryStat ? `${formatNum(primaryStat.runs)} / ${formatNum(primaryStat.wickets)}` : 'N/A'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-[#4B5563] uppercase font-bold">Base</div>
                    <div className="font-mono font-bold text-[#B91C1C]">{formatCr(p.base_price)}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      <div className="flex items-center justify-between pt-2">
        <div className="text-xs font-bold text-[#374151]">
          Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
        </div>
        <div className="flex items-center gap-2.5">
          <button
            disabled={page <= 1 || loading}
            onClick={() => changePage(Math.max(1, page - 1))}
            className="comic-btn-crease px-3.5 py-2 text-xs cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" /> Prev
          </button>
          <button
            disabled={page >= pagination.totalPages || loading}
            onClick={() => changePage(page + 1)}
            className="comic-btn-bat px-4 py-2 text-xs cursor-pointer"
          >
            Next Players <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Player Detail Modal */}
      {selectedPlayer && (
        <div className="fixed inset-0 z-50 bg-[#111827]/75 flex items-center justify-center p-4 overflow-y-auto">
          <div className="comic-card w-full max-w-3xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <PlayerAvatar player={selectedPlayer} size="lg" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-[#4B5563]">{selectedPlayer.external_id}</span>
                    {isLegendPlayer(selectedPlayer) && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#B91C1C] text-[#FACC15] border border-[#111827] text-[10px] font-extrabold uppercase">
                        <Crown className="w-3 h-3" /> All-Time Legend
                      </span>
                    )}
                  </div>
                  <h2 className="font-comic text-4xl text-[#166534]">{selectedPlayer.name}</h2>
                  {isLegendPlayer(selectedPlayer) && selectedPlayer.nickname && (
                    <div className="text-sm font-extrabold italic text-[#B91C1C] -mt-0.5 mb-0.5">
                      “{selectedPlayer.nickname}”
                    </div>
                  )}
                  <div className="text-sm font-semibold text-[#374151]">
                    {getCountryFlag(selectedPlayer.country)} {selectedPlayer.country} · {selectedPlayer.primary_role}
                    {selectedPlayer.secondary_role ? ` / ${selectedPlayer.secondary_role}` : ''} · {selectedPlayer.status} (
                    {selectedPlayer.career_start || '?'}–{selectedPlayer.career_end || '?'})
                  </div>
                  <div className="text-xs text-[#4B5563] mt-1">
                    Bat: {selectedPlayer.batting_style || 'N/A'} · Bowl: {selectedPlayer.bowling_style || 'N/A'} · Base:{' '}
                    <span className="text-[#B91C1C] font-bold font-mono">{formatCr(selectedPlayer.base_price)}</span>
                  </div>
                </div>
              </div>
              <button onClick={() => setSelectedPlayer(null)} className="comic-btn-white p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5 rounded-xl bg-[#ECFDF5] border-2 border-[#111827] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#111827]/15">
                <div className="flex items-center gap-2.5">
                  <span className="text-[10px] text-[#4B5563] uppercase font-bold">Overall Rating</span>
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#166534] font-mono text-xl font-bold text-[#FACC15]">
                    {selectedPlayer.calculated_rating ?? 'N/A'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase">
                  <span className="px-2 py-0.5 rounded bg-white border border-[#111827] text-[#166534]">
                    Basis:{' '}
                    {selectedPlayer.rating_breakdown?.ratingMode === 'ipl'
                      ? 'IPL Career'
                      : selectedPlayer.rating_breakdown?.ratingMode === 'career'
                        ? 'Overall Career (≤10 T20s)'
                        : 'All T20s'}
                  </span>
                  {(selectedPlayer.rating_breakdown?.trophiesWon || 0) > 0 && (
                    <span className="px-2 py-0.5 rounded bg-[#FEF08A] border border-[#111827] text-[#B91C1C]">
                      🏆 {selectedPlayer.rating_breakdown.trophiesWon} Player
                    </span>
                  )}
                  {(selectedPlayer.rating_breakdown?.captainTrophiesWon || 0) > 0 && (
                    <span className="px-2 py-0.5 rounded bg-[#FEE2E2] border border-[#111827] text-[#991B1B]">
                      © {selectedPlayer.rating_breakdown.captainTrophiesWon} Captain
                    </span>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                <div className="rounded-lg bg-white border border-[#111827]/30 px-3 py-2">
                  <div className="text-[10px] text-[#4B5563] uppercase font-bold">Stats (38%)</div>
                  <div className="font-mono text-base font-extrabold text-[#166534]">
                    {selectedPlayer.rating_breakdown?.statsScore ?? 'N/A'}
                  </div>
                </div>
                <div className="rounded-lg bg-white border border-[#111827]/30 px-3 py-2">
                  <div className="text-[10px] text-[#4B5563] uppercase font-bold">Impact (28%)</div>
                  <div className="font-mono text-base font-extrabold text-[#B91C1C]">
                    {selectedPlayer.rating_breakdown?.impactScore ?? 'N/A'}
                  </div>
                </div>
                <div className="rounded-lg bg-white border border-[#111827]/30 px-3 py-2">
                  <div className="text-[10px] text-[#4B5563] uppercase font-bold">Clutch (18%)</div>
                  <div className="font-mono text-base font-extrabold text-[#111827]">
                    {selectedPlayer.rating_breakdown?.clutchScore ?? 'N/A'}
                  </div>
                </div>
                <div className="rounded-lg bg-white border border-[#111827]/30 px-3 py-2">
                  <div className="text-[10px] text-[#4B5563] uppercase font-bold">Player Trophies (10%)</div>
                  <div className="font-mono text-base font-extrabold text-[#B45309]">
                    {selectedPlayer.rating_breakdown?.playerTrophyScore ?? 'N/A'}
                  </div>
                </div>
                <div className="rounded-lg bg-white border border-[#111827]/30 px-3 py-2">
                  <div className="text-[10px] text-[#4B5563] uppercase font-bold">Captain Trophies (6%)</div>
                  <div className="font-mono text-base font-extrabold text-[#991B1B]">
                    {selectedPlayer.rating_breakdown?.captainTrophyScore ?? 'N/A'}
                  </div>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border-2 border-[#111827]">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#166534] text-[#FACC15] uppercase border-b-2 border-[#111827]">
                  <tr>
                    <th className="px-3 py-2">Format</th>
                    <th className="px-3 py-2">Mat</th>
                    <th className="px-3 py-2">Runs</th>
                    <th className="px-3 py-2">Bat Avg</th>
                    <th className="px-3 py-2">SR</th>
                    <th className="px-3 py-2">50/100</th>
                    <th className="px-3 py-2">Wkts</th>
                    <th className="px-3 py-2">Bowl Avg</th>
                    <th className="px-3 py-2">Econ</th>
                    <th className="px-3 py-2">Dot%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#111827]/15 bg-white">
                  {(selectedPlayer.stats || []).length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-3 py-4 text-center text-[#4B5563]">
                        No statistics recorded for this player.
                      </td>
                    </tr>
                  ) : (
                    selectedPlayer.stats.map((s) => (
                      <tr key={s.id} className="hover:bg-[#ECFDF5]">
                        <td className="px-3 py-2 font-bold">{s.format}</td>
                        <td className="px-3 py-2 font-mono">{formatNum(s.matches)}</td>
                        <td className="px-3 py-2 font-mono">{formatNum(s.runs)}</td>
                        <td className="px-3 py-2 font-mono">{formatNum(s.batting_average, 2)}</td>
                        <td className="px-3 py-2 font-mono">{formatNum(s.strike_rate, 2)}</td>
                        <td className="px-3 py-2 font-mono">{s.fifties !== null ? `${s.fifties}/${s.hundreds ?? 0}` : 'N/A'}</td>
                        <td className="px-3 py-2 font-mono">{formatNum(s.wickets)}</td>
                        <td className="px-3 py-2 font-mono">{formatNum(s.bowling_average, 2)}</td>
                        <td className="px-3 py-2 font-mono">{formatNum(s.economy, 2)}</td>
                        <td className="px-3 py-2 font-mono">{formatNum(s.dot_ball_pct, 1)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {user?.role === 'admin' && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t-2 border-[#111827]/15">
                <label className="comic-btn-white px-3.5 py-2 text-xs cursor-pointer">
                  <ImageIcon className="w-3.5 h-3.5 text-[#166534]" /> Upload Player Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleImageUpload(selectedPlayer.id, e.target.files?.[0])}
                  />
                </label>
                <button
                  onClick={() => {
                    setEditModal({ ...selectedPlayer });
                    setSelectedPlayer(null);
                  }}
                  className="comic-btn-gold px-4 py-2 text-xs cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Edit Player Record
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit/Add Modal */}
      {editModal && (
        <div className="fixed inset-0 z-50 bg-[#111827]/75 flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleSavePlayer} className="comic-card w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-comic text-3xl text-[#166534]">{editModal.id ? 'EDIT PLAYER' : 'ADD PLAYER'}</h2>
              <button type="button" onClick={() => setEditModal(null)} className="comic-btn-white p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="col-span-2">
                <label className="text-xs font-bold">Full Name</label>
                <input
                  required
                  value={editModal.name}
                  onChange={(e) => setEditModal({ ...editModal, name: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white border-2 border-[#111827]"
                />
              </div>
              <div>
                <label className="text-xs font-bold">Country</label>
                <input
                  required
                  value={editModal.country}
                  onChange={(e) => setEditModal({ ...editModal, country: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white border-2 border-[#111827]"
                />
              </div>
              <div>
                <label className="text-xs font-bold">Primary Role</label>
                <select
                  value={editModal.primary_role}
                  onChange={(e) => setEditModal({ ...editModal, primary_role: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white border-2 border-[#111827]"
                >
                  <option>Batter</option>
                  <option>Wicketkeeper</option>
                  <option>All-Rounder</option>
                  <option>Fast Bowler</option>
                  <option>Spin Bowler</option>
                  <option>Bowler</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold">Status</label>
                <select
                  value={editModal.status}
                  onChange={(e) => setEditModal({ ...editModal, status: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white border-2 border-[#111827]"
                >
                  <option>Active</option>
                  <option>Retired</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold">Base Price (₹ Cr)</label>
                <input
                  type="number"
                  step="0.05"
                  min="0.1"
                  value={editModal.base_price}
                  onChange={(e) => setEditModal({ ...editModal, base_price: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white border-2 border-[#111827]"
                />
              </div>
              <div>
                <label className="text-xs font-bold">Career Start</label>
                <input
                  type="number"
                  value={editModal.career_start || ''}
                  onChange={(e) => setEditModal({ ...editModal, career_start: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white border-2 border-[#111827]"
                />
              </div>
              <div>
                <label className="text-xs font-bold">Career End</label>
                <input
                  type="number"
                  value={editModal.career_end || ''}
                  onChange={(e) => setEditModal({ ...editModal, career_end: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white border-2 border-[#111827]"
                />
              </div>
              <div className="col-span-2">
                <label className="text-xs font-bold">Image URL (optional)</label>
                <input
                  value={editModal.image_url || ''}
                  onChange={(e) => setEditModal({ ...editModal, image_url: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white border-2 border-[#111827]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditModal(null)} className="comic-btn-white px-4 py-2 text-xs cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="comic-btn-green px-5 py-2 text-xs cursor-pointer">
                Save Player
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CSV Modal */}
      {csvModal && (
        <div className="fixed inset-0 z-50 bg-[#111827]/75 flex items-center justify-center p-4">
          <form onSubmit={handleCsvUpload} className="comic-card w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-comic text-2xl text-[#166534]">IMPORT CSV</h2>
              <button type="button" onClick={() => setCsvModal(false)} className="comic-btn-white p-1.5 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#374151]">
              Columns: <code className="font-bold text-[#B91C1C]">name, country, primary_role, status, base_price, format, matches, runs, batting_average, strike_rate, wickets, bowling_average, economy</code>.
            </p>
            <input type="file" name="file" accept=".csv,text/csv" required className="w-full text-xs" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCsvModal(false)} className="comic-btn-white px-4 py-2 text-xs cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="comic-btn-green px-4 py-2 text-xs cursor-pointer">
                Upload &amp; Import
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Duplicates Modal */}
      {dupModal && (
        <div className="fixed inset-0 z-50 bg-[#111827]/75 flex items-center justify-center p-4">
          <div className="comic-card w-full max-w-lg p-6 space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-comic text-2xl text-[#B91C1C]">DUPLICATE CHECK</h2>
              <button onClick={() => setDupModal(null)} className="comic-btn-white p-1.5 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {dupModal.length === 0 ? (
              <p className="text-sm font-bold text-[#166534]">No duplicate player names found.</p>
            ) : (
              <div className="space-y-2">
                {dupModal.map((d) => (
                  <div key={d.normalized_name} className="p-3 rounded-xl bg-[#ECFDF5] border-2 border-[#111827] text-xs">
                    <div className="font-bold capitalize text-[#B91C1C]">{d.normalized_name} ({d.count})</div>
                    <div className="text-[#374151] mt-1">
                      {d.records.map((r) => (
                        <div key={r.id}>#{r.id} · {r.external_id} · {r.country} · {r.primary_role}</div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Weights Modal */}
      {weightsModal && (
        <div className="fixed inset-0 z-50 bg-[#111827]/75 flex items-center justify-center p-4">
          <form onSubmit={saveWeights} className="comic-card w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-comic text-2xl text-[#166534]">RATING WEIGHTS</h2>
              <button type="button" onClick={() => setWeightsModal(null)} className="comic-btn-white p-1.5 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {['batting', 'bowling', 'allrounder', 'wicketkeeping', 'balance'].map((k) => (
              <div key={k} className="flex items-center justify-between gap-4 text-sm">
                <label className="capitalize font-bold">{k}</label>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  max="1"
                  value={weightsModal[k]}
                  onChange={(e) => setWeightsModal({ ...weightsModal, [k]: Number(e.target.value) })}
                  className="w-24 px-2.5 py-1.5 rounded-xl bg-white border-2 border-[#111827] font-mono text-right"
                />
              </div>
            ))}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setWeightsModal(null)} className="comic-btn-white px-4 py-2 text-xs cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="comic-btn-green px-4 py-2 text-xs cursor-pointer">
                Save Weights
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
