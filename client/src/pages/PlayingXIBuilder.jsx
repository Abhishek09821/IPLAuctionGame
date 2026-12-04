import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  AlertTriangle,
  Crown,
  Shield,
  ArrowUp,
  ArrowDown,
  Lock,
  GripVertical,
} from 'lucide-react';
import { apiFetch, formatCr } from '../api';
import { getSocket } from '../socket';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import PlayerAvatar from '../components/PlayerAvatar';
import { SkeletonBlock } from '../components/Skeleton';
import { getCountryFlag, getRoleMeta } from '../utils/playerMeta';

function isOverseasCountry(country) {
  return country && country.toLowerCase() !== 'india';
}

function isBowlingOption(p) {
  return (
    ['Bowler', 'Fast Bowler', 'Spin Bowler', 'All-Rounder'].includes(p.primary_role) ||
    ['Spin Bowler', 'Fast Bowler'].includes(p.secondary_role)
  );
}

export default function PlayingXIBuilder() {
  const { roomId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [roomState, setRoomState] = useState(null);
  const [teamData, setTeamData] = useState(null);
  const [selectedXI, setSelectedXI] = useState([]);
  const [captainId, setCaptainId] = useState(null);
  const [keeperId, setKeeperId] = useState(null);
  const [roleFilter, setRoleFilter] = useState('All');
  const [dragPlayerId, setDragPlayerId] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadRoom = async () => {
    const st = await apiFetch(`/api/rooms/${roomId}`);
    setRoomState(st);
    if (st.room.status === 'finished' || st.room.status === 'xi_locked') {
      navigate(`/room/${roomId}/results`, { replace: true });
      return;
    }
    const mine = user ? st.teams.find((t) => t.owner_id === user.id) : null;
    if (mine) {
      const td = await apiFetch(`/api/rooms/${roomId}/teams/${mine.id}`);
      setTeamData(td);
      if (td.playingXI?.length === 11) {
        const rosterMap = new Map(td.roster.map((p) => [p.id, p]));
        setSelectedXI(td.playingXI.map((x) => rosterMap.get(x.player_id)).filter(Boolean));
        const cap = td.playingXI.find((x) => x.is_captain);
        const wk = td.playingXI.find((x) => x.is_wicketkeeper);
        if (cap) setCaptainId(cap.player_id);
        if (wk) setKeeperId(wk.player_id);
      }
    }
  };

  useEffect(() => {
    loadRoom().catch((e) => setError(e.message));
    const socket = getSocket();
    const onState = (next) => {
      if (next?.room?.id !== roomId) return;
      setRoomState(next);
      if (next.room.status === 'finished' || next.room.status === 'xi_locked') {
        navigate(`/room/${roomId}/results`, { replace: true });
      }
    };
    socket.emit('room:join', { roomId });
    socket.on('auction:state', onState);
    return () => {
      socket.off('auction:state', onState);
      socket.emit('room:leave', { roomId });
    };
  }, [roomId, user]);

  const roster = teamData?.roster || [];
  const xiIds = new Set(selectedXI.map((p) => p.id));
  const bench = roster.filter((p) => !xiIds.has(p.id));
  const filteredBench = bench.filter((p) => {
    if (roleFilter === 'All') return true;
    if (roleFilter === 'Bowler') return ['Bowler', 'Fast Bowler', 'Spin Bowler'].includes(p.primary_role);
    return p.primary_role === roleFilter;
  });

  const addPlayerToXI = (p) => {
    if (xiIds.has(p.id) || selectedXI.length >= 11 || teamData?.team?.xi_locked) return;
    setSelectedXI((prev) => [...prev, p]);
    if (!keeperId && p.primary_role === 'Wicketkeeper') setKeeperId(p.id);
    if (!captainId && selectedXI.length === 0) setCaptainId(p.id);
  };

  const removePlayerFromXI = (id) => {
    if (teamData?.team?.xi_locked) return;
    setSelectedXI((prev) => prev.filter((p) => p.id !== id));
    if (captainId === id) setCaptainId(null);
    if (keeperId === id) setKeeperId(null);
  };

  const movePlayer = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= selectedXI.length) return;
    const copy = [...selectedXI];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    setSelectedXI(copy);
  };

  const handleDropOnSlot = (slotIdx) => {
    if (!dragPlayerId || teamData?.team?.xi_locked) return;
    const existingIdx = selectedXI.findIndex((p) => p.id === dragPlayerId);
    if (existingIdx >= 0) {
      const copy = [...selectedXI];
      const [item] = copy.splice(existingIdx, 1);
      copy.splice(slotIdx, 0, item);
      setSelectedXI(copy);
    } else {
      const p = roster.find((x) => x.id === dragPlayerId);
      if (p && selectedXI.length < 11) {
        const copy = [...selectedXI];
        copy.splice(slotIdx, 0, p);
        setSelectedXI(copy);
      }
    }
    setDragPlayerId(null);
  };

  const validation = useMemo(() => {
    const bowlingCount = selectedXI.filter(isBowlingOption).length;
    const overseasCount = selectedXI.filter((p) => isOverseasCountry(p.country)).length;
    const battersCount = selectedXI.filter((p) => p.primary_role === 'Batter').length;
    const allRoundersCount = selectedXI.filter((p) => p.primary_role === 'All-Rounder').length;
    const enforceOverseas = roomState?.room?.enforce_overseas_limit;
    const maxOverseas = roomState?.room?.max_overseas_xi || 4;

    const avgRating =
      selectedXI.length > 0
        ? selectedXI.reduce((acc, p) => acc + Number(p.calculated_rating ?? 50), 0) / selectedXI.length
        : 0;

    const checks = [
      { ok: selectedXI.length === 11, label: `11 Players Selected (${selectedXI.length}/11)` },
      { ok: Boolean(captainId && xiIds.has(captainId)), label: '1 Designated Captain' },
      { ok: Boolean(keeperId && xiIds.has(keeperId)), label: '1 Designated Wicketkeeper' },
      { ok: bowlingCount >= 5, label: `At least 5 Bowling Options (${bowlingCount}/5)` },
    ];
    if (enforceOverseas) {
      checks.push({
        ok: overseasCount <= maxOverseas,
        label: `Max ${maxOverseas} Overseas (${overseasCount}/${maxOverseas})`,
      });
    }
    return {
      checks,
      valid: checks.every((c) => c.ok),
      battersCount,
      allRoundersCount,
      bowlingCount,
      overseasCount,
      avgRating: Math.round(avgRating * 10) / 10,
    };
  }, [selectedXI, captainId, keeperId, roomState]);

  const handleSubmitXI = async () => {
    if (!teamData?.team) return;
    setError('');
    setBusy(true);
    try {
      const players = selectedXI.map((p, idx) => ({
        player_id: p.id,
        batting_position: idx + 1,
        is_captain: p.id === captainId,
        is_wicketkeeper: p.id === keeperId,
      }));
      await apiFetch(`/api/rooms/${roomId}/teams/${teamData.team.id}/xi`, {
        method: 'PUT',
        body: JSON.stringify({ players }),
      });
      toast.success('Playing XI locked in for championship rating!');
      await loadRoom();
    } catch (e) {
      setError(e.message);
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleHostLockAndCalculate = async () => {
    setError('');
    setBusy(true);
    try {
      await apiFetch(`/api/rooms/${roomId}/lock-xis`, { method: 'POST' });
      navigate(`/room/${roomId}/results`);
    } catch (e) {
      setError(e.message);
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!roomState) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <SkeletonBlock className="h-24 w-full rounded-2xl" />
        <SkeletonBlock className="h-96 w-full rounded-2xl" />
      </div>
    );
  }

  const isHost = Boolean(user && roomState.room.host_id === user.id);
  const allSubmitted = roomState.teams.every((t) => t.xi_submitted);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6 ms-animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-[#4DD6C8]">
            Team Builder · Drag &amp; Drop Lineup
          </div>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#F4F7FC]">
            {teamData ? `${teamData.team.team_name} — Build Your XI` : `${roomState.room.name} — Submissions`}
          </h1>
        </div>
        {isHost && (
          <button
            onClick={handleHostLockAndCalculate}
            disabled={busy || !allSubmitted}
            className={`px-5 py-3 text-sm cursor-pointer ${
              allSubmitted ? 'ms-btn-primary animate-pulse' : 'ms-btn-gold'
            }`}
          >
            <Lock className="w-4 h-4" /> Lock All XIs &amp; Crown Champion
          </button>
        )}
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-500/15 border border-red-400/40 text-red-200 text-sm font-semibold">
          {error}
        </div>
      )}

      {/* 8 Franchise Submission Status Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        {roomState.teams.map((t) => (
          <div
            key={t.id}
            className={`rounded-xl border p-3 text-xs transition-colors ${
              t.xi_submitted
                ? 'border-[#B8F36B]/45 bg-[#B8F36B]/10'
                : 'border-white/10 bg-[#101C2C]'
            }`}
          >
            <div className="font-display font-bold truncate text-[#F4F7FC]">{t.short_name}</div>
            <div className={t.xi_submitted ? 'text-[#B8F36B] text-[11px] font-bold' : 'text-[#91A0B3] text-[11px]'}>
              {t.xi_submitted ? 'Submitted ✓' : 'Pending'}
            </div>
          </div>
        ))}
      </div>

      {teamData ? (
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Left 5 Cols: 16-Player Squad / Bench */}
          <div className="lg:col-span-5 ms-surface rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-xl text-[#F4F7FC]">
                Squad Bench ({bench.length})
              </h2>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[#080F1C] border border-white/15 text-xs text-[#F4F7FC] focus:outline-none focus:border-[#B8F36B]"
              >
                <option value="All">All Roles</option>
                <option value="Batter">Batter</option>
                <option value="Wicketkeeper">Wicketkeeper</option>
                <option value="All-Rounder">All-Rounder</option>
                <option value="Bowler">Bowler</option>
              </select>
            </div>
            <p className="text-xs text-[#91A0B3]">
              Drag players into the Batting XI or click to add. Remaining 5 players form your bench.
            </p>
            <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
              {filteredBench.map((p) => {
                const rm = getRoleMeta(p.primary_role);
                return (
                  <div
                    key={p.id}
                    draggable={!teamData.team.xi_locked}
                    onDragStart={() => setDragPlayerId(p.id)}
                    onClick={() => addPlayerToXI(p)}
                    className="ms-card-interactive rounded-xl border border-white/10 bg-[#080F1C]/80 hover:border-[#B8F36B]/50 p-3 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <GripVertical className="w-4 h-4 text-[#91A0B3] shrink-0" />
                      <PlayerAvatar player={p} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#F4F7FC] truncate">{p.name}</div>
                        <div className="text-[11px] text-[#91A0B3] flex items-center gap-1.5">
                          <span>{getCountryFlag(p.country)} {p.country}</span>
                          <span style={{ color: rm.accentHex }} className="font-semibold">{rm.short}</span>
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-num text-[#4DD6C8] font-bold">
                        OVR {p.calculated_rating ?? 'N/A'}
                      </div>
                      <div className="text-[10px] font-num text-[#E6BD70]">{formatCr(p.purchase_price)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right 7 Cols: Playing XI Lineup + Role Distribution & Strength */}
          <div className="lg:col-span-7 space-y-5">
            {/* Team Strength & Role Distribution Header */}
            <div className="ms-surface rounded-2xl p-5 grid sm:grid-cols-2 gap-4 items-center">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#91A0B3] font-semibold">Projected XI Avg Rating</span>
                  <span className="font-num font-extrabold text-base text-[#B8F36B]">{validation.avgRating} / 100</span>
                </div>
                <div className="h-2.5 rounded-full bg-[#080F1C] border border-white/10 overflow-hidden">
                  <div
                    style={{ width: `${Math.min(100, validation.avgRating)}%` }}
                    className="h-full bg-gradient-to-r from-[#4DD6C8] to-[#B8F36B] transition-all duration-500 rounded-full"
                  />
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                {[
                  ['BAT', validation.battersCount, 'text-[#B8F36B]'],
                  ['AR', validation.allRoundersCount, 'text-[#4DD6C8]'],
                  ['BOWL', validation.bowlingCount, 'text-sky-300'],
                  ['OS', validation.overseasCount, 'text-[#E6BD70]'],
                ].map(([label, cnt, cls]) => (
                  <div key={label} className="rounded-xl bg-[#080F1C]/80 border border-white/10 py-2">
                    <div className="text-[10px] text-[#91A0B3]">{label}</div>
                    <div className={`font-num text-base font-extrabold ${cls}`}>{cnt}</div>
                  </div>
                ))}
              </div>
            </div>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDropOnSlot(selectedXI.length)}
              className="ms-card-gold rounded-2xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-xl text-[#E6BD70]">
                  Playing XI Batting Order ({selectedXI.length}/11)
                </h2>
                <span className="text-xs text-[#91A0B3]">Drag rows to reorder</span>
              </div>

              {selectedXI.length === 0 ? (
                <div className="py-12 border border-dashed border-white/15 rounded-xl text-center text-sm text-[#91A0B3] bg-[#080F1C]/50">
                  Drag or click 11 players from your squad bench to assemble your Starting XI.
                </div>
              ) : (
                <div className="space-y-2">
                  {selectedXI.map((p, idx) => (
                    <div
                      key={p.id}
                      draggable={!teamData.team.xi_locked}
                      onDragStart={() => setDragPlayerId(p.id)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.stopPropagation();
                        handleDropOnSlot(idx);
                      }}
                      className="rounded-xl border border-white/10 bg-[#080F1C]/85 p-3 flex flex-wrap items-center justify-between gap-2 transition-all hover:border-[#4DD6C8]/40"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-[#E6BD70] text-xs font-num font-extrabold text-[#080F1C] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <PlayerAvatar player={p} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#F4F7FC] truncate">
                            {p.name}{' '}
                            {isOverseasCountry(p.country) && (
                              <span className="ml-1 text-[10px] text-[#E6BD70] font-semibold">OS</span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#91A0B3]">
                            {getCountryFlag(p.country)} {p.primary_role} · OVR{' '}
                            <span className="text-[#4DD6C8] font-num font-bold">{p.calculated_rating ?? 'N/A'}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCaptainId(p.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer border transition-colors ${
                            captainId === p.id
                              ? 'bg-[#E6BD70] border-[#E6BD70] text-[#080F1C]'
                              : 'bg-[#101C2C] border-white/10 text-[#91A0B3] hover:text-white'
                          }`}
                        >
                          <Crown className="w-3 h-3" /> C
                        </button>
                        <button
                          type="button"
                          onClick={() => setKeeperId(p.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer border transition-colors ${
                            keeperId === p.id
                              ? 'bg-[#4DD6C8] border-[#4DD6C8] text-[#080F1C]'
                              : 'bg-[#101C2C] border-white/10 text-[#91A0B3] hover:text-white'
                          }`}
                        >
                          <Shield className="w-3 h-3" /> WK
                        </button>
                        <button
                          type="button"
                          onClick={() => movePlayer(idx, -1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded-lg bg-[#101C2C] border border-white/10 text-[#91A0B3] hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => movePlayer(idx, 1)}
                          disabled={idx === selectedXI.length - 1}
                          className="p-1.5 rounded-lg bg-[#101C2C] border border-white/10 text-[#91A0B3] hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removePlayerFromXI(p.id)}
                          className="px-2 py-1 rounded-lg bg-[#101C2C] border border-white/10 text-red-400 text-xs font-bold hover:border-red-400/60 cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="ms-surface rounded-2xl p-5 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#91A0B3]">
                Playing XI Eligibility Checklist
              </h3>
              <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                {validation.checks.map((c) => (
                  <div key={c.label} className="flex items-center gap-2">
                    {c.ok ? (
                      <CheckCircle2 className="w-4 h-4 text-[#B8F36B] shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-[#E6BD70] shrink-0" />
                    )}
                    <span className={c.ok ? 'text-[#F4F7FC] font-semibold' : 'text-[#91A0B3]'}>{c.label}</span>
                  </div>
                ))}
              </div>
              <button
                onClick={handleSubmitXI}
                disabled={busy || !validation.valid || teamData.team.xi_locked}
                className="ms-btn-primary w-full py-3 text-sm cursor-pointer"
              >
                {teamData.team.xi_locked
                  ? 'Playing XI Locked'
                  : teamData.team.xi_submitted
                    ? 'Update Submitted Playing XI'
                    : 'Submit Final Playing XI'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="ms-surface rounded-2xl p-6 text-sm text-[#91A0B3]">
          {isHost
            ? 'As Host, monitor submissions above. Once all 8 franchises submit their Playing XI, click "Lock All XIs & Crown Champion".'
            : 'Sign in as a team owner in this room to submit your Playing XI.'}
        </div>
      )}
    </div>
  );
}
