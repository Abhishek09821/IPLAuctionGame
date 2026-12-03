import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Trophy, Award, BarChart3, Crown, Shield } from 'lucide-react';
import { apiFetch, formatCr } from '../api';

export default function ResultsLeaderboard() {
  const { roomId } = useParams();
  const [data, setData] = useState(null);
  const [selectedTeamId, setSelectedTeamId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch(`/api/rooms/${roomId}/results`)
      .then((res) => {
        setData(res);
        if (res.rankings?.[0]) setSelectedTeamId(res.rankings[0].team_id);
      })
      .catch((e) => setError(e.message));
  }, [roomId]);

  if (error) return <div className="max-w-6xl mx-auto px-4 py-12 text-rose-400 text-sm">{error}</div>;
  if (!data) return <div className="max-w-6xl mx-auto px-4 py-12 text-slate-400 text-sm">Loading championship results...</div>;

  const { room, rankings, highlights } = data;
  if (!rankings || rankings.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-3">
        <Trophy className="w-10 h-10 text-amber-400 mx-auto" />
        <h1 className="font-display text-3xl font-bold uppercase text-white">Results Pending</h1>
        <p className="text-sm text-slate-400">
          All 8 teams must submit their Playing XI and the Host must lock submissions to calculate ratings.
        </p>
      </div>
    );
  }

  const champs = highlights?.champions || [];
  const isShared = champs.length > 1;
  const inspectedTeam = rankings.find((r) => r.team_id === selectedTeamId) || rankings[0];

  const componentBar = (label, val, weight, colorClass) => (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-slate-300">
          {label} <span className="text-slate-500">({Math.round(weight * 100)}%)</span>
        </span>
        <span className="font-mono font-bold text-white">{Number(val).toFixed(2)}</span>
      </div>
      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
        <div style={{ width: `${Math.min(100, Number(val))}%` }} className={`h-full ${colorClass}`} />
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      {/* Champion Banner */}
      <section className="rounded-2xl border border-amber-500/40 bg-[#0d1422] p-6 md:p-8 flex flex-wrap items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 text-xs font-bold uppercase tracking-wider">
            <Trophy className="w-4 h-4" />
            {isShared ? 'Shared Auction Champions' : 'All-Time IPL Auction Champion'}
          </div>
          <h1 className="font-display text-4xl md:text-5xl font-extrabold uppercase text-white">
            {champs.map((c) => c.team_name).join(' & ')}
          </h1>
          <p className="text-sm text-slate-400">
            {room.name} · Code {room.room_code}
          </p>
        </div>
        <div className="text-right">
          <div className="text-xs uppercase text-slate-400">Championship Rating</div>
          <div className="font-display text-5xl font-extrabold text-amber-400 tabular-nums">
            {Number(champs[0]?.final_score || 0).toFixed(2)}
          </div>
          <div className="text-xs text-slate-500">out of 100.00</div>
        </div>
      </section>

      {/* Unit Awards */}
      {highlights && (
        <div className="grid md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-800 bg-[#0d1422] p-4 space-y-1">
            <div className="text-xs uppercase text-sky-400 font-semibold flex items-center gap-1.5">
              <Award className="w-4 h-4" /> Best Batting Lineup
            </div>
            <div className="font-display text-2xl font-bold text-white">{highlights.bestBatting.team_name}</div>
            <div className="text-xs font-mono text-slate-400">Batting Score: {highlights.bestBatting.score.toFixed(2)}</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0d1422] p-4 space-y-1">
            <div className="text-xs uppercase text-emerald-400 font-semibold flex items-center gap-1.5">
              <Award className="w-4 h-4" /> Best Bowling Attack
            </div>
            <div className="font-display text-2xl font-bold text-white">{highlights.bestBowling.team_name}</div>
            <div className="text-xs font-mono text-slate-400">Bowling Score: {highlights.bestBowling.score.toFixed(2)}</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0d1422] p-4 space-y-1">
            <div className="text-xs uppercase text-purple-400 font-semibold flex items-center gap-1.5">
              <Award className="w-4 h-4" /> Best All-Rounder Core
            </div>
            <div className="font-display text-2xl font-bold text-white">{highlights.bestAllRounder.team_name}</div>
            <div className="text-xs font-mono text-slate-400">
              All-Rounder Depth: {highlights.bestAllRounder.score.toFixed(2)}
            </div>
          </div>
        </div>
      )}

      {/* Full 8-Team Leaderboard Table */}
      <div className="rounded-2xl border border-slate-800 bg-[#0d1422] p-5 space-y-3">
        <h2 className="font-display text-2xl font-bold uppercase text-white flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-amber-400" /> Final Standings & Component Breakdown
        </h2>
        <p className="text-xs text-slate-400">
          Click any franchise row to inspect its explainable score breakdown and Playing XI. Tie-breaker: Team Balance score first, then shared champion.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#080c14] text-slate-400 uppercase border-b border-slate-800">
              <tr>
                <th className="px-3 py-2.5">Rank</th>
                <th className="px-3 py-2.5">Franchise</th>
                <th className="px-3 py-2.5">Batting (30%)</th>
                <th className="px-3 py-2.5">Bowling (30%)</th>
                <th className="px-3 py-2.5">All-Round (15%)</th>
                <th className="px-3 py-2.5">Keeping (10%)</th>
                <th className="px-3 py-2.5">Balance (15%)</th>
                <th className="px-3 py-2.5 text-right">Final Rating</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {rankings.map((r) => (
                <tr
                  key={r.team_id}
                  onClick={() => setSelectedTeamId(r.team_id)}
                  className={`cursor-pointer transition-colors ${
                    inspectedTeam?.team_id === r.team_id ? 'bg-amber-500/10' : 'hover:bg-slate-800/40'
                  }`}
                >
                  <td className="px-3 py-3 font-display text-lg font-bold text-amber-400">#{r.rank}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: r.color }} />
                      <div>
                        <div className="font-semibold text-white">{r.team_name}</div>
                        <div className="text-[11px] text-slate-400">{r.owner_display_name}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 font-mono text-sky-300">{r.batting_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-mono text-emerald-300">{r.bowling_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-mono text-purple-300">{r.allrounder_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-mono text-cyan-300">{r.wicketkeeping_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-mono text-amber-300">{r.balance_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-display text-xl font-extrabold text-white text-right">
                    {r.final_score.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Explainable Team Inspection + Individual Highlights */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#0d1422] p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-amber-400 uppercase font-semibold">Explainable Rating Audit</div>
              <h3 className="font-display text-2xl font-bold uppercase text-white">
                #{inspectedTeam.rank} {inspectedTeam.team_name}
              </h3>
            </div>
            <div className="font-display text-3xl font-extrabold text-amber-400">
              {inspectedTeam.final_score.toFixed(2)}
            </div>
          </div>

          <div className="space-y-3">
            {componentBar('Batting Strength', inspectedTeam.batting_score, inspectedTeam.explanation?.weights?.batting ?? 0.3, 'bg-sky-500')}
            {componentBar('Bowling Strength', inspectedTeam.bowling_score, inspectedTeam.explanation?.weights?.bowling ?? 0.3, 'bg-emerald-500')}
            {componentBar('All-Rounder Depth', inspectedTeam.allrounder_score, inspectedTeam.explanation?.weights?.allrounder ?? 0.15, 'bg-purple-500')}
            {componentBar('Wicketkeeping', inspectedTeam.wicketkeeping_score, inspectedTeam.explanation?.weights?.wicketkeeping ?? 0.1, 'bg-cyan-500')}
            {componentBar('Team Balance', inspectedTeam.balance_score, inspectedTeam.explanation?.weights?.balance ?? 0.15, 'bg-amber-500')}
          </div>

          {/* Transparent Reasoning */}
          <div className="rounded-xl bg-[#080c14] border border-slate-800 p-4 space-y-2 text-xs">
            <div className="font-semibold text-white uppercase tracking-wider">Why This Team Received Its Score</div>
            <ul className="list-disc list-inside text-slate-300 space-y-1">
              {(inspectedTeam.explanation?.balanceNotes || []).map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
            {inspectedTeam.explanation?.topBattingContributors?.length > 0 && (
              <div className="text-slate-400 pt-1">
                Top Batters:{' '}
                <span className="text-slate-200">
                  {inspectedTeam.explanation.topBattingContributors.map((x) => `${x.name} (${x.score})`).join(', ')}
                </span>
              </div>
            )}
            {inspectedTeam.explanation?.topBowlingContributors?.length > 0 && (
              <div className="text-slate-400">
                Top Bowlers:{' '}
                <span className="text-slate-200">
                  {inspectedTeam.explanation.topBowlingContributors.map((x) => `${x.name} (${x.score})`).join(', ')}
                </span>
              </div>
            )}
          </div>

          {/* Playing XI */}
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase text-slate-400">Submitted Playing XI</div>
            <div className="grid sm:grid-cols-2 gap-2">
              {(inspectedTeam.playing_xi || []).map((p) => (
                <div
                  key={p.player_id}
                  className="px-3 py-2 rounded-lg bg-[#080c14] border border-slate-800 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-amber-400 font-bold">{p.batting_position}.</span>
                    <span className="text-white font-medium truncate">{p.name}</span>
                    {p.is_captain && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                    {p.is_wicketkeeper && <Shield className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                  </div>
                  <span className="font-mono text-slate-400 shrink-0">{p.calculated_rating ?? 'N/A'}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Individual Player Highlights */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-[#0d1422] p-5 space-y-3">
            <h3 className="font-display text-xl font-bold uppercase text-white">
              Highest-Rated XI Performers
            </h3>
            <div className="space-y-2">
              {(highlights?.topRatedPlayers || []).map((p) => (
                <div key={`${p.team_short}-${p.player_id}`} className="px-3 py-2 rounded-lg bg-[#080c14] flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-white">{p.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {p.team_name} · {p.primary_role}
                    </div>
                  </div>
                  <div className="font-display text-lg font-bold text-amber-400">{p.calculated_rating}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0d1422] p-5 space-y-3">
            <h3 className="font-display text-xl font-bold uppercase text-white">
              Biggest Auction Buys (In XI)
            </h3>
            <div className="space-y-2">
              {(highlights?.mostExpensive || []).map((p) => (
                <div key={`exp-${p.team_short}-${p.player_id}`} className="px-3 py-2 rounded-lg bg-[#080c14] flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-white">{p.name}</div>
                    <div className="text-[11px] text-slate-400">{p.team_name}</div>
                  </div>
                  <div className="font-mono font-bold text-emerald-400">{formatCr(p.purchase_price)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

