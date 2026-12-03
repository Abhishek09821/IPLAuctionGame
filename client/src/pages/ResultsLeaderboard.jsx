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

  if (error) return <div className="max-w-6xl mx-auto px-4 py-12 text-[#991B1B] text-sm">{error}</div>;
  if (!data) return <div className="max-w-6xl mx-auto px-4 py-12 text-[#526071] text-sm">Loading championship results...</div>;

  const { room, rankings, highlights } = data;
  if (!rankings || rankings.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-3">
        <Trophy className="w-8 h-8 text-[#166534] mx-auto" />
        <h1 className="font-display text-3xl font-bold text-[#14213D]">Results Pending</h1>
        <p className="text-sm text-[#526071]">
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
        <span className="text-[#526071]">
          {label} <span className="text-[#8B95A1]">({Math.round(weight * 100)}%)</span>
        </span>
        <span className="font-mono font-semibold text-[#14213D]">{Number(val).toFixed(2)}</span>
      </div>
      <div className="h-2 rounded-full bg-[#EFEFE9] overflow-hidden">
        <div style={{ width: `${Math.min(100, Number(val))}%` }} className="h-full bg-[#166534]" />
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Champion Header */}
      <section className="rounded-lg border border-[#DCDFD8] bg-white p-6 md:p-8 flex flex-wrap items-center justify-between gap-6 border-l-4 border-l-[#166534]">
        <div className="space-y-1.5">
          <div className="text-xs font-mono uppercase tracking-wider text-[#166534] font-semibold flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5" />
            {isShared ? 'Shared Auction Champions' : 'All-Time IPL Auction Champion'}
          </div>
          <h1 className="font-display text-4xl md:text-5xl font-bold text-[#14213D]">
            {champs.map((c) => c.team_name).join(' & ')}
          </h1>
          <p className="text-sm text-[#526071]">
            {room.name} · Room {room.room_code}
          </p>
        </div>
        <div className="text-right">
          <div className="text-xs uppercase tracking-wider text-[#64707D]">Championship Score</div>
          <div className="font-mono text-4xl md:text-5xl font-bold text-[#166534] tabular-nums">
            {Number(champs[0]?.final_score || 0).toFixed(2)}
          </div>
          <div className="text-xs text-[#64707D]">out of 100.00</div>
        </div>
      </section>

      {/* Unit Awards */}
      {highlights && (
        <div className="grid md:grid-cols-3 gap-4">
          <div className="rounded-lg border border-[#DCDFD8] bg-white p-4 space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-[#166534] font-semibold flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" /> Best Batting Lineup
            </div>
            <div className="font-display text-2xl font-bold text-[#14213D]">{highlights.bestBatting.team_name}</div>
            <div className="text-xs font-mono text-[#526071]">Batting Score: {highlights.bestBatting.score.toFixed(2)}</div>
          </div>
          <div className="rounded-lg border border-[#DCDFD8] bg-white p-4 space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-[#166534] font-semibold flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" /> Best Bowling Attack
            </div>
            <div className="font-display text-2xl font-bold text-[#14213D]">{highlights.bestBowling.team_name}</div>
            <div className="text-xs font-mono text-[#526071]">Bowling Score: {highlights.bestBowling.score.toFixed(2)}</div>
          </div>
          <div className="rounded-lg border border-[#DCDFD8] bg-white p-4 space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-[#166534] font-semibold flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" /> Best All-Rounder Core
            </div>
            <div className="font-display text-2xl font-bold text-[#14213D]">{highlights.bestAllRounder.team_name}</div>
            <div className="text-xs font-mono text-[#526071]">
              All-Rounder Depth: {highlights.bestAllRounder.score.toFixed(2)}
            </div>
          </div>
        </div>
      )}

      {/* Standings Table */}
      <div className="rounded-lg border border-[#DCDFD8] bg-white p-5 space-y-3">
        <h2 className="font-display text-2xl font-bold text-[#14213D]">Final Standings & Rating Ledger</h2>
        <p className="text-xs text-[#526071]">
          Select any franchise row to inspect its explainable score audit and Playing XI. Tie-breaker: Team Balance score first, then shared champion.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#EFEFE9] text-[#526071] uppercase border-b border-[#DCDFD8]">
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
            <tbody className="divide-y divide-[#ECEEE8]">
              {rankings.map((r) => (
                <tr
                  key={r.team_id}
                  onClick={() => setSelectedTeamId(r.team_id)}
                  className={`cursor-pointer transition-colors ${
                    inspectedTeam?.team_id === r.team_id ? 'bg-[#166534]/5' : 'hover:bg-[#FAFBF9]'
                  }`}
                >
                  <td className="px-3 py-3 font-mono text-sm font-bold text-[#14213D]">#{r.rank}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: r.color }} />
                      <div>
                        <div className="font-semibold text-[#14213D]">{r.team_name}</div>
                        <div className="text-[11px] text-[#64707D]">{r.owner_display_name}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 font-mono text-[#14213D]">{r.batting_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-mono text-[#14213D]">{r.bowling_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-mono text-[#14213D]">{r.allrounder_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-mono text-[#14213D]">{r.wicketkeeping_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-mono text-[#14213D]">{r.balance_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-mono text-base font-bold text-[#166534] text-right">
                    {r.final_score.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit & Highlights */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-lg border border-[#DCDFD8] bg-white p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-mono text-[#166534] uppercase font-semibold">Explainable Rating Audit</div>
              <h3 className="font-display text-2xl font-bold text-[#14213D]">
                #{inspectedTeam.rank} {inspectedTeam.team_name}
              </h3>
            </div>
            <div className="font-mono text-3xl font-bold text-[#166534]">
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

          <div className="rounded-md bg-[#FAFBF9] border border-[#DCDFD8] p-4 space-y-2 text-xs">
            <div className="font-semibold text-[#14213D] uppercase tracking-wider">Evaluation Notes</div>
            <ul className="list-disc list-inside text-[#526071] space-y-1">
              {(inspectedTeam.explanation?.balanceNotes || []).map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
            {inspectedTeam.explanation?.topBattingContributors?.length > 0 && (
              <div className="text-[#526071] pt-1">
                Top Batters:{' '}
                <span className="text-[#14213D] font-medium">
                  {inspectedTeam.explanation.topBattingContributors.map((x) => `${x.name} (${x.score})`).join(', ')}
                </span>
              </div>
            )}
            {inspectedTeam.explanation?.topBowlingContributors?.length > 0 && (
              <div className="text-[#526071]">
                Top Bowlers:{' '}
                <span className="text-[#14213D] font-medium">
                  {inspectedTeam.explanation.topBowlingContributors.map((x) => `${x.name} (${x.score})`).join(', ')}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase text-[#526071]">Submitted Playing XI</div>
            <div className="grid sm:grid-cols-2 gap-2">
              {(inspectedTeam.playing_xi || []).map((p) => (
                <div
                  key={p.player_id}
                  className="px-3 py-2 rounded-md bg-[#FAFBF9] border border-[#ECEEE8] flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[#166534] font-bold">{p.batting_position}.</span>
                    <span className="text-[#14213D] font-medium truncate">{p.name}</span>
                    {p.is_captain && <Crown className="w-3.5 h-3.5 text-[#14213D] shrink-0" />}
                    {p.is_wicketkeeper && <Shield className="w-3.5 h-3.5 text-[#166534] shrink-0" />}
                  </div>
                  <span className="font-mono text-[#526071] shrink-0">{p.calculated_rating ?? 'N/A'}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-lg border border-[#DCDFD8] bg-white p-5 space-y-3">
            <h3 className="font-display text-xl font-bold text-[#14213D]">Highest-Rated XI Performers</h3>
            <div className="space-y-2">
              {(highlights?.topRatedPlayers || []).map((p) => (
                <div
                  key={`${p.team_short}-${p.player_id}`}
                  className="px-3 py-2 rounded-md bg-[#FAFBF9] border border-[#ECEEE8] flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#14213D]">{p.name}</div>
                    <div className="text-[11px] text-[#64707D]">
                      {p.team_name} · {p.primary_role}
                    </div>
                  </div>
                  <div className="font-mono text-base font-bold text-[#14213D]">{p.calculated_rating}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-[#DCDFD8] bg-white p-5 space-y-3">
            <h3 className="font-display text-xl font-bold text-[#14213D]">Biggest Auction Buys (In XI)</h3>
            <div className="space-y-2">
              {(highlights?.mostExpensive || []).map((p) => (
                <div
                  key={`exp-${p.team_short}-${p.player_id}`}
                  className="px-3 py-2 rounded-md bg-[#FAFBF9] border border-[#ECEEE8] flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#14213D]">{p.name}</div>
                    <div className="text-[11px] text-[#64707D]">{p.team_name}</div>
                  </div>
                  <div className="font-mono font-semibold text-[#166534]">{formatCr(p.purchase_price)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
