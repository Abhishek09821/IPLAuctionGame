import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, GitCompare, X } from 'lucide-react';
import { apiFetch, formatCr, formatNum } from '../api';
import PlayerAvatar from '../components/PlayerAvatar';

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
    return <div className="max-w-5xl mx-auto px-4 py-12 text-[#FF3B5C] text-sm">{error}</div>;
  }
  if (!data) {
    return <div className="max-w-5xl mx-auto px-4 py-12 text-[#C4B5FD] text-sm">Loading team dashboard...</div>;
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#3B1A72] pb-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="comic-btn p-2 rounded-md bg-[#231042] hover:bg-[#3B1A72] text-[#FAF5FF] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-sm border border-[#05020A]" style={{ backgroundColor: team.color }} />
              <span className="text-xs font-mono font-bold text-[#FFE600]">{team.short_name}</span>
              <h1 className="font-display text-4xl text-[#FAF5FF]">{team.team_name}</h1>
            </div>
            <p className="text-xs text-[#C4B5FD]">
              Owner: <strong className="text-[#FAF5FF]">{team.owner_display_name || 'Unclaimed'}</strong>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {['xi_selection', 'completed'].includes(team.room_status) && (
            <Link
              to={`/room/${roomId}/xi`}
              className="comic-btn px-4 py-2 rounded-md bg-[#FFE600] hover:bg-[#FEF08A] text-[#0E071B] font-bold text-xs uppercase"
            >
              Select Playing XI
            </Link>
          )}
          {['finished', 'xi_locked'].includes(team.room_status) && (
            <Link
              to={`/room/${roomId}/results`}
              className="comic-btn px-4 py-2 rounded-md bg-[#3B1A72] text-[#FAF5FF] font-bold text-xs uppercase"
            >
              View Championship Results
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          ['Initial Purse', formatCr(team.initial_purse), 'text-[#FAF5FF]'],
          ['Remaining Purse', formatCr(team.remaining_purse), 'text-[#FFE600]'],
          ['Total Spent', formatCr(team.total_spent), 'text-[#FAF5FF]'],
          ['Squad Size', `${roster.length} / ${team.squad_size}`, 'text-[#FAF5FF]'],
          ['Remaining Slots', `${Math.max(0, team.squad_size - roster.length)}`, 'text-[#C4B5FD]'],
          ['XI Status', team.xi_submitted ? 'Submitted ✓' : 'Pending', team.xi_submitted ? 'text-[#FFE600]' : 'text-[#C4B5FD]'],
        ].map(([label, val, cls]) => (
          <div key={label} className="comic-panel rounded-lg bg-[#231042] p-4">
            <div className="text-[11px] uppercase tracking-wider text-[#C4B5FD]">{label}</div>
            <div className={`font-mono text-xl font-bold mt-1 ${cls}`}>{val}</div>
          </div>
        ))}
      </div>

      {comparePlayers.length > 0 && (
        <div className="comic-panel-accent rounded-lg bg-[#231042] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl text-[#FFE600] flex items-center gap-2">
              <GitCompare className="w-5 h-5" /> PLAYER COMPARISON ({comparePlayers.length}/3)
            </h2>
            <button onClick={() => setCompareIds([])} className="text-xs text-[#C4B5FD] hover:text-[#FFE600] cursor-pointer">
              Clear
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#3B1A72] text-[#FFE600] border-b-2 border-[#5B21B6] uppercase">
                <tr>
                  <th className="py-2 px-3">Player</th>
                  <th className="py-2 px-3">Role</th>
                  <th className="py-2 px-3">Price</th>
                  <th className="py-2 px-3">Rating</th>
                  <th className="py-2 px-3">Primary Format</th>
                  <th className="py-2 px-3">Runs</th>
                  <th className="py-2 px-3">Bat Avg / SR</th>
                  <th className="py-2 px-3">Wkts</th>
                  <th className="py-2 px-3">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2E1459] bg-[#0E071B]">
                {comparePlayers.map((p) => {
                  const s = p.stats?.[0];
                  return (
                    <tr key={p.id}>
                      <td className="py-2.5 px-3 font-bold text-[#FAF5FF]">{p.name}</td>
                      <td className="py-2.5 px-3 text-[#C4B5FD]">{p.primary_role}</td>
                      <td className="py-2.5 px-3 font-mono text-[#FFE600] font-bold">{formatCr(p.purchase_price)}</td>
                      <td className="py-2.5 px-3 font-mono text-[#FAF5FF] font-bold">{p.calculated_rating ?? 'N/A'}</td>
                      <td className="py-2.5 px-3 text-[#C4B5FD]">{s?.format || 'N/A'}</td>
                      <td className="py-2.5 px-3 font-mono">{formatNum(s?.runs)}</td>
                      <td className="py-2.5 px-3 font-mono">
                        {formatNum(s?.batting_average, 1)} / {formatNum(s?.strike_rate, 1)}
                      </td>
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

      <div className="comic-panel rounded-lg bg-[#231042] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl text-[#FAF5FF]">SQUAD ROSTER & PURCHASE HISTORY</h2>
          <div className="flex flex-wrap gap-1.5">
            {['All', 'Batter', 'Wicketkeeper', 'All-Rounder', 'Bowler'].map((r) => (
              <button
                key={r}
                onClick={() => setRoleFilter(r)}
                className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                  roleFilter === r
                    ? 'bg-[#FFE600] text-[#0E071B]'
                    : 'bg-[#0E071B] text-[#C4B5FD] border-2 border-[#5B21B6] hover:text-[#FAF5FF]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {filteredRoster.length === 0 ? (
          <p className="text-sm text-[#C4B5FD] py-6 text-center">No players purchased in this category yet.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredRoster.map((p) => {
              const isComparing = compareIds.includes(p.id);
              const inXI = playingXI.some((x) => x.player_id === p.id);
              return (
                <div
                  key={p.id}
                  className="rounded-md border-2 border-[#5B21B6] bg-[#0E071B] p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <PlayerAvatar player={p} size="md" />
                      <div className="min-w-0">
                        <div className="font-bold text-[#FAF5FF] text-sm truncate">{p.name}</div>
                        <div className="text-xs text-[#C4B5FD]">
                          {p.country} · {p.primary_role}
                        </div>
                        {inXI && (
                          <span className="inline-block mt-1 text-[10px] px-1.5 py-0.5 rounded bg-[#FFE600] text-[#0E071B] font-bold">
                            In Playing XI
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-bold text-[#FFE600]">
                        {formatCr(p.purchase_price)}
                      </div>
                      <div className="text-[11px] font-mono text-[#C4B5FD]">
                        Rtg {p.calculated_rating ?? 'N/A'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#2E1459] text-xs">
                    <button
                      onClick={() => setStatModal(p)}
                      className="text-[#FFE600] hover:underline cursor-pointer font-bold"
                    >
                      View Stats
                    </button>
                    <button
                      onClick={() => toggleCompare(p.id)}
                      className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                        isComparing
                          ? 'bg-[#FFE600] text-[#0E071B]'
                          : 'bg-[#231042] border border-[#5B21B6] text-[#FAF5FF] hover:bg-[#3B1A72]'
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
        <div className="fixed inset-0 z-50 bg-[#0E071B]/85 flex items-center justify-center p-4">
          <div className="comic-panel-accent w-full max-w-2xl rounded-lg bg-[#231042] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-3xl text-[#FFE600]">{statModal.name}</h3>
                <p className="text-xs text-[#C4B5FD]">
                  {statModal.country} · {statModal.primary_role} · Bought for {formatCr(statModal.purchase_price)}
                </p>
              </div>
              <button onClick={() => setStatModal(null)} className="text-[#C4B5FD]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-x-auto rounded-md border-2 border-[#5B21B6]">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#3B1A72] text-[#FFE600] uppercase border-b-2 border-[#5B21B6]">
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
                <tbody className="divide-y divide-[#2E1459] bg-[#0E071B]">
                  {(statModal.stats || []).map((s) => (
                    <tr key={s.id}>
                      <td className="px-3 py-2 font-bold text-[#FAF5FF]">{s.format}</td>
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
