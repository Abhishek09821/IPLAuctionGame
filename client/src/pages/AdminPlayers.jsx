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
} from 'lucide-react';
import { apiFetch, formatCr, formatNum } from '../api';
import { useAuth } from '../context/AuthContext';
import PlayerAvatar from '../components/PlayerAvatar';

export default function AdminPlayers() {
  const { user } = useAuth();
  const [players, setPlayers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [filters, setFilters] = useState({ countries: [], roles: [], statuses: [] });
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('All');
  const [role, setRole] = useState('All');
  const [status, setStatus] = useState('All');
  const [sort, setSort] = useState('rating_desc');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [editModal, setEditModal] = useState(null);
  const [csvModal, setCsvModal] = useState(false);
  const [dupModal, setDupModal] = useState(null);
  const [weightsModal, setWeightsModal] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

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
      setErr(e.message);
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
      setErr(e.message);
    }
  };

  const handleSavePlayer = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const payload = {
        ...editModal,
        career_start: editModal.career_start ? Number(editModal.career_start) : null,
        career_end: editModal.career_end ? Number(editModal.career_end) : null,
        base_price: Number(editModal.base_price || 0.5),
      };
      if (editModal.id) {
        await apiFetch(`/api/players/${editModal.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setMsg(`Updated ${editModal.name}`);
      } else {
        await apiFetch('/api/players', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setMsg(`Added ${editModal.name}`);
      }
      setEditModal(null);
      fetchPlayers();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const handleCsvUpload = async (e) => {
    e.preventDefault();
    setErr('');
    const form = new FormData(e.target);
    try {
      const res = await apiFetch('/api/players/import-csv', {
        method: 'POST',
        body: form,
      });
      setMsg(
        `Imported ${res.imported} player(s). Skipped ${res.skippedDuplicates?.length || 0} duplicate(s).`
      );
      setCsvModal(false);
      fetchPlayers();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const handleImageUpload = async (playerId, file) => {
    if (!file) return;
    const form = new FormData();
    form.append('image', file);
    try {
      const res = await apiFetch(`/api/players/${playerId}/image`, {
        method: 'POST',
        body: form,
      });
      setSelectedPlayer((prev) => (prev ? { ...prev, image_url: res.player.image_url } : prev));
      fetchPlayers();
      setMsg('Player image uploaded.');
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const openDuplicates = async () => {
    try {
      const res = await apiFetch('/api/players/duplicates');
      setDupModal(res.duplicates);
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const openWeights = async () => {
    try {
      const res = await apiFetch('/api/players/settings/rating-weights');
      setWeightsModal(res.weights);
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const saveWeights = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/players/settings/rating-weights', {
        method: 'PUT',
        body: JSON.stringify({ weights: weightsModal }),
      });
      setMsg('Default rating weights saved.');
      setWeightsModal(null);
    } catch (e2) {
      setErr(e2.message);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#F59E0B]/40 pb-5">
        <div>
          <div className="text-xs font-mono uppercase tracking-wider text-[#FBBF24] font-bold">Master Registry</div>
          <h1 className="font-display text-4xl text-white uppercase tracking-wide">Player Vault</h1>
          <p className="text-sm text-slate-400">
            {pagination.total.toLocaleString()} cricketers (2000–present) · Cricsheet ball-by-ball statistics
          </p>
        </div>

        {user && (
          <div className="flex flex-wrap items-center gap-2.5">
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
              className="console-btn-yellow px-3.5 py-2 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Player
            </button>
            <button
              onClick={() => setCsvModal(true)}
              className="console-btn-red px-3.5 py-2 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" /> CSV Import
            </button>
            <button
              onClick={openDuplicates}
              className="console-btn-grey px-3.5 py-2 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-[#FBBF24]" /> Duplicates
            </button>
            {user.role === 'admin' && (
              <button
                onClick={openWeights}
                className="console-btn-grey px-3.5 py-2 text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5 text-[#22D3EE]" /> Rating Weights
              </button>
            )}
          </div>
        )}
      </div>

      {msg && (
        <div className="px-4 py-2.5 rounded-md bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#FBBF24] text-sm font-bold flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="text-xs underline cursor-pointer">Dismiss</button>
        </div>
      )}
      {err && (
        <div className="px-4 py-2.5 rounded-md bg-[#E11D48]/15 border border-[#E11D48]/40 text-[#FDA4AF] text-sm font-bold flex justify-between">
          <span>{err}</span>
          <button onClick={() => setErr('')} className="text-xs underline cursor-pointer">Dismiss</button>
        </div>
      )}

      <div className="arena-panel grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 rounded-lg p-4">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search player name or ID..."
            className="w-full pl-9 pr-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-sm text-white focus:outline-none focus:border-[#F59E0B]"
          />
        </div>
        <select
          value={country}
          onChange={(e) => {
            setCountry(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-sm text-white focus:outline-none focus:border-[#F59E0B]"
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
          className="px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-sm text-white focus:outline-none focus:border-[#F59E0B]"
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
          className="px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-sm text-white focus:outline-none focus:border-[#F59E0B]"
        >
          <option value="All">Active & Retired</option>
          <option value="Active">Active</option>
          <option value="Retired">Retired</option>
        </select>
        <select
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-sm text-white focus:outline-none focus:border-[#F59E0B]"
        >
          <option value="rating_desc">Rating: High → Low</option>
          <option value="rating_asc">Rating: Low → High</option>
          <option value="base_price_desc">Base Price: High → Low</option>
          <option value="name_asc">Name: A → Z</option>
        </select>
      </div>

      {loading ? (
        <div className="py-12 text-center text-slate-400 text-sm">Loading players...</div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {players.map((p) => {
            const primaryStat = p.stats?.[0];
            return (
              <div
                key={p.id}
                onClick={() => openDetail(p.id)}
                className="arena-panel rounded-lg hover:border-[#F59E0B] p-4 cursor-pointer transition-colors flex flex-col justify-between gap-3 border-t-2 border-t-[#F59E0B]/70"
              >
                <div className="flex items-start gap-3">
                  <PlayerAvatar player={p} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-white text-sm truncate">{p.name}</div>
                    <div className="text-xs text-slate-400 truncate">
                      {p.country} · {p.primary_role}
                    </div>
                    <div className="flex items-center gap-2 mt-1 text-[11px]">
                      <span className={p.status === 'Active' ? 'text-[#22D3EE] font-bold' : 'text-slate-400'}>
                        {p.status}
                      </span>
                      <span className="text-slate-500 font-mono">
                        {p.career_start || '?'}–{p.career_end || '?'}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="inline-block px-1.5 py-0.5 rounded bg-[#07090F] border border-[#22D3EE]/40 font-mono text-sm font-bold text-[#22D3EE] tabular-nums">
                      {p.calculated_rating !== null ? Number(p.calculated_rating).toFixed(1) : 'N/A'}
                    </div>
                    <div className="text-[10px] text-slate-400 uppercase tracking-wider mt-0.5">Rating</div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-700/70 text-xs">
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase">{primaryStat?.format || 'Stats'} M</div>
                    <div className="font-mono font-semibold text-white">{formatNum(primaryStat?.matches)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase">Runs / Wkts</div>
                    <div className="font-mono font-semibold text-white">
                      {primaryStat ? `${formatNum(primaryStat.runs)} / ${formatNum(primaryStat.wickets)}` : 'N/A'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-slate-400 uppercase">Base</div>
                    <div className="font-mono font-bold text-[#FBBF24]">{formatCr(p.base_price)}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between pt-2">
        <div className="text-xs text-slate-300 font-medium font-mono">
          Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
        </div>
        <div className="flex items-center gap-3">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="console-btn-grey px-3 py-1.5 text-xs flex items-center gap-1 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" /> Prev
          </button>
          <button
            disabled={page >= pagination.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="console-btn-grey px-3 py-1.5 text-xs flex items-center gap-1 cursor-pointer"
          >
            Next <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {selectedPlayer && (
        <div className="fixed inset-0 z-50 bg-[#07090F]/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="arena-panel-gold w-full max-w-3xl rounded-lg p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <PlayerAvatar player={selectedPlayer} size="lg" />
                <div>
                  <div className="text-xs font-mono text-slate-400">{selectedPlayer.external_id}</div>
                  <h2 className="font-display text-4xl text-white uppercase">
                    {selectedPlayer.name}
                  </h2>
                  <div className="text-sm text-slate-300">
                    {selectedPlayer.country} · <span className="text-[#22D3EE]">{selectedPlayer.primary_role}</span>
                    {selectedPlayer.secondary_role ? ` / ${selectedPlayer.secondary_role}` : ''} ·{' '}
                    {selectedPlayer.status} ({selectedPlayer.career_start || '?'}–{selectedPlayer.career_end || '?'})
                  </div>
                  <div className="text-xs text-slate-400 mt-1">
                    Bat: {selectedPlayer.batting_style || 'N/A'} · Bowl: {selectedPlayer.bowling_style || 'N/A'} · Base:{' '}
                    <span className="text-[#FBBF24] font-bold font-mono">{formatCr(selectedPlayer.base_price)}</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSelectedPlayer(null)}
                className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 rounded-md bg-[#07090F]/80 border border-slate-700 p-4">
              <div>
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Overall Rating</div>
                <div className="inline-block mt-0.5 px-2 py-0.5 rounded bg-[#0F172A] border border-[#22D3EE]/40 font-mono text-xl font-bold text-[#22D3EE]">
                  {selectedPlayer.calculated_rating ?? 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Confidence</div>
                <div className="text-sm font-bold text-white mt-1">
                  {selectedPlayer.rating_breakdown?.confidenceLabel || 'N/A'} ({selectedPlayer.rating_confidence ?? 0}%)
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Batting</div>
                <div className="font-mono text-sm font-bold text-[#FBBF24] mt-1">
                  {selectedPlayer.rating_breakdown?.battingScore ?? 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Bowling</div>
                <div className="font-mono text-sm font-bold text-[#22D3EE] mt-1">
                  {selectedPlayer.rating_breakdown?.bowlingScore ?? 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 uppercase font-semibold">All-Round</div>
                <div className="font-mono text-sm font-bold text-white mt-1">
                  {selectedPlayer.rating_breakdown?.allrounderScore ?? 'N/A'}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Career Statistics by Format (Unavailable fields remain N/A)
              </h3>
              <div className="overflow-x-auto rounded-md border border-slate-700">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#0B101E] text-[#FBBF24] uppercase border-b border-slate-700">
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
                  <tbody className="divide-y divide-slate-800 bg-[#07090F]/70 text-slate-200">
                    {(selectedPlayer.stats || []).length === 0 ? (
                      <tr>
                        <td colSpan={10} className="px-3 py-4 text-center text-slate-400">
                          No statistics recorded for this player.
                        </td>
                      </tr>
                    ) : (
                      selectedPlayer.stats.map((s) => (
                        <tr key={s.id} className="hover:bg-[#1E293B]/60">
                          <td className="px-3 py-2 font-bold text-white">{s.format}</td>
                          <td className="px-3 py-2 font-mono">{formatNum(s.matches)}</td>
                          <td className="px-3 py-2 font-mono">{formatNum(s.runs)}</td>
                          <td className="px-3 py-2 font-mono">{formatNum(s.batting_average, 2)}</td>
                          <td className="px-3 py-2 font-mono">{formatNum(s.strike_rate, 2)}</td>
                          <td className="px-3 py-2 font-mono">
                            {s.fifties !== null ? `${s.fifties}/${s.hundreds ?? 0}` : 'N/A'}
                          </td>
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
              <div className="text-[11px] text-slate-400 font-mono">
                Source: {selectedPlayer.data_source || 'N/A'} · Updated:{' '}
                {new Date(selectedPlayer.last_updated).toLocaleDateString()}
              </div>
            </div>

            {user && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-700/70">
                <label className="console-btn-red px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer">
                  <ImageIcon className="w-3.5 h-3.5" /> Import Player Photo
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
                  className="console-btn-yellow px-4 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Edit Player Record
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {editModal && (
        <div className="fixed inset-0 z-50 bg-[#07090F]/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSavePlayer}
            className="arena-panel-gold w-full max-w-lg rounded-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-3xl text-[#FBBF24] uppercase">
                {editModal.id ? 'Edit Player' : 'Add New Player'}
              </h2>
              <button type="button" onClick={() => setEditModal(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="col-span-2">
                <label className="text-xs text-slate-300 font-semibold">Full Name</label>
                <input
                  required
                  value={editModal.name}
                  onChange={(e) => setEditModal({ ...editModal, name: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-white focus:outline-none focus:border-[#F59E0B]"
                />
              </div>
              <div>
                <label className="text-xs text-slate-300 font-semibold">Country</label>
                <input
                  required
                  value={editModal.country}
                  onChange={(e) => setEditModal({ ...editModal, country: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-white focus:outline-none focus:border-[#F59E0B]"
                />
              </div>
              <div>
                <label className="text-xs text-slate-300 font-semibold">Primary Role</label>
                <select
                  value={editModal.primary_role}
                  onChange={(e) => setEditModal({ ...editModal, primary_role: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-white focus:outline-none focus:border-[#F59E0B]"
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
                <label className="text-xs text-slate-300 font-semibold">Status</label>
                <select
                  value={editModal.status}
                  onChange={(e) => setEditModal({ ...editModal, status: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-white focus:outline-none focus:border-[#F59E0B]"
                >
                  <option>Active</option>
                  <option>Retired</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-300 font-semibold">Base Price (₹ Cr)</label>
                <input
                  type="number"
                  step="0.05"
                  min="0.1"
                  value={editModal.base_price}
                  onChange={(e) => setEditModal({ ...editModal, base_price: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-white font-mono focus:outline-none focus:border-[#F59E0B]"
                />
              </div>
              <div>
                <label className="text-xs text-slate-300 font-semibold">Career Start Year</label>
                <input
                  type="number"
                  value={editModal.career_start || ''}
                  onChange={(e) => setEditModal({ ...editModal, career_start: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-white font-mono focus:outline-none focus:border-[#F59E0B]"
                />
              </div>
              <div>
                <label className="text-xs text-slate-300 font-semibold">Career End Year</label>
                <input
                  type="number"
                  value={editModal.career_end || ''}
                  onChange={(e) => setEditModal({ ...editModal, career_end: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-white font-mono focus:outline-none focus:border-[#F59E0B]"
                />
              </div>
              <div className="col-span-2">
                <label className="text-xs text-slate-300 font-semibold">Image URL (optional)</label>
                <input
                  value={editModal.image_url || ''}
                  onChange={(e) => setEditModal({ ...editModal, image_url: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-white focus:outline-none focus:border-[#F59E0B]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditModal(null)}
                className="console-btn-grey px-4 py-2 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="console-btn-yellow px-5 py-2 text-xs cursor-pointer"
              >
                Save Player
              </button>
            </div>
          </form>
        </div>
      )}

      {csvModal && (
        <div className="fixed inset-0 z-50 bg-[#07090F]/85 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCsvUpload}
            className="arena-panel-gold w-full max-w-md rounded-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl text-[#FBBF24] uppercase">Import Players via CSV</h2>
              <button type="button" onClick={() => setCsvModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-300">
              Columns supported: <code className="text-[#22D3EE] font-bold">name, country, primary_role, status, base_price, format, matches, runs, batting_average, strike_rate, wickets, bowling_average, economy</code>. Duplicates are automatically detected and skipped.
            </p>
            <input
              type="file"
              name="file"
              accept=".csv,text/csv"
              required
              className="w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-md file:border file:border-slate-700 file:bg-[#07090F] file:text-white"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCsvModal(false)} className="console-btn-grey px-4 py-2 text-xs cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="console-btn-yellow px-4 py-2 text-xs cursor-pointer">
                Upload & Import
              </button>
            </div>
          </form>
        </div>
      )}

      {dupModal && (
        <div className="fixed inset-0 z-50 bg-[#07090F]/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="arena-panel-gold w-full max-w-lg rounded-lg p-6 space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl text-[#FBBF24] uppercase">Duplicate Record Check</h2>
              <button onClick={() => setDupModal(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {dupModal.length === 0 ? (
              <p className="text-sm text-[#22D3EE] font-semibold">No duplicate player names detected in the database.</p>
            ) : (
              <div className="space-y-2">
                {dupModal.map((d) => (
                  <div key={d.normalized_name} className="p-3 rounded-md bg-[#07090F]/80 border border-slate-700 text-xs">
                    <div className="font-bold text-[#FBBF24] capitalize">{d.normalized_name} ({d.count} records)</div>
                    <div className="text-slate-400 mt-1 space-y-0.5">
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

      {weightsModal && (
        <div className="fixed inset-0 z-50 bg-[#07090F]/85 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={saveWeights} className="arena-panel-gold w-full max-w-md rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl text-[#FBBF24] uppercase">Default Rating Weights</h2>
              <button type="button" onClick={() => setWeightsModal(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {['batting', 'bowling', 'allrounder', 'wicketkeeping', 'balance'].map((k) => (
              <div key={k} className="flex items-center justify-between gap-4 text-sm">
                <label className="capitalize text-slate-300 font-semibold">{k}</label>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  max="1"
                  value={weightsModal[k]}
                  onChange={(e) => setWeightsModal({ ...weightsModal, [k]: Number(e.target.value) })}
                  className="w-24 px-2.5 py-1.5 rounded-md bg-[#07090F] border border-slate-700 text-white font-mono text-right focus:outline-none focus:border-[#F59E0B]"
                />
              </div>
            ))}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setWeightsModal(null)} className="console-btn-grey px-4 py-2 text-xs cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="console-btn-yellow px-4 py-2 text-xs cursor-pointer">
                Save Weights
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
