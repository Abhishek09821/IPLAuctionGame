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
import PlayerAvatar from '../components/PlayerAvatar';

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

  const [roomState, setRoomState] = useState(null);
  const [teamData, setTeamData] = useState(null);
  const [selectedXI, setSelectedXI] = useState([]);
  const [captainId, setCaptainId] = useState(null);
  const [keeperId, setKeeperId] = useState(null);
  const [roleFilter, setRoleFilter] = useState('All');
  const [dragPlayerId, setDragPlayerId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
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
    const enforceOverseas = roomState?.room?.enforce_overseas_limit;
    const maxOverseas = roomState?.room?.max_overseas_xi || 4;

    const checks = [
      { ok: selectedXI.length === 11, label: `11 Players Selected (${selectedXI.length}/11)` },
      { ok: Boolean(captainId && xiIds.has(captainId)), label: '1 Designated Captain' },
      { ok: Boolean(keeperId && xiIds.has(keeperId)), label: '1 Designated Wicketkeeper' },
      { ok: bowlingCount >= 5, label: `At least 5 Bowling Options (${bowlingCount}/5)` },
    ];
    if (enforceOverseas) {
      checks.push({
        ok: overseasCount <= maxOverseas,
        label: `Max ${maxOverseas} Overseas Players (${overseasCount}/${maxOverseas})`,
      });
    }
    return { checks, valid: checks.every((c) => c.ok) };
  }, [selectedXI, captainId, keeperId, roomState]);

  const handleSubmitXI = async () => {
    if (!teamData?.team) return;
    setError('');
    setNotice('');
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
      setNotice('Playing XI submitted! Waiting for other franchises & host lock.');
      await loadRoom();
    } catch (e) {
      setError(e.message);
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
    } finally {
      setBusy(false);
    }
  };

  if (!roomState) {
    return <div className="max-w-7xl mx-auto px-4 py-12 text-[#526071] text-sm">Loading Playing XI builder...</div>;
  }

  const isHost = Boolean(user && roomState.room.host_id === user.id);
  const allSubmitted = roomState.teams.every((t) => t.xi_submitted);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DCDFD8] pb-4">
        <div>
          <div className="text-xs font-mono uppercase tracking-wider text-[#166534]">
            Team Selection · Playing XI
          </div>
          <h1 className="font-display text-3xl font-bold text-[#14213D]">
            {teamData ? `${teamData.team.team_name} — Playing XI` : `${roomState.room.name} — Submissions`}
          </h1>
        </div>
        {isHost && (
          <button
            onClick={handleHostLockAndCalculate}
            disabled={busy || !allSubmitted}
            className="px-5 py-2.5 rounded-md bg-[#166534] hover:bg-[#14532D] disabled:opacity-40 text-white font-medium text-sm flex items-center gap-2 cursor-pointer"
          >
            <Lock className="w-4 h-4" /> Lock All XIs & Crown Champion
          </button>
        )}
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-md bg-[#991B1B]/10 border border-[#991B1B]/30 text-[#991B1B] text-sm">
          {error}
        </div>
      )}
      {notice && (
        <div className="px-4 py-2.5 rounded-md bg-[#166534]/10 border border-[#166534]/30 text-[#14532D] text-sm">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
        {roomState.teams.map((t) => (
          <div
            key={t.id}
            className={`rounded-md border p-2.5 text-xs ${
              t.xi_submitted ? 'border-[#166534]/50 bg-[#166534]/5' : 'border-[#DCDFD8] bg-white'
            }`}
          >
            <div className="font-bold text-[#14213D] truncate">{t.short_name}</div>
            <div className={t.xi_submitted ? 'text-[#166534] text-[11px] font-medium' : 'text-[#64707D] text-[11px]'}>
              {t.xi_submitted ? 'Submitted ✓' : 'Pending'}
            </div>
          </div>
        ))}
      </div>

      {teamData ? (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-lg border border-[#DCDFD8] bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#14213D]">
                Squad / Bench ({bench.length})
              </h2>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="px-2.5 py-1 rounded-md bg-[#FAFBF9] border border-[#CFD4CB] text-xs text-[#14213D]"
              >
                <option value="All">All Roles</option>
                <option value="Batter">Batter</option>
                <option value="Wicketkeeper">Wicketkeeper</option>
                <option value="All-Rounder">All-Rounder</option>
                <option value="Bowler">Bowler</option>
              </select>
            </div>
            <p className="text-[11px] text-[#526071]">
              Drag players into the Playing XI or click to add. Remaining 5 players form your Bench.
            </p>
            <div className="space-y-2 max-h-[540px] overflow-y-auto">
              {filteredBench.map((p) => (
                <div
                  key={p.id}
                  draggable={!teamData.team.xi_locked}
                  onDragStart={() => setDragPlayerId(p.id)}
                  onClick={() => addPlayerToXI(p)}
                  className="rounded-md border border-[#DCDFD8] bg-[#FAFBF9] hover:border-[#166534] p-2.5 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <GripVertical className="w-4 h-4 text-[#8B95A1] shrink-0" />
                    <PlayerAvatar player={p} size="sm" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#14213D] truncate">{p.name}</div>
                      <div className="text-[11px] text-[#526071]">
                        {p.country} · {p.primary_role}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono text-[#14213D] font-semibold">
                      Rtg {p.calculated_rating ?? 'N/A'}
                    </div>
                    <div className="text-[10px] text-[#64707D]">{formatCr(p.purchase_price)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDropOnSlot(selectedXI.length)}
              className="rounded-lg border border-[#DCDFD8] bg-white p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-[#14213D]">
                  Playing XI Batting Order ({selectedXI.length}/11)
                </h2>
                <span className="text-xs text-[#64707D]">Drag to reorder positions</span>
              </div>

              {selectedXI.length === 0 ? (
                <div className="py-12 border border-dashed border-[#CFD4CB] rounded-md text-center text-sm text-[#64707D]">
                  Drag or click 11 players from your squad to build your Playing XI.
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
                      className="rounded-md border border-[#DCDFD8] bg-[#FAFBF9] p-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded bg-[#EFEFE9] text-xs font-mono font-bold text-[#14213D] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <PlayerAvatar player={p} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#14213D] truncate">
                            {p.name}{' '}
                            {isOverseasCountry(p.country) && (
                              <span className="ml-1 text-[10px] text-[#526071] font-mono">(OS)</span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#526071]">
                            {p.primary_role} · Rtg {p.calculated_rating ?? 'N/A'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCaptainId(p.id)}
                          className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                            captainId === p.id
                              ? 'bg-[#14213D] text-white'
                              : 'bg-white border border-[#CFD4CB] text-[#526071] hover:text-[#14213D]'
                          }`}
                        >
                          <Crown className="w-3 h-3" /> C
                        </button>
                        <button
                          type="button"
                          onClick={() => setKeeperId(p.id)}
                          className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                            keeperId === p.id
                              ? 'bg-[#166534] text-white'
                              : 'bg-white border border-[#CFD4CB] text-[#526071] hover:text-[#14213D]'
                          }`}
                        >
                          <Shield className="w-3 h-3" /> WK
                        </button>
                        <button
                          type="button"
                          onClick={() => movePlayer(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 rounded bg-white border border-[#CFD4CB] text-[#526071] hover:text-[#14213D] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => movePlayer(idx, 1)}
                          disabled={idx === selectedXI.length - 1}
                          className="p-1 rounded bg-white border border-[#CFD4CB] text-[#526071] hover:text-[#14213D] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removePlayerFromXI(p.id)}
                          className="px-2 py-1 rounded bg-white border border-[#CFD4CB] text-[#991B1B] text-xs cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-lg border border-[#DCDFD8] bg-white p-5 space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#526071]">
                Playing XI Validation Rules
              </h3>
              <div className="grid sm:grid-cols-2 gap-2 text-xs">
                {validation.checks.map((c) => (
                  <div key={c.label} className="flex items-center gap-2">
                    {c.ok ? (
                      <CheckCircle2 className="w-4 h-4 text-[#166534] shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0" />
                    )}
                    <span className={c.ok ? 'text-[#14213D] font-medium' : 'text-[#526071]'}>{c.label}</span>
                  </div>
                ))}
              </div>
              <button
                onClick={handleSubmitXI}
                disabled={busy || !validation.valid || teamData.team.xi_locked}
                className="w-full py-2.5 rounded-md bg-[#166534] hover:bg-[#14532D] disabled:opacity-40 text-white font-medium text-sm cursor-pointer"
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
        <div className="rounded-lg border border-[#DCDFD8] bg-white p-6 text-sm text-[#526071]">
          {isHost
            ? 'As Host, monitor all 8 teams above. Once all 8 franchises submit their Playing XI, click "Lock All XIs & Crown Champion" to run the Rating Engine.'
            : 'Sign in as a team owner in this room to submit your Playing XI.'}
        </div>
      )}
    </div>
  );
}
