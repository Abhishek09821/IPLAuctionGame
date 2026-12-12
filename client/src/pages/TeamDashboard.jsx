import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, GitCompare, X } from 'lucide-react';
import { apiFetch, formatCr, formatNum } from '../api';
import PlayerAvatar from '../components/PlayerAvatar';
import { SkeletonBlock } from '../components/Skeleton';
import { getCountryFlag, getRoleMeta } from '../utils/playerMeta';

export default function TeamDashboard() {
  const { roomId, teamId } = useParams();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [roleFilter, setRoleFilter] = useState('All');
  const [compareIds, setCompareIds] = useState([]);
  const [statModal, setStatModal] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch(`/api/rooms/${roomId}/teams/${teamId}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [roomId, teamId]);

  if (error) return <div className="max-w-5xl mx-auto px-4 py-12 text-[#B91C1C] font-bold text-sm">{error}</div>;
  if (!data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-5">
        <SkeletonBlock className="h-20 rounded-2xl" />
        <SkeletonBlock className="h-64 rounded-2xl" />
      </div>
    );
  }

  const { team, roster, playingXI } = data;
  const filteredRoster = roster.filter((p) => {
    if (roleFilter === 'All') return true;
    if (roleFilter === 'Bowler') return ['Bowler', 'Fast Bowler', 'Spin Bowler'].includes(p.primary_role);
    return p.primary_role === roleFilter;
  });

  const comparePlayers = roster.filter((p) => compareIds.includes(p.id));
  const toggleCompare = (id) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : [...prev.slice(1), id]
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-6 comic-animate-in">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#111827] pb-4">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="comic-btn-white p-2 cursor-pointer" aria-label="Back">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-sm border-2 border-[#111827]" style={{ backgroundColor: team.color }} />
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-[#166534] text-[#FACC15] border border-[#111827]">
                {team.short_name}
              </span>
              <h1 className="font-comic text-4xl text-[#111827]">{team.team_name}</h1>
            </div>
            <p className="text-xs font-semibold text-[#4B5563]">
              Owner: <strong className="text-[#111827]">{team.owner_display_name || 'Open'}</strong>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {['xi_selection', 'completed'].includes(team.room_status) && (
            <Link to={`/room/${roomId}/xi`} className="comic-btn-red px-5 py-2 text-xs">
              Build Playing XI
            </Link>
          )}
          {['finished', 'xi_locked'].includes(team.room_status) && (
            <Link to={`/room/${roomId}/results`} className="comic-btn-gold px-4 py-2 text-xs">
              Championship Results
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          ['Initial Purse', formatCr(team.initial_purse), 'text-[#111827]'],
          ['Remaining Purse', formatCr(team.remaining_purse), 'text-[#166534]'],
          ['Total Spent', formatCr(team.total_spent), 'text-[#B91C1C]'],
          ['Squad Size', `${roster.length} / ${team.squad_size}`, 'text-[#111827]'],
          ['Open Slots', `${Math.max(0, team.squad_size - roster.length)}`, 'text-[#4B5563]'],
          ['XI Status', team.xi_submitted ? 'Submitted ✓' : 'Pending', team.xi_submitted ? 'text-[#166534]' : 'text-[#B91C1C]'],
        ].map(([label, val, cls]) => (
          <div key={label} className="comic-card p-4">
            <div className="text-[11px] uppercase font-bold text-[#4B5563]">{label}</div>
            <div className={`font-mono text-xl font-extrabold mt-1 ${cls}`}>{val}</div>
          </div>
        ))}
      </div>

      {comparePlayers.length > 0 && (
        <div className="comic-card-gold p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-comic text-2xl text-[#111827] flex items-center gap-2">
              <GitCompare className="w-5 h-5 text-[#B91C1C]" /> PLAYER COMPARISON ({comparePlayers.length}/3)
            </h2>
            <button onClick={() => setCompareIds([])} className="text-xs font-bold underline cursor-pointer">
              Clear
            </button>
          </div>
          <div className="overflow-x-auto rounded-xl border-2 border-[#111827]">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#166534] text-[#FACC15] uppercase border-b-2 border-[#111827]">
                <tr>
                  <th className="py-2 px-3">Player</th>
                  <th className="py-2 px-3">Role</th>
                  <th className="py-2 px-3">Price</th>
                  <th className="py-2 px-3">Rating</th>
                  <th className="py-2 px-3">Format</th>
                  <th className="py-2 px-3">Runs</th>
                  <th className="py-2 px-3">Bat Avg / SR</th>
                  <th className="py-2 px-3">Wkts</th>
                  <th className="py-2 px-3">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#111827]/15 bg-white">
                {comparePlayers.map((p) => {
                  const s = p.stats?.[0];
                  return (
                    <tr key={p.id}>
                      <td className="py-2.5 px-3 font-bold">{p.name}</td>
                      <td className="py-2.5 px-3">{p.primary_role}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-[#B91C1C]">{formatCr(p.purchase_price)}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-[#166534]">{p.calculated_rating ?? 'N/A'}</td>
                      <td className="py-2.5 px-3">{s?.format || 'N/A'}</td>
                      <td className="py-2.5 px-3 font-mono">{formatNum(s?.runs)}</td>
                      <td className="py-2.5 px-3 font-mono">{formatNum(s?.batting_average, 1)} / {formatNum(s?.strike_rate, 1)}</td>
                      <td className="py-2.5 px-3 font-mono">{formatNum(s?.wickets)}</td>
                      <td className="py-2.5 px-3 font-mono">{formatNum(s?.economy, 2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="comic-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-comic text-3xl text-[#111827]">SQUAD ROSTER</h2>
          <div className="flex flex-wrap gap-1.5">
            {['All', 'Batter', 'Wicketkeeper', 'All-Rounder', 'Bowler'].map((r) => (
              <button
                key={r}
                onClick={() => setRoleFilter(r)}
                className={`px-3 py-1 rounded-xl text-xs font-bold border-2 border-[#111827] cursor-pointer ${
                  roleFilter === r ? 'bg-[#166534] text-[#FACC15]' : 'bg-[#F4FBF7] text-[#111827]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {filteredRoster.length === 0 ? (
          <p className="text-sm text-[#4B5563] py-6 text-center">No players purchased in this category yet.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredRoster.map((p) => {
              const isComparing = compareIds.includes(p.id);
              const inXI = playingXI.some((x) => x.player_id === p.id);
              const rm = getRoleMeta(p.primary_role);
              return (
                <div key={p.id} className="rounded-xl border-2 border-[#111827] bg-[#F4FBF7] p-3.5 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <PlayerAvatar player={p} size="md" />
                      <div className="min-w-0">
                        <div className="font-display font-bold text-[#111827] text-sm truncate">{p.name}</div>
                        <div className="text-xs text-[#4B5563]">
                          {getCountryFlag(p.country)} {p.country} · <span style={{ color: rm.accentHex }} className="font-bold">{rm.short}</span>
                        </div>
                        {inXI && (
                          <span className="inline-block mt-1 text-[10px] px-2 py-0.5 rounded bg-[#166534] text-[#FACC15] font-bold">
                            In Playing XI
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-extrabold text-[#B91C1C]">{formatCr(p.purchase_price)}</div>
                      <div className="text-[11px] font-mono font-bold text-[#166534]">Rtg {p.calculated_rating ?? 'N/A'}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#111827]/15 text-xs">
                    <button onClick={() => setStatModal(p)} className="text-[#166534] hover:underline cursor-pointer font-bold">
                      View Stats
                    </button>
                    <button
                      onClick={() => toggleCompare(p.id)}
                      className={`px-2.5 py-1 rounded-lg border-2 border-[#111827] text-[11px] font-bold cursor-pointer ${
                        isComparing ? 'bg-[#FACC15]' : 'bg-white'
                      }`}
                    >
                      {isComparing ? 'Comparing ✓' : 'Compare'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {statModal && (
        <div className="fixed inset-0 z-50 bg-[#111827]/75 flex items-center justify-center p-4">
          <div className="comic-card w-full max-w-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-comic text-3xl text-[#166534]">{statModal.name}</h3>
                <p className="text-xs font-semibold text-[#4B5563]">
                  {getCountryFlag(statModal.country)} {statModal.country} · {statModal.primary_role} · {formatCr(statModal.purchase_price)}
                </p>
              </div>
              <button onClick={() => setStatModal(null)} className="comic-btn-white p-1.5 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-x-auto rounded-xl border-2 border-[#111827]">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#166534] text-[#FACC15] uppercase border-b-2 border-[#111827]">
                  <tr>
                    <th className="px-3 py-2">Format</th>
                    <th className="px-3 py-2">Mat</th>
                    <th className="px-3 py-2">Runs</th>
                    <th className="px-3 py-2">Avg</th>
                    <th className="px-3 py-2">SR</th>
                    <th className="px-3 py-2">Wkts</th>
                    <th className="px-3 py-2">Econ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#111827]/15 bg-white">
                  {(statModal.stats || []).map((s) => (
                    <tr key={s.id}>
                      <td className="px-3 py-2 font-bold">{s.format}</td>
                      <td className="px-3 py-2 font-mono">{formatNum(s.matches)}</td>
                      <td className="px-3 py-2 font-mono">{formatNum(s.runs)}</td>
                      <td className="px-3 py-2 font-mono">{formatNum(s.batting_average, 2)}</td>
                      <td className="px-3 py-2 font-mono">{formatNum(s.strike_rate, 1)}</td>
                      <td className="px-3 py-2 font-mono">{formatNum(s.wickets)}</td>
                      <td className="px-3 py-2 font-mono">{formatNum(s.economy, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
