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
  Wand2,
} from 'lucide-react';
import { apiFetch, formatCr } from '@/services/api';
import { getSocket } from '@/services/socket';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import PlayerAvatar from '@/components/common/PlayerAvatar';
import RoomChat from '@/components/room/RoomChat';
import { PageWicketSkeleton } from '@/components/common/Skeleton';
import { getCountryFlag, getRoleMeta } from '@/utils/playerMeta';

function isOverseasCountry(country) {
  return country && country.toLowerCase() !== 'india';
}

function isBowlingOption(p) {
  return (
    ['Bowler', 'Fast Bowler', 'Spin Bowler', 'All-Rounder'].includes(p.primary_role) ||
    ['Spin Bowler', 'Fast Bowler'].includes(p.secondary_role)
  );
}

function isKeeperOption(p) {
  return p.primary_role === 'Wicketkeeper' || p.secondary_role === 'Wicketkeeper';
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
    if (st.room.status === 'voting') {
      navigate(`/room/${roomId}/vote`, { replace: true });
      return;
    }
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
      if (next.room.status === 'voting') {
        navigate(`/room/${roomId}/vote`, { replace: true });
      } else if (next.room.status === 'finished' || next.room.status === 'xi_locked') {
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
  }, [roomId, user]);

  const roster = teamData?.roster || [];
  const xiIds = new Set(selectedXI.map((p) => p.id));
  const bench = roster.filter((p) => !xiIds.has(p.id));
  const filteredBench = bench.filter((p) => {
    if (roleFilter === 'All') return true;
    if (roleFilter === 'Bowler') return ['Bowler', 'Fast Bowler', 'Spin Bowler'].includes(p.primary_role);
    return p.primary_role === roleFilter;
  });

  // Simple 1-click Auto-Pick Best XI satisfying all constraints cleanly
  const handleAutoPickXI = () => {
    if (roster.length < 11 || teamData?.team?.xi_locked) return;
    const enforceOs = roomState?.room?.enforce_overseas_limit !== false;
    const maxOs = roomState?.room?.max_overseas_xi || 4;
    const sorted = roster
      .slice()
      .sort((a, b) => Number(b.calculated_rating ?? 40) - Number(a.calculated_rating ?? 40));

    const picked = [];
    const usedIds = new Set();
    let osCount = 0;

    const tryAdd = (p) => {
      if (!p || usedIds.has(p.id) || picked.length >= 11) return false;
      if (enforceOs && isOverseasCountry(p.country) && osCount >= maxOs) return false;
      usedIds.add(p.id);
      picked.push(p);
      if (isOverseasCountry(p.country)) osCount++;
      return true;
    };

    // 1. Pick best natural keeper
    const bestWk = sorted.find(isKeeperOption);
    tryAdd(bestWk);
    // 2. Ensure at least 5 bowling options
    for (const p of sorted.filter(isBowlingOption)) {
      if (picked.filter(isBowlingOption).length >= 5) break;
      tryAdd(p);
    }
    // 3. Fill remaining slots with highest rated eligible players
    for (const p of sorted) {
      if (picked.length >= 11) break;
      tryAdd(p);
    }
    // Order top 7 batters/AR/WK before pure bowlers
    picked.sort((a, b) => {
      const aTail = ['Bowler', 'Fast Bowler', 'Spin Bowler'].includes(a.primary_role) ? 1 : 0;
      const bTail = ['Bowler', 'Fast Bowler', 'Spin Bowler'].includes(b.primary_role) ? 1 : 0;
      if (aTail !== bTail) return aTail - bTail;
      return Number(b.calculated_rating ?? 40) - Number(a.calculated_rating ?? 40);
    });

    setSelectedXI(picked);
    const wk = picked.find(isKeeperOption) || picked[0];
    const cap = picked.slice().sort((a, b) => Number(b.calculated_rating ?? 0) - Number(a.calculated_rating ?? 0))[0];
    setKeeperId(wk?.id || null);
    setCaptainId(cap?.id || null);
    toast.success('Best Playing XI auto-selected! Review and click Submit.');
  };

  const addPlayerToXI = (p) => {
    if (xiIds.has(p.id) || selectedXI.length >= 11 || teamData?.team?.xi_locked) return;
    setSelectedXI((prev) => [...prev, p]);
    if (!keeperId && isKeeperOption(p)) setKeeperId(p.id);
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
    const enforceOverseas = roomState?.room?.enforce_overseas_limit;
    const maxOverseas = roomState?.room?.max_overseas_xi || 4;

    const checks = [
      { ok: selectedXI.length === 11, label: `11 Players (${selectedXI.length}/11)` },
      { ok: Boolean(captainId && xiIds.has(captainId)), label: '1 Captain (C)' },
      { ok: Boolean(keeperId && xiIds.has(keeperId)), label: '1 Keeper (WK)' },
      { ok: bowlingCount >= 5, label: `5+ Bowlers (${bowlingCount}/5)` },
    ];
    if (enforceOverseas) {
      checks.push({
        ok: overseasCount <= maxOverseas,
        label: `Max ${maxOverseas} Overseas (${overseasCount}/${maxOverseas})`,
      });
    }
    return { checks, valid: checks.every((c) => c.ok) };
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
      const res = await apiFetch(`/api/rooms/${roomId}/teams/${teamData.team.id}/xi`, {
        method: 'PUT',
        body: JSON.stringify({ players }),
      });
      toast.success(res.votingStarted ? 'All XIs ready! Opening Category Voting...' : 'Playing XI submitted!');
      if (res.votingStarted) {
        navigate(`/room/${roomId}/vote`);
      } else {
        await loadRoom();
      }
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
      navigate(`/room/${roomId}/vote`);
    } catch (e) {
      setError(e.message);
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!roomState) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <PageWicketSkeleton label="Preparing the Playing XI locker room..." cards={4} />
      </div>
    );
  }

  const isHost = Boolean(user?.role === 'admin' && roomState.room.host_id === user.id);
  const allSubmitted = roomState.teams.every((t) => t.xi_submitted);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-6 comic-animate-in">
      <div className="comic-card-green p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="comic-burst bg-[#FACC15] text-[#111827] text-[11px]">FINAL LINEUP</span>
          <h1 className="font-comic text-4xl text-white mt-1.5" style={{ textShadow: '2px 2px 0 #111827' }}>
            {teamData ? `${teamData.team.team_name} — PICK PLAYING XI` : `${roomState.room.name} — PLAYING XI`}
          </h1>
          <p className="text-xs text-emerald-100 mt-0.5">
            Arrange Opening Pair (#1–2), Middle Order (#3–6), All-Rounders, Spinners &amp; Pace Attack. Once all 8 XIs submit, peer voting opens!
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {teamData && !teamData.team.xi_locked && (
            <button onClick={handleAutoPickXI} className="comic-btn-bat px-4 py-2.5 text-xs cursor-pointer">
              <Wand2 className="w-4 h-4" /> Auto-Pick Best XI
            </button>
          )}
          {isHost && (
            <button
              onClick={handleHostLockAndCalculate}
              disabled={busy || !allSubmitted}
              className={`px-5 py-2.5 text-xs cursor-pointer ${
                allSubmitted ? 'comic-btn-ball' : 'comic-btn-crease'
              }`}
            >
              <Lock className="w-4 h-4" /> Open Category Voting
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-[#FEE2E2] border-2 border-[#111827] text-[#991B1B] text-sm font-bold">
          {error}
        </div>
      )}

      {/* 8 Teams Submission Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
        {roomState.teams.map((t) => (
          <div
            key={t.id}
            className={`rounded-xl border-2 border-[#111827] p-2.5 text-xs ${
              t.xi_submitted ? 'bg-[#DCFCE7]' : 'bg-white'
            }`}
          >
            <div className="font-display font-bold truncate text-[#111827]">{t.short_name}</div>
            <div className={t.xi_submitted ? 'text-[#166534] text-[11px] font-bold' : 'text-[#6B7280] text-[11px]'}>
              {t.xi_submitted ? 'Ready ✓' : 'Pending'}
            </div>
          </div>
        ))}
      </div>

      {teamData ? (
        <div className="grid lg:grid-cols-12 gap-5">
          {/* Left 4 Cols: Bench */}
          <div className="lg:col-span-4 comic-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-comic text-2xl text-[#111827]">BENCH ({bench.length})</h2>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="px-2.5 py-1 rounded-lg bg-white border-2 border-[#111827] text-xs font-bold"
              >
                <option value="All">All</option>
                <option value="Batter">Batter</option>
                <option value="Wicketkeeper">Keeper</option>
                <option value="All-Rounder">All-Rounder</option>
                <option value="Bowler">Bowler</option>
              </select>
            </div>
            <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
              {filteredBench.map((p) => {
                const rm = getRoleMeta(p.primary_role);
                return (
                  <div
                    key={p.id}
                    draggable={!teamData.team.xi_locked}
                    onDragStart={() => setDragPlayerId(p.id)}
                    onClick={() => addPlayerToXI(p)}
                    className="rounded-xl border-2 border-[#111827] bg-[#F4FBF7] hover:bg-[#FEF9C3] p-2.5 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <GripVertical className="w-4 h-4 text-[#4B5563] shrink-0" />
                      <PlayerAvatar player={p} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#111827] truncate">{p.name}</div>
                        <div className="text-[11px] text-[#4B5563]">
                          {getCountryFlag(p.country)} {rm.short}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-mono font-bold text-[#166534]">Rtg {p.calculated_rating ?? 'N/A'}</div>
                      <div className="text-[10px] font-mono text-[#B91C1C]">{formatCr(p.purchase_price)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Center 5 Cols: Playing XI Order */}
          <div className="lg:col-span-5 space-y-4">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDropOnSlot(selectedXI.length)}
              className="comic-card p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-comic text-2xl text-[#166534]">PLAYING XI ({selectedXI.length}/11)</h2>
                <span className="text-[11px] font-semibold text-[#4B5563]">Drag or use arrows</span>
              </div>

              {selectedXI.length === 0 ? (
                <div className="py-10 border-2 border-dashed border-[#111827]/40 rounded-xl text-center text-xs font-semibold text-[#4B5563] bg-[#ECFDF5] space-y-3">
                  <p>Click players on the left OR click <strong>Auto-Pick Best XI</strong> above!</p>
                </div>
              ) : (
                <div className="space-y-1.5">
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
                      className="rounded-xl border-2 border-[#111827] bg-white p-2 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-6 h-6 rounded-md bg-[#166534] text-[#FACC15] border border-[#111827] text-xs font-mono font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#111827] truncate">
                            {p.name} {isOverseasCountry(p.country) ? '(OS)' : ''}
                          </div>
                          <div className="text-[10px] text-[#4B5563]">
                            {p.primary_role} · Rtg {p.calculated_rating ?? 'N/A'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setCaptainId(p.id)}
                          className={`px-2 py-1 rounded-md border border-[#111827] text-[10px] font-bold flex items-center gap-0.5 cursor-pointer ${
                            captainId === p.id ? 'bg-[#FACC15]' : 'bg-[#F4FBF7]'
                          }`}
                        >
                          <Crown className="w-3 h-3" /> C
                        </button>
                        <button
                          type="button"
                          onClick={() => setKeeperId(p.id)}
                          className={`px-2 py-1 rounded-md border border-[#111827] text-[10px] font-bold flex items-center gap-0.5 cursor-pointer ${
                            keeperId === p.id ? 'bg-[#DCFCE7] text-[#166534]' : 'bg-[#F4FBF7]'
                          }`}
                        >
                          <Shield className="w-3 h-3" /> WK
                        </button>
                        <button
                          type="button"
                          onClick={() => movePlayer(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 rounded border border-[#111827] bg-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => movePlayer(idx, 1)}
                          disabled={idx === selectedXI.length - 1}
                          className="p-1 rounded border border-[#111827] bg-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removePlayerFromXI(p.id)}
                          className="px-1.5 py-0.5 rounded border border-[#111827] bg-[#FEE2E2] text-[#B91C1C] text-xs font-bold cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="comic-card p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2 text-xs">
                {validation.checks.map((c) => (
                  <div key={c.label} className="flex items-center gap-1.5">
                    {c.ok ? (
                      <CheckCircle2 className="w-4 h-4 text-[#166534] shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-[#B91C1C] shrink-0" />
                    )}
                    <span className={c.ok ? 'font-bold text-[#111827]' : 'text-[#4B5563]'}>{c.label}</span>
                  </div>
                ))}
              </div>
              <button
                onClick={handleSubmitXI}
                disabled={busy || !validation.valid || teamData.team.xi_locked}
                className="comic-btn-red w-full py-3 text-sm cursor-pointer"
              >
                {teamData.team.xi_locked
                  ? 'Playing XI Locked'
                  : teamData.team.xi_submitted
                    ? 'Update Submitted XI'
                    : 'Submit Playing XI ✓'}
              </button>
            </div>
          </div>

          {/* Right 3 Cols: Room Chat */}
          <div className="lg:col-span-3">
            <RoomChat roomId={roomId} initialMessages={roomState.messages || []} compact />
          </div>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 comic-card p-6 text-sm font-medium text-[#374151]">
            {isHost
              ? 'Monitor team submissions above. Once all 8 franchises are ready, click "Crown Champion"!'
              : 'Sign in as a team owner in this room to submit your Playing XI.'}
          </div>
          <div className="lg:col-span-4">
            <RoomChat roomId={roomId} initialMessages={roomState.messages || []} compact />
          </div>
        </div>
      )}
    </div>
  );
}
