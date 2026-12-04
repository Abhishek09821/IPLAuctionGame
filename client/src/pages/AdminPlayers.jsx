import React, { useEffect, useState, useCallback } from 'react';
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
import { apiFetch, formatCr, formatNum } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import PlayerAvatar from '../components/PlayerAvatar';
import { SkeletonCard } from '../components/Skeleton';
import { getCountryFlag, getRoleMeta, isLegendRating } from '../utils/playerMeta';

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
  const [sort, setSort] = useState('rating_desc');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [editModal, setEditModal] = useState(null);
  const [csvModal, setCsvModal] = useState(false);
  const [dupModal, setDupModal] = useState(null);
  const [weightsModal, setWeightsModal] = useState(null);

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
        sort,
      });
      const res = await apiFetch(`/api/players?${params.toString()}`);
      setPlayers(res.players);
      setPagination(res.pagination);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [page, search, country, role, status, sort]);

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
      toast.success('Player photograph uploaded.');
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6 ms-animate-fade-up">
      {/* Database Header */}
      <div className="relative rounded-2xl overflow-hidden ms-surface p-6 sm:p-7 flex flex-wrap items-end justify-between gap-4">
        <img
          src="/assets/stadium-aerial.webp"
          alt="Cricket Ground Aerial View"
          loading="lazy"
          className="absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none"
        />
        <div className="relative z-10 space-y-1">
          <div className="text-xs font-bold uppercase tracking-wider text-[#B8F36B]">
            Scouting Registry · Collectible Cards
          </div>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#F4F7FC]">
            Player Database
          </h1>
          <p className="text-sm text-[#91A0B3]">
            {pagination.total.toLocaleString()} era-spanning cricketers · Gold highlights indicate Legend-tier ratings (75+).
          </p>
        </div>

        {user && (
          <div className="relative z-10 flex flex-wrap items-center gap-2.5">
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
              className="ms-btn-primary px-4 py-2 text-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Player
            </button>
            <button onClick={() => setCsvModal(true)} className="ms-btn-secondary px-4 py-2 text-xs cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[#4DD6C8]" /> CSV Import
            </button>
            <button onClick={openDuplicates} className="ms-btn-secondary px-3.5 py-2 text-xs cursor-pointer">
              <AlertTriangle className="w-3.5 h-3.5 text-[#E6BD70]" /> Duplicates
            </button>
            {user.role === 'admin' && (
              <button onClick={openWeights} className="ms-btn-secondary px-3.5 py-2 text-xs cursor-pointer">
                <Sliders className="w-3.5 h-3.5 text-[#4DD6C8]" /> Weights
              </button>
            )}
          </div>
        )}
      </div>

      {/* Filter Console */}
      <div className="ms-surface grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 rounded-2xl p-4">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-[#91A0B3] absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search player name or ID..."
            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-sm text-[#F4F7FC] focus:outline-none focus:border-[#B8F36B]"
          />
        </div>
        <select
          value={country}
          onChange={(e) => {
            setCountry(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-sm text-[#F4F7FC] focus:outline-none focus:border-[#B8F36B]"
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
          className="px-3 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-sm text-[#F4F7FC] focus:outline-none focus:border-[#B8F36B]"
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
          className="px-3 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-sm text-[#F4F7FC] focus:outline-none focus:border-[#B8F36B]"
        >
          <option value="All">Active &amp; Retired</option>
          <option value="Active">Active</option>
          <option value="Retired">Retired</option>
        </select>
        <select
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-sm text-[#F4F7FC] focus:outline-none focus:border-[#B8F36B]"
        >
          <option value="rating_desc">Rating: High → Low</option>
          <option value="rating_asc">Rating: Low → High</option>
          <option value="base_price_desc">Base Price: High → Low</option>
          <option value="name_asc">Name: A → Z</option>
        </select>
      </div>

      {/* Collectible Player Grid */}
      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {players.map((p, idx) => {
            const primaryStat = p.stats?.[0];
            const legend = isLegendRating(p.calculated_rating);
            const rm = getRoleMeta(p.primary_role);
            return (
              <div
                key={p.id}
                onClick={() => openDetail(p.id)}
                style={{ animationDelay: `${Math.min(idx * 25, 250)}ms` }}
                className={`group ms-card-interactive ms-animate-fade-up rounded-2xl p-4 cursor-pointer flex flex-col justify-between gap-3.5 ${
                  legend ? 'ms-card-gold' : 'ms-surface hover:border-[#4DD6C8]/45'
                }`}
              >
                <div className="flex items-start gap-3">
                  <PlayerAvatar player={p} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {legend && <Crown className="w-3.5 h-3.5 text-[#E6BD70] shrink-0" />}
                      <div className="font-display font-bold text-[#F4F7FC] text-sm truncate group-hover:text-[#B8F36B] transition-colors">
                        {p.name}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px]">
                      <span className="text-[#91A0B3]">
                        {getCountryFlag(p.country)} {p.country}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded-md border font-semibold ${rm.badgeClass}`}>
                        {rm.short}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-1 text-[11px] text-[#91A0B3]">
                      <span className={p.status === 'Active' ? 'text-[#4DD6C8] font-semibold' : ''}>{p.status}</span>
                      <span>· {p.career_start || '?'}–{p.career_end || '?'}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`inline-block px-2 py-0.5 rounded-lg font-num text-base font-extrabold ${
                        legend
                          ? 'bg-[#E6BD70]/20 text-[#E6BD70] border border-[#E6BD70]/45'
                          : 'bg-[#080F1C] text-[#4DD6C8] border border-white/10'
                      }`}
                    >
                      {p.calculated_rating !== null ? Number(p.calculated_rating).toFixed(1) : 'N/A'}
                    </div>
                    <div className="text-[10px] text-[#91A0B3] uppercase mt-0.5">OVR</div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-xs">
                  <div>
                    <div className="text-[10px] text-[#91A0B3] uppercase">{primaryStat?.format || 'Stats'} M</div>
                    <div className="font-num font-bold text-[#F4F7FC]">{formatNum(primaryStat?.matches)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#91A0B3] uppercase">Runs / Wkts</div>
                    <div className="font-num font-bold text-[#F4F7FC]">
                      {primaryStat ? `${formatNum(primaryStat.runs)} / ${formatNum(primaryStat.wickets)}` : 'N/A'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-[#91A0B3] uppercase">Base</div>
                    <div className="font-num font-bold text-[#B8F36B]">{formatCr(p.base_price)}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      <div className="flex items-center justify-between pt-2">
        <div className="text-xs text-[#91A0B3] font-num font-semibold">
          Page {pagination.page} of {pagination.totalPages} · {pagination.total} players
        </div>
        <div className="flex items-center gap-2.5">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="ms-btn-secondary px-3.5 py-2 text-xs cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" /> Prev
          </button>
          <button
            disabled={page >= pagination.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="ms-btn-secondary px-3.5 py-2 text-xs cursor-pointer"
          >
            Next <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Player Profile Modal */}
      {selectedPlayer && (
        <div className="fixed inset-0 z-50 bg-[#080F1C]/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto ms-animate-fade-in">
          <div className="ms-card-gold w-full max-w-3xl rounded-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <PlayerAvatar player={selectedPlayer} size="lg" />
                <div>
                  <div className="text-xs text-[#91A0B3] font-num">{selectedPlayer.external_id}</div>
                  <h2 className="font-display font-extrabold text-3xl text-[#F4F7FC]">{selectedPlayer.name}</h2>
                  <div className="text-sm text-[#91A0B3]">
                    {getCountryFlag(selectedPlayer.country)} {selectedPlayer.country} ·{' '}
                    <span className="text-[#4DD6C8] font-semibold">{selectedPlayer.primary_role}</span>
                    {selectedPlayer.secondary_role ? ` / ${selectedPlayer.secondary_role}` : ''} ·{' '}
                    {selectedPlayer.status} ({selectedPlayer.career_start || '?'}–{selectedPlayer.career_end || '?'})
                  </div>
                  <div className="text-xs text-[#91A0B3] mt-1">
                    Bat: {selectedPlayer.batting_style || 'N/A'} · Bowl: {selectedPlayer.bowling_style || 'N/A'} · Base:{' '}
                    <span className="text-[#B8F36B] font-num font-bold">{formatCr(selectedPlayer.base_price)}</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSelectedPlayer(null)}
                className="p-2 rounded-xl text-[#91A0B3] hover:text-white hover:bg-[#1B2A3D] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 rounded-xl bg-[#080F1C]/80 border border-white/10 p-4">
              <div>
                <div className="text-[10px] text-[#91A0B3] uppercase font-semibold">Overall Rating</div>
                <div className="font-num text-2xl font-extrabold text-[#B8F36B] mt-0.5">
                  {selectedPlayer.calculated_rating ?? 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#91A0B3] uppercase font-semibold">Confidence</div>
                <div className="text-sm font-bold text-[#F4F7FC] mt-1">
                  {selectedPlayer.rating_breakdown?.confidenceLabel || 'N/A'} ({selectedPlayer.rating_confidence ?? 0}%)
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#91A0B3] uppercase font-semibold">Batting</div>
                <div className="font-num text-base font-bold text-[#E6BD70] mt-1">
                  {selectedPlayer.rating_breakdown?.battingScore ?? 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#91A0B3] uppercase font-semibold">Bowling</div>
                <div className="font-num text-base font-bold text-[#4DD6C8] mt-1">
                  {selectedPlayer.rating_breakdown?.bowlingScore ?? 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#91A0B3] uppercase font-semibold">All-Round</div>
                <div className="font-num text-base font-bold text-[#F4F7FC] mt-1">
                  {selectedPlayer.rating_breakdown?.allrounderScore ?? 'N/A'}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#91A0B3]">
                Career Statistics by Format (Unavailable fields remain N/A)
              </h3>
              <div className="overflow-x-auto rounded-xl border border-white/10">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#080F1C] text-[#E6BD70] uppercase border-b border-white/10">
                    <tr>
                      <th className="px-3 py-2.5">Format</th>
                      <th className="px-3 py-2.5">Mat</th>
                      <th className="px-3 py-2.5">Runs</th>
                      <th className="px-3 py-2.5">Bat Avg</th>
                      <th className="px-3 py-2.5">SR</th>
                      <th className="px-3 py-2.5">50/100</th>
                      <th className="px-3 py-2.5">Wkts</th>
                      <th className="px-3 py-2.5">Bowl Avg</th>
                      <th className="px-3 py-2.5">Econ</th>
                      <th className="px-3 py-2.5">Dot%</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 bg-[#101C2C]/70 text-[#F4F7FC]">
                    {(selectedPlayer.stats || []).length === 0 ? (
                      <tr>
                        <td colSpan={10} className="px-3 py-5 text-center text-[#91A0B3]">
                          No statistics recorded for this player.
                        </td>
                      </tr>
                    ) : (
                      selectedPlayer.stats.map((s) => (
                        <tr key={s.id} className="hover:bg-[#1B2A3D]/60">
                          <td className="px-3 py-2 font-bold">{s.format}</td>
                          <td className="px-3 py-2 font-num">{formatNum(s.matches)}</td>
                          <td className="px-3 py-2 font-num">{formatNum(s.runs)}</td>
                          <td className="px-3 py-2 font-num">{formatNum(s.batting_average, 2)}</td>
                          <td className="px-3 py-2 font-num">{formatNum(s.strike_rate, 2)}</td>
                          <td className="px-3 py-2 font-num">{s.fifties !== null ? `${s.fifties}/${s.hundreds ?? 0}` : 'N/A'}</td>
                          <td className="px-3 py-2 font-num">{formatNum(s.wickets)}</td>
                          <td className="px-3 py-2 font-num">{formatNum(s.bowling_average, 2)}</td>
                          <td className="px-3 py-2 font-num">{formatNum(s.economy, 2)}</td>
                          <td className="px-3 py-2 font-num">{formatNum(s.dot_ball_pct, 1)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <div className="text-[11px] text-[#91A0B3]">
                Source: {selectedPlayer.data_source || 'N/A'} · Updated: {new Date(selectedPlayer.last_updated).toLocaleDateString()}
              </div>
            </div>

            {user && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
                <label className="ms-btn-secondary px-4 py-2 text-xs cursor-pointer">
                  <ImageIcon className="w-3.5 h-3.5 text-[#4DD6C8]" /> Upload Verified Photo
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
                  className="ms-btn-gold px-4 py-2 text-xs cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Edit Player Record
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit/Add Player Modal */}
      {editModal && (
        <div className="fixed inset-0 z-50 bg-[#080F1C]/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto ms-animate-fade-in">
          <form onSubmit={handleSavePlayer} className="ms-surface w-full max-w-lg rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-extrabold text-2xl text-[#E6BD70]">
                {editModal.id ? 'Edit Player' : 'Add New Player'}
              </h2>
              <button type="button" onClick={() => setEditModal(null)} className="text-[#91A0B3] hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="col-span-2">
                <label className="text-xs text-[#91A0B3] font-semibold">Full Name</label>
                <input
                  required
                  value={editModal.name}
                  onChange={(e) => setEditModal({ ...editModal, name: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] focus:outline-none focus:border-[#B8F36B]"
                />
              </div>
              <div>
                <label className="text-xs text-[#91A0B3] font-semibold">Country</label>
                <input
                  required
                  value={editModal.country}
                  onChange={(e) => setEditModal({ ...editModal, country: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] focus:outline-none focus:border-[#B8F36B]"
                />
              </div>
              <div>
                <label className="text-xs text-[#91A0B3] font-semibold">Primary Role</label>
                <select
                  value={editModal.primary_role}
                  onChange={(e) => setEditModal({ ...editModal, primary_role: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] focus:outline-none focus:border-[#B8F36B]"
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
                <label className="text-xs text-[#91A0B3] font-semibold">Status</label>
                <select
                  value={editModal.status}
                  onChange={(e) => setEditModal({ ...editModal, status: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] focus:outline-none focus:border-[#B8F36B]"
                >
                  <option>Active</option>
                  <option>Retired</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-[#91A0B3] font-semibold">Base Price (₹ Cr)</label>
                <input
                  type="number"
                  step="0.05"
                  min="0.1"
                  value={editModal.base_price}
                  onChange={(e) => setEditModal({ ...editModal, base_price: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] font-num focus:outline-none focus:border-[#B8F36B]"
                />
              </div>
              <div>
                <label className="text-xs text-[#91A0B3] font-semibold">Career Start Year</label>
                <input
                  type="number"
                  value={editModal.career_start || ''}
                  onChange={(e) => setEditModal({ ...editModal, career_start: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] font-num focus:outline-none focus:border-[#B8F36B]"
                />
              </div>
              <div>
                <label className="text-xs text-[#91A0B3] font-semibold">Career End Year</label>
                <input
                  type="number"
                  value={editModal.career_end || ''}
                  onChange={(e) => setEditModal({ ...editModal, career_end: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] font-num focus:outline-none focus:border-[#B8F36B]"
                />
              </div>
              <div className="col-span-2">
                <label className="text-xs text-[#91A0B3] font-semibold">Verified Image URL (optional)</label>
                <input
                  value={editModal.image_url || ''}
                  onChange={(e) => setEditModal({ ...editModal, image_url: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] focus:outline-none focus:border-[#B8F36B]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditModal(null)} className="ms-btn-secondary px-4 py-2 text-xs cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="ms-btn-primary px-5 py-2 text-xs cursor-pointer">
                Save Player
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CSV Modal */}
      {csvModal && (
        <div className="fixed inset-0 z-50 bg-[#080F1C]/85 backdrop-blur-md flex items-center justify-center p-4 ms-animate-fade-in">
          <form onSubmit={handleCsvUpload} className="ms-surface w-full max-w-md rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-extrabold text-xl text-[#E6BD70]">Import Players via CSV</h2>
              <button type="button" onClick={() => setCsvModal(false)} className="text-[#91A0B3] hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#91A0B3]">
              Columns: <code className="text-[#4DD6C8] font-semibold">name, country, primary_role, status, base_price, format, matches, runs, batting_average, strike_rate, wickets, bowling_average, economy</code>. Duplicates are skipped automatically.
            </p>
            <input
              type="file"
              name="file"
              accept=".csv,text/csv"
              required
              className="w-full text-xs text-[#91A0B3] file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border file:border-white/15 file:bg-[#080F1C] file:text-[#F4F7FC]"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCsvModal(false)} className="ms-btn-secondary px-4 py-2 text-xs cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="ms-btn-primary px-4 py-2 text-xs cursor-pointer">
                Upload &amp; Import
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Duplicates Modal */}
      {dupModal && (
        <div className="fixed inset-0 z-50 bg-[#080F1C]/85 backdrop-blur-md flex items-center justify-center p-4 ms-animate-fade-in">
          <div className="ms-surface w-full max-w-lg rounded-2xl p-6 space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-extrabold text-xl text-[#E6BD70]">Duplicate Record Check</h2>
              <button onClick={() => setDupModal(null)} className="text-[#91A0B3] hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {dupModal.length === 0 ? (
              <p className="text-sm text-[#4DD6C8] font-semibold">No duplicate player names detected in the database.</p>
            ) : (
              <div className="space-y-2">
                {dupModal.map((d) => (
                  <div key={d.normalized_name} className="p-3 rounded-xl bg-[#080F1C]/80 border border-white/10 text-xs">
                    <div className="font-bold text-[#E6BD70] capitalize">{d.normalized_name} ({d.count} records)</div>
                    <div className="text-[#91A0B3] mt-1 space-y-0.5">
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

      {/* Rating Weights Modal */}
      {weightsModal && (
        <div className="fixed inset-0 z-50 bg-[#080F1C]/85 backdrop-blur-md flex items-center justify-center p-4 ms-animate-fade-in">
          <form onSubmit={saveWeights} className="ms-surface w-full max-w-md rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-extrabold text-xl text-[#E6BD70]">Default Rating Weights</h2>
              <button type="button" onClick={() => setWeightsModal(null)} className="text-[#91A0B3] hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {['batting', 'bowling', 'allrounder', 'wicketkeeping', 'balance'].map((k) => (
              <div key={k} className="flex items-center justify-between gap-4 text-sm">
                <label className="capitalize text-[#F4F7FC] font-semibold">{k}</label>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  max="1"
                  value={weightsModal[k]}
                  onChange={(e) => setWeightsModal({ ...weightsModal, [k]: Number(e.target.value) })}
                  className="w-24 px-3 py-1.5 rounded-xl bg-[#080F1C] border border-white/15 text-[#F4F7FC] font-num text-right focus:outline-none focus:border-[#B8F36B]"
                />
              </div>
            ))}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setWeightsModal(null)} className="ms-btn-secondary px-4 py-2 text-xs cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="ms-btn-primary px-4 py-2 text-xs cursor-pointer">
                Save Weights
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
