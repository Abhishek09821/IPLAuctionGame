import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Crown, ArrowRight, Vote, ShieldAlert, Trophy } from 'lucide-react';
import { apiFetch } from '@/services/api';
import { getSocket } from '@/services/socket';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { PageWicketSkeleton } from '@/components/common/Skeleton';
import RoomChat from '@/components/room/RoomChat';
import { getCountryFlag, isLegendPlayer } from '@/utils/playerMeta';

const CATEGORIES = [
  {
    key: 'opening_pair',
    step: 1,
    title: 'Best Opening Pair',
    subtitle: 'Compare batting positions #1 and #2 across rival Playing XIs.',
    filterPlayers: (xi) => xi.filter((p) => Number(p.batting_position) <= 2),
  },
  {
    key: 'middle_order',
    step: 2,
    title: 'Best Middle Order',
    subtitle: 'Inspect finishers & anchors at positions #3 through #6.',
    filterPlayers: (xi) => xi.filter((p) => Number(p.batting_position) >= 3 && Number(p.batting_position) <= 6),
  },
  {
    key: 'all_rounders',
    step: 3,
    title: 'Best All-Rounders',
    subtitle: 'Compare dual-threat match winners in each squad.',
    filterPlayers: (xi) =>
      xi.filter((p) => p.primary_role === 'All-Rounder' || p.secondary_role === 'All-Rounder'),
  },
  {
    key: 'spinners',
    step: 4,
    title: 'Best Spinners',
    subtitle: 'Inspect middle-over wicket-taking spin options.',
    filterPlayers: (xi) =>
      xi.filter((p) => p.primary_role === 'Spin Bowler' || p.secondary_role === 'Spin Bowler'),
  },
  {
    key: 'pace_attack',
    step: 5,
    title: 'Best Pace Attack',
    subtitle: 'Compare new-ball & death-over fast bowlers.',
    filterPlayers: (xi) =>
      xi.filter((p) => p.primary_role === 'Fast Bowler' || p.secondary_role === 'Fast Bowler' || p.primary_role === 'Bowler'),
  },
];

export default function VotingArena() {
  const { roomId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [data, setData] = useState(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [picks, setPicks] = useState({});
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const loadVoting = async () => {
    const res = await apiFetch(`/api/rooms/${roomId}/voting`);
    setData(res);
    if (res.room.status === 'finished' || res.room.status === 'xi_locked') {
      navigate(`/room/${roomId}/results`, { replace: true });
    } else if (res.room.status === 'xi_selection') {
      navigate(`/room/${roomId}/xi`, { replace: true });
    }
  };

  useEffect(() => {
    loadVoting().catch((e) => setError(e.message));
    const socket = getSocket();
    const onState = (next) => {
      if (next?.room?.id !== roomId) return;
      if (next.room.status === 'finished' || next.room.status === 'xi_locked') {
        navigate(`/room/${roomId}/results`, { replace: true });
      }
    };
    socket.emit('room:join', { roomId });
    socket.on('auction:state', onState);
    return () => {
      socket.off('auction:state', onState);
      if (!window.location.pathname.includes(roomId)) {
        socket.emit('room:leave', { roomId, force: true });
      }
    };
  }, [roomId, navigate]);

  const myTeam = useMemo(() => {
    if (!user || !data?.teams) return null;
    return data.teams.find((t) => t.owner_id === user.id) || null;
  }, [user, data]);

  useEffect(() => {
    if (!myTeam || !data?.votes) return;
    const existing = {};
    for (const v of data.votes) {
      if (v.voter_team_id === myTeam.team_id) {
        existing[v.category] = v.voted_team_id;
      }
    }
    if (Object.keys(existing).length > 0) {
      setPicks(existing);
      if (Object.keys(existing).length === 5) setSubmitted(true);
    }
  }, [myTeam, data]);

  const activeCategory = CATEGORIES[activeIdx];
  const picksCount = CATEGORIES.filter((c) => Boolean(picks[c.key])).length;

  const handleSelectTeam = (teamId) => {
    if (!myTeam || submitted) return;
    if (teamId === myTeam.team_id) {
      toast.error('You cannot vote for your own team!');
      return;
    }
    const next = { ...picks, [activeCategory.key]: teamId };
    setPicks(next);
    // Advance naturally to next incomplete category
    const nextIncomplete = CATEGORIES.findIndex((c, idx) => idx > activeIdx && !next[c.key]);
    if (nextIncomplete !== -1) {
      setTimeout(() => setActiveIdx(nextIncomplete), 180);
    }
  };

  const handleSubmitAllVotes = async () => {
    if (picksCount < 5) {
      toast.error('Please vote across all 5 categories before submitting.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await apiFetch(`/api/rooms/${roomId}/votes`, {
        method: 'POST',
        body: JSON.stringify({ votes: picks }),
      });
      setSubmitted(true);
      toast.success(res.finished ? 'All votes cast! Computing Playoff Results...' : 'Votes submitted! Waiting for remaining players...');
      if (res.finished) {
        navigate(`/room/${roomId}/results`);
      } else {
        await loadVoting();
      }
    } catch (e) {
      setError(e.message);
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAdminFinalizeVotes = async () => {
    setBusy(true);
    try {
      await apiFetch(`/api/rooms/${roomId}/calculate-results`, { method: 'POST' });
      navigate(`/room/${roomId}/results`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const completeVotersCount = useMemo(() => {
    const counts = new Map();
    for (const v of data?.votes || []) {
      counts.set(v.voter_team_id, (counts.get(v.voter_team_id) || 0) + 1);
    }
    return Array.from(counts.values()).filter((c) => c >= 5).length;
  }, [data]);

  if (!data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <PageWicketSkeleton label="Opening category voting arena..." cards={4} />
      </div>
    );
  }

  const isAdmin = user?.role === 'admin';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-6 comic-animate-in">
      <div className="comic-card-green p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="comic-burst bg-[#FACC15] text-[#111827] text-[11px]">
            <Vote className="w-3.5 h-3.5" /> STAGE 2 · PEER VOTING ({completeVotersCount}/8 SUBMITTED)
          </span>
          <h1 className="font-comic text-4xl text-white mt-1" style={{ textShadow: '2px 2px 0 #111827' }}>
            {data.room.name} — RATE RIVAL UNITS
          </h1>
          <p className="text-xs sm:text-sm text-emerald-100">
            Vote across 5 categories (no self-voting). Top 4 by Votes qualify → Top 2 decided by XI Avg Rating → Champion = Vote Score + Avg Rating!
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {myTeam && !submitted && (
            <button
              onClick={handleSubmitAllVotes}
              disabled={busy || picksCount < 5}
              className={`px-5 py-2.5 text-sm cursor-pointer ${
                picksCount === 5 ? 'comic-btn-ball' : 'comic-btn-crease'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" /> Submit Votes ({picksCount}/5)
            </button>
          )}
          {isAdmin && (
            <button onClick={handleAdminFinalizeVotes} disabled={busy} className="comic-btn-bat px-4 py-2.5 text-xs cursor-pointer">
              <Trophy className="w-4 h-4" /> Tally Playoff Results Now
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-[#FEE2E2] border-2 border-[#111827] text-[#991B1B] text-sm font-bold">
          {error}
        </div>
      )}

      {/* 5 Category Stepper Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {CATEGORIES.map((cat, idx) => {
          const pickedTeamId = picks[cat.key];
          const pickedTeam = pickedTeamId ? data.teams.find((t) => t.team_id === pickedTeamId) : null;
          const isCurrent = idx === activeIdx;
          return (
            <button
              key={cat.key}
              onClick={() => setActiveIdx(idx)}
              className={`p-3 rounded-xl border-2 border-[#111827] text-left cursor-pointer transition-all ${
                isCurrent
                  ? 'bg-[#FEF08A] shadow-[3px_3px_0_#111827]'
                  : pickedTeam
                    ? 'bg-[#DCFCE7]'
                    : 'bg-white hover:bg-[#F4FBF7]'
              }`}
            >
              <div className="text-[10px] font-mono font-bold text-[#166534] uppercase">Round {cat.step} of 5</div>
              <div className="font-display font-bold text-xs text-[#111827] mt-0.5">{cat.title}</div>
              <div className="text-[11px] font-bold text-[#B91C1C] mt-1 truncate">
                {pickedTeam ? `✓ ${pickedTeam.short_name}` : 'Pick 1 rival'}
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left 8 Cols: Active Category Rival Cards */}
        <div className="lg:col-span-8 space-y-4">
          <div className="comic-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-comic text-3xl text-[#166534]">{activeCategory.title.toUpperCase()}</h2>
              <p className="text-xs text-[#4B5563]">{activeCategory.subtitle}</p>
            </div>
            {activeIdx < 4 && (
              <button
                onClick={() => setActiveIdx((v) => Math.min(4, v + 1))}
                className="comic-btn-wickets px-3.5 py-2 text-xs cursor-pointer"
              >
                Next Category <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {data.teams.map((team) => {
              const isMine = myTeam && team.team_id === myTeam.team_id;
              const isSelected = picks[activeCategory.key] === team.team_id;
              const unitPlayers = activeCategory.filterPlayers(team.playing_xi || []);
              const unitScore = team.unit_scores?.[activeCategory.key] ?? 0;

              return (
                <div
                  key={team.team_id}
                  onClick={() => !isMine && !submitted && handleSelectTeam(team.team_id)}
                  className={`p-4 space-y-3 transition-all ${
                    isMine
                      ? 'comic-card opacity-75 cursor-not-allowed bg-[#F3F4F6]'
                      : isSelected
                        ? 'comic-card-gold ring-4 ring-[#166534]/50 cursor-pointer'
                        : 'comic-card comic-interactive cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-3.5 h-3.5 rounded-sm border-2 border-[#111827] shrink-0" style={{ backgroundColor: team.color }} />
                      <div className="min-w-0">
                        <div className="font-display font-bold text-sm text-[#111827] truncate">{team.team_name}</div>
                        <div className="text-[11px] text-[#4B5563] truncate">{team.owner_display_name}</div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      {isMine ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E5E7EB] border border-[#111827] text-[10px] font-bold text-[#374151]">
                          <ShieldAlert className="w-3 h-3" /> Own Team
                        </span>
                      ) : isSelected ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-[#B91C1C] text-[#FACC15] border border-[#111827] text-[10px] font-bold uppercase">
                          Voted ✓
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-[#DCFCE7] border border-[#111827] font-mono text-xs font-bold text-[#166534]">
                          Unit {Number(unitScore).toFixed(1)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-1 border-t-2 border-[#111827]/10">
                    {unitPlayers.length === 0 ? (
                      <div className="text-xs text-[#6B7280] py-2 italic">No specialist listed for this unit</div>
                    ) : (
                      unitPlayers.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#F4FBF7] border border-[#111827]/20 text-xs"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-mono text-[10px] font-bold text-[#B91C1C]">#{p.batting_position}</span>
                            <span>{getCountryFlag(p.country)}</span>
                            <span className="font-bold text-[#111827] truncate">{p.name}</span>
                            {isLegendPlayer(p) && <Crown className="w-3 h-3 text-[#B91C1C] shrink-0" />}
                          </div>
                          <span className="font-mono font-bold text-[#166534] shrink-0">
                            {p.calculated_rating ?? 'N/A'}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right 4 Cols: Voter Checklist & Room Chat */}
        <div className="lg:col-span-4 space-y-4">
          <div className="comic-card p-4 space-y-2.5">
            <h3 className="font-comic text-2xl text-[#111827]">VOTING STATUS</h3>
            <div className="space-y-1.5">
              {data.teams.map((t) => {
                const cnt = (data.votes || []).filter((v) => v.voter_team_id === t.team_id).length;
                return (
                  <div
                    key={t.team_id}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg border border-[#111827]/25 text-xs ${
                      cnt >= 5 ? 'bg-[#DCFCE7]' : 'bg-[#F4FBF7]'
                    }`}
                  >
                    <span className="font-bold text-[#111827] truncate">{t.team_name}</span>
                    <span className={`font-mono font-bold ${cnt >= 5 ? 'text-[#166534]' : 'text-[#B91C1C]'}`}>
                      {cnt >= 5 ? 'Voted 5/5 ✓' : `${cnt}/5`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <RoomChat
            roomId={roomId}
            initialMessages={[]}
            onlineCount={1}
            compact
          />
        </div>
      </div>
    </div>
  );
}
