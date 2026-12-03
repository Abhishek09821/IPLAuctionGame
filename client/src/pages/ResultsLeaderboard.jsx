import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Trophy, Award, Crown, Shield } from 'lucide-react';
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

  if (error) return <div className="max-w-6xl mx-auto px-4 py-12 text-[#EF4444] text-sm">{error}</div>;
  if (!data) return <div className="max-w-6xl mx-auto px-4 py-12 text-[#94A3B8] text-sm">Loading championship results...</div>;

  const { room, rankings, highlights } = data;
  if (!rankings || rankings.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-3">
        <Trophy className="w-8 h-8 text-[#A3E635] mx-auto" />
        <h1 className="font-display text-3xl font-bold text-[#F1F5F9]">Results Pending</h1>
        <p className="text-sm text-[#94A3B8]">
          All 8 teams must submit their Playing XI and the Host must lock submissions to calculate ratings.
        </p>
      </div>
    );
  }

  const champs = highlights?.champions || [];
  const isShared = champs.length > 1;
  const inspectedTeam = rankings.find((r) => r.team_id === selectedTeamId) || rankings[0];

  const componentBar = (label, val, weight) => (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-[#94A3B8]">
          {label} <span className="text-[#64748B]">({Math.round(weight * 100)}%)</span>
        </span>
        <span className="font-mono font-semibold text-[#F1F5F9]">{Number(val).toFixed(2)}</span>
      </div>
      <div className="h-2 rounded-full bg-[#0B0E11] overflow-hidden">
        <div style={{ width: `${Math.min(100, Number(val))}%` }} className="h-full bg-[#A3E635]" />
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <section className="rounded-lg border border-[#243044] bg-[#141B26] p-6 md:p-8 flex flex-wrap items-center justify-between gap-6 border-l-4 border-l-[#A3E635]">
        <div className="space-y-1.5">
          <div className="text-xs font-mono uppercase tracking-wider text-[#A3E635] font-semibold flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5" />
            {isShared ? 'Shared Auction Champions' : 'All-Time IPL Auction Champion'}
          </div>
          <h1 className="font-display text-4xl md:text-5xl font-bold text-[#F1F5F9]">
            {champs.map((c) => c.team_name).join(' & ')}
          </h1>
          <p className="text-sm text-[#94A3B8]">
            {room.name} · Room {room.room_code}
          </p>
        </div>
        <div className="text-right">
          <div className="text-xs uppercase tracking-wider text-[#94A3B8]">Championship Score</div>
          <div className="font-mono text-4xl md:text-5xl font-bold text-[#A3E635] tabular-nums">
            {Number(champs[0]?.final_score || 0).toFixed(2)}
          </div>
          <div className="text-xs text-[#64748B]">out of 100.00</div>
        </div>
      </section>

      {highlights && (
        <div className="grid md:grid-cols-3 gap-4">
          <div className="rounded-lg border border-[#243044] bg-[#141B26] p-4 space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-[#A3E635] font-semibold flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" /> Best Batting Lineup
            </div>
            <div className="font-display text-2xl font-bold text-[#F1F5F9]">{highlights.bestBatting.team_name}</div>
            <div className="text-xs font-mono text-[#94A3B8]">Batting Score: {highlights.bestBatting.score.toFixed(2)}</div>
          </div>
          <div className="rounded-lg border border-[#243044] bg-[#141B26] p-4 space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-[#A3E635] font-semibold flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" /> Best Bowling Attack
            </div>
            <div className="font-display text-2xl font-bold text-[#F1F5F9]">{highlights.bestBowling.team_name}</div>
            <div className="text-xs font-mono text-[#94A3B8]">Bowling Score: {highlights.bestBowling.score.toFixed(2)}</div>
          </div>
          <div className="rounded-lg border border-[#243044] bg-[#141B26] p-4 space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-[#A3E635] font-semibold flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" /> Best All-Rounder Core
            </div>
            <div className="font-display text-2xl font-bold text-[#F1F5F9]">{highlights.bestAllRounder.team_name}</div>
            <div className="text-xs font-mono text-[#94A3B8]">
              All-Rounder Depth: {highlights.bestAllRounder.score.toFixed(2)}
            </div>
          </div>
        </div>
      )}

      <div className="rounded-lg border border-[#243044] bg-[#141B26] p-5 space-y-3">
        <h2 className="font-display text-2xl font-bold text-[#F1F5F9]">Final Standings & Rating Ledger</h2>
        <p className="text-xs text-[#94A3B8]">
          Select any franchise row to inspect its explainable score audit and Playing XI. Tie-breaker: Team Balance score first, then shared champion.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#1B2433] text-[#94A3B8] uppercase border-b border-[#243044]">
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
            <tbody className="divide-y divide-[#243044] bg-[#0B0E11]">
              {rankings.map((r) => (
                <tr
                  key={r.team_id}
                  onClick={() => setSelectedTeamId(r.team_id)}
                  className={`cursor-pointer transition-colors ${
                    inspectedTeam?.team_id === r.team_id ? 'bg-[#A3E635]/10' : 'hover:bg-[#141B26]'
                  }`}
                >
                  <td className="px-3 py-3 font-mono text-sm font-bold text-[#A3E635]">#{r.rank}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: r.color }} />
                      <div>
                        <div className="font-semibold text-[#F1F5F9]">{r.team_name}</div>
                        <div className="text-[11px] text-[#94A3B8]">{r.owner_display_name}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 font-mono text-[#F1F5F9]">{r.batting_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-mono text-[#F1F5F9]">{r.bowling_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-mono text-[#F1F5F9]">{r.allrounder_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-mono text-[#F1F5F9]">{r.wicketkeeping_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-mono text-[#F1F5F9]">{r.balance_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-mono text-base font-bold text-[#A3E635] text-right">
                    {r.final_score.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-lg border border-[#243044] bg-[#141B26] p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-mono text-[#A3E635] uppercase font-semibold">Explainable Rating Audit</div>
              <h3 className="font-display text-2xl font-bold text-[#F1F5F9]">
                #{inspectedTeam.rank} {inspectedTeam.team_name}
              </h3>
            </div>
            <div className="font-mono text-3xl font-bold text-[#A3E635]">
              {inspectedTeam.final_score.toFixed(2)}
            </div>
          </div>

          <div className="space-y-3">
            {componentBar('Batting Strength', inspectedTeam.batting_score, inspectedTeam.explanation?.weights?.batting ?? 0.3)}
            {componentBar('Bowling Strength', inspectedTeam.bowling_score, inspectedTeam.explanation?.weights?.bowling ?? 0.3)}
            {componentBar('All-Rounder Depth', inspectedTeam.allrounder_score, inspectedTeam.explanation?.weights?.allrounder ?? 0.15)}
            {componentBar('Wicketkeeping', inspectedTeam.wicketkeeping_score, inspectedTeam.explanation?.weights?.wicketkeeping ?? 0.1)}
            {componentBar('Team Balance', inspectedTeam.balance_score, inspectedTeam.explanation?.weights?.balance ?? 0.15)}
          </div>

          <div className="rounded-md bg-[#0B0E11] border border-[#243044] p-4 space-y-2 text-xs">
            <div className="font-semibold text-[#F1F5F9] uppercase tracking-wider">Evaluation Notes</div>
            <ul className="list-disc list-inside text-[#94A3B8] space-y-1">
              {(inspectedTeam.explanation?.balanceNotes || []).map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
            {inspectedTeam.explanation?.topBattingContributors?.length > 0 && (
              <div className="text-[#94A3B8] pt-1">
                Top Batters:{' '}
                <span className="text-[#F1F5F9] font-medium">
                  {inspectedTeam.explanation.topBattingContributors.map((x) => `${x.name} (${x.score})`).join(', ')}
                </span>
              </div>
            )}
            {inspectedTeam.explanation?.topBowlingContributors?.length > 0 && (
              <div className="text-[#94A3B8]">
                Top Bowlers:{' '}
                <span className="text-[#F1F5F9] font-medium">
                  {inspectedTeam.explanation.topBowlingContributors.map((x) => `${x.name} (${x.score})`).join(', ')}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase text-[#94A3B8]">Submitted Playing XI</div>
            <div className="grid sm:grid-cols-2 gap-2">
              {(inspectedTeam.playing_xi || []).map((p) => (
                <div
                  key={p.player_id}
                  className="px-3 py-2 rounded-md bg-[#0B0E11] border border-[#243044] flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[#A3E635] font-bold">{p.batting_position}.</span>
                    <span className="text-[#F1F5F9] font-medium truncate">{p.name}</span>
                    {p.is_captain && <Crown className="w-3.5 h-3.5 text-[#A3E635] shrink-0" />}
                    {p.is_wicketkeeper && <Shield className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />}
                  </div>
                  <span className="font-mono text-[#94A3B8] shrink-0">{p.calculated_rating ?? 'N/A'}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-lg border border-[#243044] bg-[#141B26] p-5 space-y-3">
            <h3 className="font-display text-xl font-bold text-[#F1F5F9]">Highest-Rated XI Performers</h3>
            <div className="space-y-2">
              {(highlights?.topRatedPlayers || []).map((p) => (
                <div
                  key={`${p.team_short}-${p.player_id}`}
                  className="px-3 py-2 rounded-md bg-[#0B0E11] border border-[#243044] flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#F1F5F9]">{p.name}</div>
                    <div className="text-[11px] text-[#94A3B8]">
                      {p.team_name} · {p.primary_role}
                    </div>
                  </div>
                  <div className="font-mono text-base font-bold text-[#A3E635]">{p.calculated_rating}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-[#243044] bg-[#141B26] p-5 space-y-3">
            <h3 className="font-display text-xl font-bold text-[#F1F5F9]">Biggest Auction Buys (In XI)</h3>
            <div className="space-y-2">
              {(highlights?.mostExpensive || []).map((p) => (
                <div
                  key={`exp-${p.team_short}-${p.player_id}`}
                  className="px-3 py-2 rounded-md bg-[#0B0E11] border border-[#243044] flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#F1F5F9]">{p.name}</div>
                    <div className="text-[11px] text-[#94A3B8]">{p.team_name}</div>
                  </div>
                  <div className="font-mono font-semibold text-[#A3E635]">{formatCr(p.purchase_price)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
