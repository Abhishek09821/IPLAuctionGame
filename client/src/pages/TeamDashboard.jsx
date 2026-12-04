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

  if (error) {
    return <div className="max-w-5xl mx-auto px-4 py-12 text-red-300 font-semibold text-sm">{error}</div>;
  }
  if (!data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <SkeletonBlock className="h-20 w-full rounded-2xl" />
        <SkeletonBlock className="h-64 w-full rounded-2xl" />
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6 ms-animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div className="flex items-center gap-3.5">
          <button onClick={() => navigate(-1)} className="ms-btn-secondary p-2.5 cursor-pointer" aria-label="Back">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: team.color }} />
              <span className="text-xs font-num font-bold px-2 py-0.5 rounded-md bg-[#101C2C] border border-[#E6BD70]/40 text-[#E6BD70]">
                {team.short_name}
              </span>
              <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#F4F7FC]">{team.team_name}</h1>
            </div>
            <p className="text-xs text-[#91A0B3] mt-1">
              Owner: <strong className="text-[#F4F7FC]">{team.owner_display_name || 'Unclaimed'}</strong>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {['xi_selection', 'completed'].includes(team.room_status) && (
            <Link to={`/room/${roomId}/xi`} className="ms-btn-primary px-5 py-2.5 text-xs">
              Select Playing XI
            </Link>
          )}
          {['finished', 'xi_locked'].includes(team.room_status) && (
            <Link to={`/room/${roomId}/results`} className="ms-btn-gold px-4 py-2.5 text-xs">
              Championship Results
            </Link>
          )}
        </div>
      </div>

      {/* Purse & Squad Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          ['Initial Purse', formatCr(team.initial_purse), 'text-[#F4F7FC]'],
          ['Remaining Purse', formatCr(team.remaining_purse), 'text-[#E6BD70]'],
          ['Total Spent', formatCr(team.total_spent), 'text-[#4DD6C8]'],
          ['Squad Size', `${roster.length} / ${team.squad_size}`, 'text-[#F4F7FC]'],
          ['Open Slots', `${Math.max(0, team.squad_size - roster.length)}`, 'text-[#91A0B3]'],
          ['XI Status', team.xi_submitted ? 'Submitted ✓' : 'Pending', team.xi_submitted ? 'text-[#B8F36B]' : 'text-[#91A0B3]'],
        ].map(([label, val, cls]) => (
          <div key={label} className="ms-surface rounded-2xl p-4">
            <div className="text-[11px] uppercase tracking-wider text-[#91A0B3] font-semibold">{label}</div>
            <div className={`font-num text-xl font-extrabold mt-1 ${cls}`}>{val}</div>
          </div>
        ))}
      </div>

      {/* Player Comparison Drawer */}
      {comparePlayers.length > 0 && (
        <div className="ms-card-gold rounded-2xl p-5 space-y-3 ms-animate-fade-in">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg text-[#E6BD70] flex items-center gap-2">
              <GitCompare className="w-5 h-5" /> Player Comparison ({comparePlayers.length}/3)
            </h2>
            <button onClick={() => setCompareIds([])} className="text-xs text-[#91A0B3] hover:text-white cursor-pointer">
              Clear
            </button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#080F1C] text-[#E6BD70] border-b border-white/10 uppercase">
                <tr>
                  <th className="py-2.5 px-3">Player</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3">Price</th>
                  <th className="py-2.5 px-3">Rating</th>
                  <th className="py-2.5 px-3">Format</th>
                  <th className="py-2.5 px-3">Runs</th>
                  <th className="py-2.5 px-3">Bat Avg / SR</th>
                  <th className="py-2.5 px-3">Wkts</th>
                  <th className="py-2.5 px-3">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 bg-[#101C2C]/75 text-[#F4F7FC]">
                {comparePlayers.map((p) => {
                  const s = p.stats?.[0];
                  return (
                    <tr key={p.id}>
                      <td className="py-2.5 px-3 font-bold">{p.name}</td>
                      <td className="py-2.5 px-3 text-[#91A0B3]">{p.primary_role}</td>
                      <td className="py-2.5 px-3 font-num text-[#E6BD70] font-bold">{formatCr(p.purchase_price)}</td>
                      <td className="py-2.5 px-3 font-num text-[#4DD6C8] font-bold">{p.calculated_rating ?? 'N/A'}</td>
                      <td className="py-2.5 px-3 text-[#91A0B3]">{s?.format || 'N/A'}</td>
                      <td className="py-2.5 px-3 font-num">{formatNum(s?.runs)}</td>
                      <td className="py-2.5 px-3 font-num">{formatNum(s?.batting_average, 1)} / {formatNum(s?.strike_rate, 1)}</td>
                      <td className="py-2.5 px-3 font-num">{formatNum(s?.wickets)}</td>
                      <td className="py-2.5 px-3 font-num">{formatNum(s?.economy, 2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Squad Roster */}
      <div className="ms-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display font-bold text-xl text-[#F4F7FC]">Squad Roster &amp; Purchase History</h2>
          <div className="flex flex-wrap gap-1.5">
            {['All', 'Batter', 'Wicketkeeper', 'All-Rounder', 'Bowler'].map((r) => (
              <button
                key={r}
                onClick={() => setRoleFilter(r)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer border transition-colors ${
                  roleFilter === r
                    ? 'bg-[#B8F36B] text-[#080F1C] border-[#B8F36B]'
                    : 'bg-[#080F1C] text-[#91A0B3] border-white/10 hover:text-[#F4F7FC]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {filteredRoster.length === 0 ? (
          <p className="text-sm text-[#91A0B3] py-8 text-center">No players purchased in this category yet.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredRoster.map((p) => {
              const isComparing = compareIds.includes(p.id);
              const inXI = playingXI.some((x) => x.player_id === p.id);
              const rm = getRoleMeta(p.primary_role);
              return (
                <div
                  key={p.id}
                  className="ms-card-interactive rounded-2xl border border-white/10 bg-[#080F1C]/75 hover:border-[#4DD6C8]/45 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <PlayerAvatar player={p} size="md" />
                      <div className="min-w-0">
                        <div className="font-display font-bold text-[#F4F7FC] text-sm truncate">{p.name}</div>
                        <div className="text-xs text-[#91A0B3] flex items-center gap-1.5 mt-0.5">
                          <span>{getCountryFlag(p.country)} {p.country}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] border ${rm.badgeClass}`}>{rm.short}</span>
                        </div>
                        {inXI && (
                          <span className="inline-block mt-1.5 text-[10px] px-2 py-0.5 rounded-md bg-[#4DD6C8]/15 border border-[#4DD6C8]/35 text-[#4DD6C8] font-bold">
                            In Playing XI
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-num text-sm font-extrabold text-[#E6BD70]">{formatCr(p.purchase_price)}</div>
                      <div className="text-[11px] font-num text-[#4DD6C8]">Rtg {p.calculated_rating ?? 'N/A'}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2.5 border-t border-white/10 text-xs">
                    <button onClick={() => setStatModal(p)} className="text-[#4DD6C8] hover:underline cursor-pointer font-semibold">
                      Career Stats
                    </button>
                    <button
                      onClick={() => toggleCompare(p.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border ${
                        isComparing
                          ? 'bg-[#B8F36B] border-[#B8F36B] text-[#080F1C]'
                          : 'bg-[#101C2C] border-white/15 text-[#F4F7FC] hover:border-[#E6BD70]'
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
        <div className="fixed inset-0 z-50 bg-[#080F1C]/85 backdrop-blur-md flex items-center justify-center p-4 ms-animate-fade-in">
          <div className="ms-card-gold w-full max-w-2xl rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display font-extrabold text-2xl text-[#E6BD70]">{statModal.name}</h3>
                <p className="text-xs text-[#91A0B3]">
                  {getCountryFlag(statModal.country)} {statModal.country} · {statModal.primary_role} · Bought for{' '}
                  <span className="text-[#B8F36B] font-num font-bold">{formatCr(statModal.purchase_price)}</span>
                </p>
              </div>
              <button onClick={() => setStatModal(null)} className="text-[#91A0B3] hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#080F1C] text-[#E6BD70] uppercase border-b border-white/10">
                  <tr>
                    <th className="px-3 py-2.5">Format</th>
                    <th className="px-3 py-2.5">Mat</th>
                    <th className="px-3 py-2.5">Runs</th>
                    <th className="px-3 py-2.5">Avg</th>
                    <th className="px-3 py-2.5">SR</th>
                    <th className="px-3 py-2.5">Wkts</th>
                    <th className="px-3 py-2.5">Econ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 bg-[#101C2C]/75 text-[#F4F7FC]">
                  {(statModal.stats || []).map((s) => (
                    <tr key={s.id}>
                      <td className="px-3 py-2 font-bold">{s.format}</td>
                      <td className="px-3 py-2 font-num">{formatNum(s.matches)}</td>
                      <td className="px-3 py-2 font-num">{formatNum(s.runs)}</td>
                      <td className="px-3 py-2 font-num">{formatNum(s.batting_average, 2)}</td>
                      <td className="px-3 py-2 font-num">{formatNum(s.strike_rate, 1)}</td>
                      <td className="px-3 py-2 font-num">{formatNum(s.wickets)}</td>
                      <td className="px-3 py-2 font-num">{formatNum(s.economy, 2)}</td>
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
