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
    return <div className="max-w-5xl mx-auto px-4 py-12 text-[#FCA5A5] text-sm">{error}</div>;
  }
  if (!data) {
    return <div className="max-w-5xl mx-auto px-4 py-12 text-[#A1A1AA] text-sm">Loading team dashboard...</div>;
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
      <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#B91C1C] pb-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="comic-btn p-2 rounded-md bg-[#212329] hover:bg-[#991B1B] text-[#F4F4F5] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-sm border border-[#090A0C]" style={{ backgroundColor: team.color }} />
              <span className="text-xs font-mono font-bold text-[#FFE600]">{team.short_name}</span>
              <h1 className="font-display text-4xl text-[#F4F4F5]">{team.team_name}</h1>
            </div>
            <p className="text-xs text-[#A1A1AA]">
              Owner: <strong className="text-[#F4F4F5]">{team.owner_display_name || 'Unclaimed'}</strong>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {['xi_selection', 'completed'].includes(team.room_status) && (
            <Link
              to={`/room/${roomId}/xi`}
              className="comic-btn px-4 py-2 rounded-md bg-[#FFE600] hover:bg-[#FEF08A] text-[#111216] font-bold text-xs uppercase"
            >
              Select Playing XI
            </Link>
          )}
          {['finished', 'xi_locked'].includes(team.room_status) && (
            <Link
              to={`/room/${roomId}/results`}
              className="comic-btn px-4 py-2 rounded-md bg-[#991B1B] text-[#F4F4F5] font-bold text-xs uppercase"
            >
              View Championship Results
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          ['Initial Purse', formatCr(team.initial_purse), 'text-[#F4F4F5]'],
          ['Remaining Purse', formatCr(team.remaining_purse), 'text-[#FFE600]'],
          ['Total Spent', formatCr(team.total_spent), 'text-[#F4F4F5]'],
          ['Squad Size', `${roster.length} / ${team.squad_size}`, 'text-[#F4F4F5]'],
          ['Remaining Slots', `${Math.max(0, team.squad_size - roster.length)}`, 'text-[#A1A1AA]'],
          ['XI Status', team.xi_submitted ? 'Submitted ✓' : 'Pending', team.xi_submitted ? 'text-[#FFE600]' : 'text-[#A1A1AA]'],
        ].map(([label, val, cls]) => (
          <div key={label} className="comic-panel rounded-lg bg-[#212329] p-4">
            <div className="text-[11px] uppercase tracking-wider text-[#A1A1AA]">{label}</div>
            <div className={`font-mono text-xl font-bold mt-1 ${cls}`}>{val}</div>
          </div>
        ))}
      </div>

      {comparePlayers.length > 0 && (
        <div className="comic-panel-accent rounded-lg bg-[#212329] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl text-[#FFE600] flex items-center gap-2">
              <GitCompare className="w-5 h-5" /> PLAYER COMPARISON ({comparePlayers.length}/3)
            </h2>
            <button onClick={() => setCompareIds([])} className="text-xs text-[#A1A1AA] hover:text-[#FFE600] cursor-pointer">
              Clear
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#991B1B] text-[#FFE600] border-b-2 border-[#B91C1C] uppercase">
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
              <tbody className="divide-y divide-[#27272A] bg-[#111216]">
                {comparePlayers.map((p) => {
                  const s = p.stats?.[0];
                  return (
                    <tr key={p.id}>
                      <td className="py-2.5 px-3 font-bold text-[#F4F4F5]">{p.name}</td>
                      <td className="py-2.5 px-3 text-[#A1A1AA]">{p.primary_role}</td>
                      <td className="py-2.5 px-3 font-mono text-[#FFE600] font-bold">{formatCr(p.purchase_price)}</td>
                      <td className="py-2.5 px-3 font-mono text-[#F4F4F5] font-bold">{p.calculated_rating ?? 'N/A'}</td>
                      <td className="py-2.5 px-3 text-[#A1A1AA]">{s?.format || 'N/A'}</td>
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

      <div className="comic-panel rounded-lg bg-[#212329] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl text-[#F4F4F5]">SQUAD ROSTER & PURCHASE HISTORY</h2>
          <div className="flex flex-wrap gap-1.5">
            {['All', 'Batter', 'Wicketkeeper', 'All-Rounder', 'Bowler'].map((r) => (
              <button
                key={r}
                onClick={() => setRoleFilter(r)}
                className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                  roleFilter === r
                    ? 'bg-[#FFE600] text-[#111216]'
                    : 'bg-[#111216] text-[#A1A1AA] border-2 border-[#3F3F46] hover:text-[#F4F4F5]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {filteredRoster.length === 0 ? (
          <p className="text-sm text-[#A1A1AA] py-6 text-center">No players purchased in this category yet.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredRoster.map((p) => {
              const isComparing = compareIds.includes(p.id);
              const inXI = playingXI.some((x) => x.player_id === p.id);
              return (
                <div
                  key={p.id}
                  className="rounded-md border-2 border-[#3F3F46] bg-[#111216] p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <PlayerAvatar player={p} size="md" />
                      <div className="min-w-0">
                        <div className="font-bold text-[#F4F4F5] text-sm truncate">{p.name}</div>
                        <div className="text-xs text-[#A1A1AA]">
                          {p.country} · {p.primary_role}
                        </div>
                        {inXI && (
                          <span className="inline-block mt-1 text-[10px] px-1.5 py-0.5 rounded bg-[#FFE600] text-[#111216] font-bold">
                            In Playing XI
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-bold text-[#FFE600]">
                        {formatCr(p.purchase_price)}
                      </div>
                      <div className="text-[11px] font-mono text-[#A1A1AA]">
                        Rtg {p.calculated_rating ?? 'N/A'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#27272A] text-xs">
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
                          ? 'bg-[#FFE600] text-[#111216]'
                          : 'bg-[#212329] border border-[#3F3F46] text-[#F4F4F5] hover:bg-[#991B1B]'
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
        <div className="fixed inset-0 z-50 bg-[#090A0C]/85 flex items-center justify-center p-4">
          <div className="comic-panel-accent w-full max-w-2xl rounded-lg bg-[#212329] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-3xl text-[#FFE600]">{statModal.name}</h3>
                <p className="text-xs text-[#A1A1AA]">
                  {statModal.country} · {statModal.primary_role} · Bought for {formatCr(statModal.purchase_price)}
                </p>
              </div>
              <button onClick={() => setStatModal(null)} className="text-[#A1A1AA]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-x-auto rounded-md border-2 border-[#B91C1C]">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#991B1B] text-[#FFE600] uppercase border-b-2 border-[#B91C1C]">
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
                <tbody className="divide-y divide-[#27272A] bg-[#111216]">
                  {(statModal.stats || []).map((s) => (
                    <tr key={s.id}>
                      <td className="px-3 py-2 font-bold text-[#F4F4F5]">{s.format}</td>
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
