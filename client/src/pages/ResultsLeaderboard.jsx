import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Trophy, Award, Crown, Shield } from 'lucide-react';
import { apiFetch, formatCr } from '@/services/api';
import { PageWicketSkeleton } from '@/components/common/Skeleton';
import { getCountryFlag, isLegendPlayer } from '@/utils/playerMeta';

const CONFETTI_PIECES = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: `${(i * 5.7) % 96}%`,
  delay: `${(i * 0.22) % 2.2}s`,
  duration: `${2.7 + (i % 4) * 0.6}s`,
  color: i % 3 === 0 ? '#FACC15' : i % 3 === 1 ? '#B91C1C' : '#22C55E',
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

  if (error) return <div className="max-w-6xl mx-auto px-4 py-12 text-[#B91C1C] font-bold text-sm">{error}</div>;
  if (!data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <PageWicketSkeleton label="Tallying championship trophy standings..." cards={3} />
      </div>
    );
  }

  const { room, rankings, highlights } = data;
  if (!rankings || rankings.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center">
        <div className="comic-card p-8 space-y-3">
          <Trophy className="w-10 h-10 text-[#B91C1C] mx-auto" />
          <h1 className="font-comic text-4xl text-[#111827]">RESULTS PENDING</h1>
          <p className="text-sm text-[#4B5563]">
            All 8 teams must submit Playing XIs and the Host must lock submissions to calculate final ratings.
          </p>
        </div>
      </div>
    );
  }

  const champs = highlights?.champions || [];
  const isShared = champs.length > 1;
  const inspectedTeam = rankings.find((r) => r.team_id === selectedTeamId) || rankings[0];

  const componentBar = (label, val, weight) => (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="font-bold text-[#111827]">
          {label} <span className="text-[#4B5563]">({Math.round(weight * 100)}%)</span>
        </span>
        <span className="font-mono font-bold text-[#166534]">{Number(val).toFixed(2)}</span>
      </div>
      <div className="h-2.5 rounded-full bg-[#ECFDF5] border-2 border-[#111827] overflow-hidden">
        <div style={{ width: `${Math.min(100, Number(val))}%` }} className="h-full bg-[#166534]" />
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-6 comic-animate-in">
      {/* Winner Banner featuring Comic Golden Trophy + Confetti */}
      <section className="relative overflow-hidden comic-card-green p-6 md:p-8 flex flex-wrap items-center justify-between gap-6">
        <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
          {CONFETTI_PIECES.map((c) => (
            <span
              key={c.id}
              className="comic-confetti-piece absolute top-0 w-2.5 h-3.5 rounded-sm border border-[#111827]/40"
              style={{
                left: c.left,
                animationDelay: c.delay,
                animationDuration: c.duration,
                backgroundColor: c.color,
              }}
            />
          ))}
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-5">
          <img
            src="/assets/trophy-comic.webp"
            alt="Golden Cricket Trophy comic illustration"
            className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border-2 border-[#111827] shadow-[4px_4px_0_#111827] object-cover shrink-0"
          />
          <div className="space-y-1.5">
            <span className="comic-burst bg-[#FACC15] text-[#111827] text-xs">
              <Trophy className="w-3.5 h-3.5" />
              {isShared ? 'SHARED CHAMPIONS!' : 'IPL AUCTION CHAMPION!'}
            </span>
            <h1 className="font-comic text-5xl sm:text-6xl text-[#FACC15] leading-none" style={{ textShadow: '3px 3px 0 #111827' }}>
              {champs.map((c) => c.team_name).join(' & ')}
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100 font-semibold">
              {room.name} · #{room.room_code}
            </p>
          </div>
        </div>

        <div className="relative z-10 text-right bg-white text-[#111827] px-5 py-3 rounded-2xl border-2 border-[#111827] shadow-[4px_4px_0_#111827]">
          <div className="text-[11px] uppercase font-bold text-[#4B5563]">Grand Final Combined</div>
          <div className="font-mono text-4xl font-extrabold text-[#B91C1C]">
            {Number(champs[0]?.combined_score || champs[0]?.final_score || 0).toFixed(2)}
          </div>
          <div className="text-[11px] font-bold text-[#166534]">
            {champs[0]?.vote_count || 0} Votes ({Number(champs[0]?.vote_score || 0).toFixed(0)} pts) + {Number(champs[0]?.rating_avg || 0).toFixed(1)} XI Avg
          </div>
        </div>
      </section>

      {/* 3-Stage Tournament Playoff Bracket */}
      <section className="grid md:grid-cols-3 gap-4">
        <div className="comic-card p-4 space-y-2 border-t-4 border-t-[#166534]">
          <div className="text-[11px] uppercase font-bold text-[#166534]">Stage 1 · Top 4 by Votes</div>
          <div className="text-xs text-[#4B5563]">Highest peer-voted squads advance from Group of 8:</div>
          <div className="space-y-1.5 pt-1">
            {rankings
              .filter((r) => ['champion', 'runner_up', 'semi_finalist'].includes(r.qualification_stage))
              .sort((a, b) => (b.vote_count || 0) - (a.vote_count || 0))
              .map((r) => (
                <div key={`s1-${r.team_id}`} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#DCFCE7] border border-[#111827]/30 text-xs">
                  <span className="font-bold text-[#111827] truncate">{r.team_name}</span>
                  <span className="font-mono font-bold text-[#166534] shrink-0">{r.vote_count} votes</span>
                </div>
              ))}
          </div>
        </div>

        <div className="comic-card p-4 space-y-2 border-t-4 border-t-[#B91C1C]">
          <div className="text-[11px] uppercase font-bold text-[#B91C1C]">Stage 2 · Top 2 by XI Rating</div>
          <div className="text-xs text-[#4B5563]">From the Top 4, highest XI Avg Rating reach the Final:</div>
          <div className="space-y-1.5 pt-1">
            {rankings
              .filter((r) => ['champion', 'runner_up'].includes(r.qualification_stage))
              .sort((a, b) => (b.rating_avg || 0) - (a.rating_avg || 0))
              .map((r) => (
                <div key={`s2-${r.team_id}`} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#FEE2E2] border border-[#111827]/30 text-xs">
                  <span className="font-bold text-[#111827] truncate">{r.team_name}</span>
                  <span className="font-mono font-bold text-[#B91C1C] shrink-0">Avg {Number(r.rating_avg || 0).toFixed(2)}</span>
                </div>
              ))}
          </div>
        </div>

        <div className="comic-card-gold p-4 space-y-2">
          <div className="text-[11px] uppercase font-bold text-[#111827]">Stage 3 · Final Verdict</div>
          <div className="text-xs text-[#374151]">Grand Final combines Vote Score (votes × 3) + XI Avg Rating:</div>
          <div className="space-y-1.5 pt-1">
            {rankings
              .filter((r) => ['champion', 'runner_up'].includes(r.qualification_stage))
              .map((r) => (
                <div
                  key={`s3-${r.team_id}`}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-[#111827] text-xs ${
                    r.rank === 1 ? 'bg-[#B91C1C] text-[#FACC15]' : 'bg-white text-[#111827]'
                  }`}
                >
                  <span className="font-bold truncate">
                    {r.rank === 1 ? '🏆 ' : '🥈 '}{r.team_name}
                  </span>
                  <span className="font-mono font-extrabold shrink-0">{Number(r.combined_score || r.final_score).toFixed(2)}</span>
                </div>
              ))}
          </div>
        </div>
      </section>

      {highlights && (
        <div className="grid md:grid-cols-3 gap-4">
          <div className="comic-card p-4 space-y-1 border-t-4 border-t-[#166534]">
            <div className="text-[11px] uppercase text-[#166534] font-bold flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" /> Best Batting
            </div>
            <div className="font-comic text-2xl text-[#111827]">{highlights.bestBatting.team_name}</div>
            <div className="text-xs font-mono font-bold text-[#4B5563]">Score: {highlights.bestBatting.score.toFixed(2)}</div>
          </div>
          <div className="comic-card p-4 space-y-1 border-t-4 border-t-[#B91C1C]">
            <div className="text-[11px] uppercase text-[#B91C1C] font-bold flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" /> Best Bowling
            </div>
            <div className="font-comic text-2xl text-[#111827]">{highlights.bestBowling.team_name}</div>
            <div className="text-xs font-mono font-bold text-[#4B5563]">Score: {highlights.bestBowling.score.toFixed(2)}</div>
          </div>
          <div className="comic-card-gold p-4 space-y-1">
            <div className="text-[11px] uppercase text-[#111827] font-bold flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-[#B91C1C]" /> Best All-Rounders
            </div>
            <div className="font-comic text-2xl text-[#111827]">{highlights.bestAllRounder.team_name}</div>
            <div className="text-xs font-mono font-bold text-[#374151]">Score: {highlights.bestAllRounder.score.toFixed(2)}</div>
          </div>
        </div>
      )}

      {/* Standings Ledger */}
      <div className="comic-card p-5 space-y-3">
        <h2 className="font-comic text-3xl text-[#111827]">FINAL STANDINGS LEDGER</h2>
        <div className="overflow-x-auto rounded-xl border-2 border-[#111827]">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#166534] text-[#FACC15] uppercase border-b-2 border-[#111827]">
              <tr>
                <th className="px-3 py-2.5">Rank</th>
                <th className="px-3 py-2.5">Stage</th>
                <th className="px-3 py-2.5">Franchise</th>
                <th className="px-3 py-2.5">Votes</th>
                <th className="px-3 py-2.5">Vote Pts</th>
                <th className="px-3 py-2.5">XI Avg Rating</th>
                <th className="px-3 py-2.5 text-right">Combined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#111827]/15 bg-white">
              {rankings.map((r) => (
                <tr
                  key={r.team_id}
                  onClick={() => setSelectedTeamId(r.team_id)}
                  className={`cursor-pointer ${
                    inspectedTeam?.team_id === r.team_id ? 'bg-[#FEF9C3]' : 'hover:bg-[#ECFDF5]'
                  }`}
                >
                  <td className="px-3 py-3 font-mono text-sm font-extrabold text-[#B91C1C]">#{r.rank}</td>
                  <td className="px-3 py-3 text-[11px] font-bold uppercase">
                    <span
                      className={`px-2 py-0.5 rounded border border-[#111827] ${
                        r.qualification_stage === 'champion'
                          ? 'bg-[#B91C1C] text-[#FACC15]'
                          : r.qualification_stage === 'runner_up'
                            ? 'bg-[#FEF08A] text-[#111827]'
                            : r.qualification_stage === 'semi_finalist'
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : 'bg-[#F3F4F6] text-[#4B5563]'
                      }`}
                    >
                      {(r.qualification_stage || 'group').replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm border border-[#111827]" style={{ backgroundColor: r.color }} />
                      <div>
                        <div className="font-bold text-[#111827]">{r.team_name}</div>
                        <div className="text-[11px] text-[#4B5563]">{r.owner_display_name}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 font-mono font-bold text-[#166534]">{r.vote_count ?? 0}</td>
                  <td className="px-3 py-3 font-mono">{Number(r.vote_score || 0).toFixed(1)}</td>
                  <td className="px-3 py-3 font-mono font-bold">{Number(r.rating_avg || 0).toFixed(2)}</td>
                  <td className="px-3 py-3 font-mono text-base font-extrabold text-[#166534] text-right">
                    {Number(r.combined_score || r.final_score).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 comic-card p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-[#166534] uppercase">Score Breakdown</div>
              <h3 className="font-comic text-3xl text-[#111827]">#{inspectedTeam.rank} {inspectedTeam.team_name}</h3>
            </div>
            <div className="px-3 py-1 rounded-xl bg-[#166534] border-2 border-[#111827] font-mono text-2xl font-bold text-[#FACC15]">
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

          <div className="rounded-xl bg-[#F4FBF7] border-2 border-[#111827] p-4 space-y-1.5 text-xs">
            <div className="font-bold text-[#B91C1C] uppercase">Evaluation Notes</div>
            <ul className="list-disc list-inside text-[#374151] space-y-1">
              {(inspectedTeam.explanation?.balanceNotes || []).map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
          </div>

          <div className="grid sm:grid-cols-2 gap-2">
            {(inspectedTeam.playing_xi || []).map((p) => (
              <div key={p.player_id} className="px-3 py-2 rounded-xl bg-[#ECFDF5] border-2 border-[#111827] flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-mono text-[#B91C1C] font-bold">{p.batting_position}.</span>
                  <span>{getCountryFlag(p.country)}</span>
                  <span className="font-bold text-[#111827] truncate">{p.name}</span>
                  {isLegendPlayer(p) && (
                    <span className="px-1 py-0.5 rounded bg-[#B91C1C] text-[#FACC15] text-[9px] font-bold uppercase shrink-0">LEG</span>
                  )}
                  {p.is_captain && <Crown className="w-3.5 h-3.5 text-[#B91C1C] shrink-0" />}
                  {p.is_wicketkeeper && <Shield className="w-3.5 h-3.5 text-[#166534] shrink-0" />}
                </div>
                <span className="font-mono font-bold text-[#166534] shrink-0">{p.calculated_rating ?? 'N/A'}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="comic-card p-5 space-y-3">
            <h3 className="font-comic text-2xl text-[#111827]">TOP XI PERFORMERS</h3>
            <div className="space-y-2">
              {(highlights?.topRatedPlayers || []).map((p) => (
                <div key={`${p.team_short}-${p.player_id}`} className="px-3 py-2 rounded-xl bg-[#F4FBF7] border-2 border-[#111827] flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-[#111827]">{p.name}</div>
                    <div className="text-[11px] text-[#4B5563]">{p.team_name} · {p.primary_role}</div>
                  </div>
                  <div className="px-2 py-0.5 rounded bg-[#166534] font-mono font-bold text-[#FACC15]">{p.calculated_rating}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="comic-card p-5 space-y-3">
            <h3 className="font-comic text-2xl text-[#111827]">BIGGEST BUYS (IN XI)</h3>
            <div className="space-y-2">
              {(highlights?.mostExpensive || []).map((p) => (
                <div key={`exp-${p.team_short}-${p.player_id}`} className="px-3 py-2 rounded-xl bg-[#FEF9C3] border-2 border-[#111827] flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-[#111827]">{p.name}</div>
                    <div className="text-[11px] text-[#4B5563]">{p.team_name}</div>
                  </div>
                  <div className="font-mono font-extrabold text-[#B91C1C]">{formatCr(p.purchase_price)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
