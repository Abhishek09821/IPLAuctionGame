import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Trophy, Award, Crown, Shield } from 'lucide-react';
import { apiFetch, formatCr } from '../api';
import { SkeletonBlock } from '../components/Skeleton';
import { getCountryFlag } from '../utils/playerMeta';

const CONFETTI_PIECES = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: `${(i * 5.7) % 96}%`,
  delay: `${(i * 0.23) % 2.4}s`,
  duration: `${2.8 + (i % 4) * 0.65}s`,
  color: i % 3 === 0 ? '#E6BD70' : i % 3 === 1 ? '#B8F36B' : '#4DD6C8',
}));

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

  if (error) return <div className="max-w-6xl mx-auto px-4 py-12 text-red-300 font-semibold text-sm">{error}</div>;
  if (!data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <SkeletonBlock className="h-44 w-full rounded-2xl" />
        <SkeletonBlock className="h-72 w-full rounded-2xl" />
      </div>
    );
  }

  const { room, rankings, highlights } = data;
  if (!rankings || rankings.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center">
        <div className="ms-surface rounded-2xl p-8 space-y-3">
          <Trophy className="w-10 h-10 text-[#E6BD70] mx-auto" />
          <h1 className="font-display font-extrabold text-3xl text-[#F4F7FC]">Championship Results Pending</h1>
          <p className="text-sm text-[#91A0B3]">
            All 8 franchises must submit their Playing XI and the Host must lock submissions to reveal rankings.
          </p>
        </div>
      </div>
    );
  }

  const champs = highlights?.champions || [];
  const isShared = champs.length > 1;
  const inspectedTeam = rankings.find((r) => r.team_id === selectedTeamId) || rankings[0];

  const componentBar = (label, val, weight) => (
    <div className="space-y-1.5">
      <div className="flex justify-between text-xs">
        <span className="text-[#F4F7FC] font-semibold">
          {label} <span className="text-[#91A0B3]">({Math.round(weight * 100)}%)</span>
        </span>
        <span className="font-num font-bold text-[#E6BD70]">{Number(val).toFixed(2)}</span>
      </div>
      <div className="h-2.5 rounded-full bg-[#080F1C] border border-white/10 overflow-hidden">
        <div
          style={{ width: `${Math.min(100, Number(val))}%` }}
          className="h-full bg-gradient-to-r from-[#4DD6C8] to-[#B8F36B] rounded-full transition-all duration-700"
        />
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6 ms-animate-fade-up">
      {/* Winner Presentation Banner with Trophy & Winner-Only Confetti */}
      <section className="relative overflow-hidden ms-card-gold rounded-2xl p-6 sm:p-9 flex flex-wrap items-center justify-between gap-6">
        <img
          src="/assets/stadium-floodlights.webp"
          alt="Stadium Celebration Lights"
          className="absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none"
        />
        {/* Confetti strictly scoped to Winner Presentation */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
          {CONFETTI_PIECES.map((c) => (
            <span
              key={c.id}
              className="ms-confetti-piece absolute top-0 w-2 h-3 rounded-sm opacity-75"
              style={{
                left: c.left,
                animationDelay: c.delay,
                animationDuration: c.duration,
                backgroundColor: c.color,
              }}
            />
          ))}
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-6">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden border border-[#E6BD70]/60 shadow-[0_0_32px_rgba(230,189,112,0.3)] ms-animate-trophy shrink-0">
            <img
              src="/assets/trophy-gold.webp"
              alt="All-Time IPL Auction Championship Trophy"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E6BD70] text-[#080F1C] text-xs font-extrabold uppercase tracking-wider">
              <Trophy className="w-3.5 h-3.5" />
              {isShared ? 'Shared Champions' : 'Championship Winner'}
            </div>
            <h1 className="font-display font-extrabold text-4xl sm:text-5xl text-[#F4F7FC] leading-tight">
              {champs.map((c) => c.team_name).join(' & ')}
            </h1>
            <p className="text-sm text-[#91A0B3]">
              {room.name} · Room <span className="font-num text-[#4DD6C8]">#{room.room_code}</span>
            </p>
          </div>
        </div>

        <div className="relative z-10 text-right">
          <div className="text-xs uppercase tracking-wider text-[#91A0B3] font-semibold">Final Rating Score</div>
          <div className="font-num text-4xl sm:text-5xl font-extrabold text-[#B8F36B]">
            {Number(champs[0]?.final_score || 0).toFixed(2)}
          </div>
          <div className="text-xs text-[#E6BD70]">out of 100.00</div>
        </div>
      </section>

      {/* Departmental Awards */}
      {highlights && (
        <div className="grid md:grid-cols-3 gap-4">
          <div className="ms-surface ms-card-interactive rounded-2xl p-5 space-y-1.5 border-t-2 border-t-[#B8F36B]">
            <div className="text-[11px] uppercase tracking-wider text-[#B8F36B] font-bold flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" /> Best Batting Unit
            </div>
            <div className="font-display font-bold text-xl text-[#F4F7FC]">{highlights.bestBatting.team_name}</div>
            <div className="text-xs font-num text-[#91A0B3]">Score: <strong className="text-[#F4F7FC]">{highlights.bestBatting.score.toFixed(2)}</strong></div>
          </div>
          <div className="ms-surface ms-card-interactive rounded-2xl p-5 space-y-1.5 border-t-2 border-t-[#4DD6C8]">
            <div className="text-[11px] uppercase tracking-wider text-[#4DD6C8] font-bold flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" /> Best Bowling Attack
            </div>
            <div className="font-display font-bold text-xl text-[#F4F7FC]">{highlights.bestBowling.team_name}</div>
            <div className="text-xs font-num text-[#91A0B3]">Score: <strong className="text-[#F4F7FC]">{highlights.bestBowling.score.toFixed(2)}</strong></div>
          </div>
          <div className="ms-surface ms-card-interactive rounded-2xl p-5 space-y-1.5 border-t-2 border-t-[#E6BD70]">
            <div className="text-[11px] uppercase tracking-wider text-[#E6BD70] font-bold flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" /> Best All-Rounder Core
            </div>
            <div className="font-display font-bold text-xl text-[#F4F7FC]">{highlights.bestAllRounder.team_name}</div>
            <div className="text-xs font-num text-[#91A0B3]">Score: <strong className="text-[#F4F7FC]">{highlights.bestAllRounder.score.toFixed(2)}</strong></div>
          </div>
        </div>
      )}

      {/* Ranked Leaderboard Table */}
      <div className="ms-surface rounded-2xl p-5 sm:p-6 space-y-3">
        <h2 className="font-display font-bold text-2xl text-[#F4F7FC]">Final Standings &amp; Rating Breakdown</h2>
        <p className="text-xs text-[#91A0B3]">
          Select any franchise row to audit its 5-pillar score and Playing XI. Tie-breaker: Team Balance first, then shared title.
        </p>
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#080F1C] text-[#E6BD70] uppercase border-b border-white/10">
              <tr>
                <th className="px-3 py-3">Rank</th>
                <th className="px-3 py-3">Franchise</th>
                <th className="px-3 py-3">Batting (30%)</th>
                <th className="px-3 py-3">Bowling (30%)</th>
                <th className="px-3 py-3">All-Round (15%)</th>
                <th className="px-3 py-3">Keeping (10%)</th>
                <th className="px-3 py-3">Balance (15%)</th>
                <th className="px-3 py-3 text-right">Final Rating</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 bg-[#101C2C]/75 text-[#F4F7FC]">
              {rankings.map((r) => (
                <tr
                  key={r.team_id}
                  onClick={() => setSelectedTeamId(r.team_id)}
                  className={`cursor-pointer transition-colors ${
                    inspectedTeam?.team_id === r.team_id ? 'bg-[#B8F36B]/10' : 'hover:bg-[#1B2A3D]/60'
                  }`}
                >
                  <td className="px-3 py-3 font-num text-sm font-extrabold text-[#E6BD70]">#{r.rank}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: r.color }} />
                      <div>
                        <div className="font-bold text-[#F4F7FC]">{r.team_name}</div>
                        <div className="text-[11px] text-[#91A0B3]">{r.owner_display_name}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 font-num">{r.batting_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-num">{r.bowling_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-num">{r.allrounder_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-num">{r.wicketkeeping_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-num">{r.balance_score.toFixed(1)}</td>
                  <td className="px-3 py-3 font-num text-base font-extrabold text-[#B8F36B] text-right">
                    {r.final_score.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Team Score Audit & Highlights */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 ms-surface rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-[#4DD6C8] uppercase font-bold">Team Rating Audit</div>
              <h3 className="font-display font-extrabold text-2xl sm:text-3xl text-[#F4F7FC]">
                #{inspectedTeam.rank} {inspectedTeam.team_name}
              </h3>
            </div>
            <div className="px-3.5 py-1.5 rounded-xl bg-[#080F1C] border border-[#B8F36B]/45 font-num text-2xl font-extrabold text-[#B8F36B]">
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

          <div className="rounded-xl bg-[#080F1C]/80 border border-white/10 p-4 space-y-2 text-xs">
            <div className="font-bold text-[#E6BD70] uppercase tracking-wider">Evaluation Summary</div>
            <ul className="list-disc list-inside text-[#91A0B3] space-y-1">
              {(inspectedTeam.explanation?.balanceNotes || []).map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
            {inspectedTeam.explanation?.topBattingContributors?.length > 0 && (
              <div className="text-[#91A0B3] pt-1">
                Top Batters:{' '}
                <span className="text-[#F4F7FC] font-semibold">
                  {inspectedTeam.explanation.topBattingContributors.map((x) => `${x.name} (${x.score})`).join(', ')}
                </span>
              </div>
            )}
            {inspectedTeam.explanation?.topBowlingContributors?.length > 0 && (
              <div className="text-[#91A0B3]">
                Top Bowlers:{' '}
                <span className="text-[#F4F7FC] font-semibold">
                  {inspectedTeam.explanation.topBowlingContributors.map((x) => `${x.name} (${x.score})`).join(', ')}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold uppercase text-[#91A0B3]">Submitted Playing XI</div>
            <div className="grid sm:grid-cols-2 gap-2">
              {(inspectedTeam.playing_xi || []).map((p) => (
                <div
                  key={p.player_id}
                  className="px-3 py-2.5 rounded-xl bg-[#080F1C]/80 border border-white/10 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-num text-[#E6BD70] font-bold">{p.batting_position}.</span>
                    <span>{getCountryFlag(p.country)}</span>
                    <span className="text-[#F4F7FC] font-semibold truncate">{p.name}</span>
                    {p.is_captain && <Crown className="w-3.5 h-3.5 text-[#E6BD70] shrink-0" />}
                    {p.is_wicketkeeper && <Shield className="w-3.5 h-3.5 text-[#4DD6C8] shrink-0" />}
                  </div>
                  <span className="font-num text-[#4DD6C8] font-bold shrink-0">{p.calculated_rating ?? 'N/A'}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="ms-surface rounded-2xl p-5 space-y-3">
            <h3 className="font-display font-bold text-lg text-[#F4F7FC]">Highest-Rated XI Performers</h3>
            <div className="space-y-2">
              {(highlights?.topRatedPlayers || []).map((p) => (
                <div
                  key={`${p.team_short}-${p.player_id}`}
                  className="px-3.5 py-2.5 rounded-xl bg-[#080F1C]/80 border border-white/10 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-[#F4F7FC]">{p.name}</div>
                    <div className="text-[11px] text-[#91A0B3]">
                      {p.team_name} · {p.primary_role}
                    </div>
                  </div>
                  <div className="px-2.5 py-0.5 rounded-lg bg-[#101C2C] border border-[#4DD6C8]/40 font-num text-sm font-extrabold text-[#4DD6C8]">
                    {p.calculated_rating}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="ms-surface rounded-2xl p-5 space-y-3">
            <h3 className="font-display font-bold text-lg text-[#F4F7FC]">Biggest Auction Buys (In XI)</h3>
            <div className="space-y-2">
              {(highlights?.mostExpensive || []).map((p) => (
                <div
                  key={`exp-${p.team_short}-${p.player_id}`}
                  className="px-3.5 py-2.5 rounded-xl bg-[#080F1C]/80 border border-white/10 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-[#F4F7FC]">{p.name}</div>
                    <div className="text-[11px] text-[#91A0B3]">{p.team_name}</div>
                  </div>
                  <div className="font-num font-extrabold text-[#E6BD70]">{formatCr(p.purchase_price)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
