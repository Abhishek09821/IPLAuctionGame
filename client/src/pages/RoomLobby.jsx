import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Copy, CheckCircle2, Clock, Users, Play, Settings } from 'lucide-react';
import { apiFetch, formatCr } from '../api';
import { getSocket } from '../socket';
import { useAuth } from '../context/AuthContext';

export default function RoomLobby() {
  const { roomId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [state, setState] = useState(null);
  const [displayName, setDisplayName] = useState('');
  const [customTeamName, setCustomTeamName] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user?.username && !displayName) setDisplayName(user.username);
  }, [user, displayName]);

  useEffect(() => {
    let mounted = true;
    apiFetch(`/api/rooms/${roomId}`)
      .then((res) => {
        if (!mounted) return;
        setState(res);
        if (res.room.status === 'live' || res.room.status === 'paused') {
          navigate(`/room/${roomId}/auction`, { replace: true });
        } else if (res.room.status === 'xi_selection') {
          navigate(`/room/${roomId}/xi`, { replace: true });
        } else if (res.room.status === 'finished' || res.room.status === 'xi_locked') {
          navigate(`/room/${roomId}/results`, { replace: true });
        }
      })
      .catch((e) => setError(e.message));

    const socket = getSocket();
    const onState = (nextState) => {
      if (nextState?.room?.id !== roomId) return;
      setState(nextState);
      if (nextState.room.status === 'live' || nextState.room.status === 'paused') {
        navigate(`/room/${roomId}/auction`, { replace: true });
      }
    };
    const join = () => socket.emit('room:join', { roomId });

    socket.on('auction:state', onState);
    socket.on('connect', join);
    join();

    return () => {
      mounted = false;
      socket.off('auction:state', onState);
      socket.off('connect', join);
      socket.emit('room:leave', { roomId });
    };
  }, [roomId, navigate]);

  const handleJoinSlot = async (teamId) => {
    if (!user) {
      navigate('/auth');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const next = await apiFetch(`/api/rooms/${roomId}/join`, {
        method: 'POST',
        body: JSON.stringify({
          teamId,
          displayName: displayName || user.username,
          customTeamName: customTeamName.trim() || undefined,
        }),
      });
      setState(next);
      setCustomTeamName('');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleReady = async () => {
    setError('');
    setBusy(true);
    try {
      const next = await apiFetch(`/api/rooms/${roomId}/ready`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setState(next);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleStartAuction = async () => {
    setError('');
    setBusy(true);
    try {
      await apiFetch(`/api/rooms/${roomId}/start`, { method: 'POST' });
      navigate(`/room/${roomId}/auction`);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!state) {
    return <div className="max-w-5xl mx-auto px-4 py-12 text-slate-400 text-sm">Loading room lobby...</div>;
  }

  const { room, teams, checklist } = state;
  const isHost = user && room.host_id === user.id;
  const myTeam = user ? teams.find((t) => t.owner_id === user.id) : null;
  const readyCount = teams.filter((t) => t.is_ready).length;

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-800 bg-[#0d1422] p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs uppercase tracking-wider text-amber-400 font-semibold">
            Auction Room Lobby · Host: {room.host_username}
          </div>
          <h1 className="font-display text-3xl font-extrabold uppercase text-white">{room.name}</h1>
          <div className="flex flex-wrap gap-4 text-xs text-slate-400 pt-1">
            <span>Purse: <strong className="text-slate-200">{formatCr(room.purse)}</strong></span>
            <span>Squad: <strong className="text-slate-200">{room.squad_size} players</strong></span>
            <span>Pool: <strong className="text-slate-200">{checklist.poolCount} players</strong></span>
            <span>Timer: <strong className="text-slate-200">{room.bid_timer_seconds}s (+{room.anti_snipe_seconds}s)</strong></span>
            <span>Increment: <strong className="text-slate-200">{formatCr(room.bid_increment)}</strong></span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="px-4 py-2 rounded-xl bg-[#080c14] border border-slate-700 flex items-center gap-3">
            <div>
              <div className="text-[10px] uppercase text-slate-500">Room Code</div>
              <div className="font-mono text-xl font-bold tracking-widest text-amber-400">{room.room_code}</div>
            </div>
            <button
              onClick={() => {
                navigator.clipboard.writeText(room.room_code);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              title="Copy Room Code"
            >
              <Copy className="w-4 h-4" />
            </button>
          </div>
          {copied && <span className="text-xs text-emerald-400">Copied!</span>}
        </div>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-sm">
          {error}
        </div>
      )}

      {/* Owner Display Name input if not joined yet */}
      {!myTeam && !isHost && (
        <div className="rounded-xl border border-slate-800 bg-[#0d1422] p-4 flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[180px]">
            <label className="text-xs text-slate-400">Your Owner Display Name</label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Enter display name"
              className="w-full mt-1 px-3 py-2 rounded-lg bg-[#080c14] border border-slate-700 text-sm text-white"
            />
          </div>
          <div className="flex-1 min-w-[180px]">
            <label className="text-xs text-slate-400">Custom Team Name (optional)</label>
            <input
              value={customTeamName}
              onChange={(e) => setCustomTeamName(e.target.value)}
              placeholder="Keep default franchise or rename"
              className="w-full mt-1 px-3 py-2 rounded-lg bg-[#080c14] border border-slate-700 text-sm text-white"
            />
          </div>
          <div className="text-xs text-slate-400 pb-2">
            {user ? 'Pick an open franchise slot below.' : 'Sign in first to claim a franchise.'}
          </div>
        </div>
      )}

      {/* 8 Franchise Slots */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {teams.map((t) => {
          const mine = user && t.owner_id === user.id;
          return (
            <div
              key={t.id}
              style={{ borderTopColor: t.color, borderTopWidth: '3px' }}
              className={`rounded-xl border border-slate-800 bg-[#0d1422] p-4 flex flex-col justify-between gap-4 ${
                mine ? 'ring-1 ring-amber-500/50' : ''
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-[11px] font-mono font-bold px-2 py-0.5 rounded"
                    style={{ backgroundColor: `${t.color}22`, color: t.color }}
                  >
                    {t.short_name}
                  </span>
                  {t.is_ready ? (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Ready
                    </span>
                  ) : t.owner_id ? (
                    <span className="inline-flex items-center gap-1 text-xs text-amber-400">
                      <Clock className="w-3.5 h-3.5" /> Waiting
                    </span>
                  ) : (
                    <span className="text-xs text-slate-500">Open Slot</span>
                  )}
                </div>
                <div className="font-display text-xl font-bold text-white">{t.team_name}</div>
                <div className="text-xs text-slate-400">
                  Owner: <span className="text-slate-200">{t.owner_display_name || 'Unclaimed'}</span>
                </div>
                <div className="text-xs text-slate-400">
                  Budget: <span className="font-mono text-emerald-400">{formatCr(t.initial_purse)}</span>
                </div>
              </div>

              <div>
                {mine ? (
                  <button
                    onClick={handleToggleReady}
                    disabled={busy}
                    className={`w-full py-2 rounded-lg font-semibold text-xs transition-colors cursor-pointer ${
                      t.is_ready
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                        : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                    }`}
                  >
                    {t.is_ready ? 'Ready ✓ (Click to Unready)' : 'Mark Ready'}
                  </button>
                ) : !t.owner_id && !myTeam && !isHost ? (
                  <button
                    onClick={() => handleJoinSlot(t.id)}
                    disabled={busy}
                    className="w-full py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium text-xs border border-slate-700 cursor-pointer"
                  >
                    {user ? 'Claim Franchise' : 'Sign In to Join'}
                  </button>
                ) : (
                  <div className="text-[11px] text-slate-500 text-center py-1.5 bg-[#080c14] rounded-lg">
                    Slot #{t.slot_index}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Host Readiness & Start Bar */}
      <div className="rounded-xl border border-slate-800 bg-[#0d1422] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-sm">
          <Users className="w-5 h-5 text-amber-400" />
          <div>
            <div className="font-semibold text-white">
              {readyCount}/8 Teams Ready · {checklist.poolCount} Players in Auction Pool
            </div>
            <div className="text-xs text-slate-400">
              {checklist.allTeamsReady
                ? 'All 8 franchises are ready. The host can start the live auction now.'
                : 'Auction starts once all 8 team owners join and mark Ready.'}
            </div>
          </div>
        </div>

        {isHost ? (
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/host')}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-4 h-4" /> Edit Pool / Settings
            </button>
            <button
              onClick={handleStartAuction}
              disabled={busy || !checklist.allTeamsReady || checklist.poolCount < 1}
              className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-sm flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4" /> Start Live Auction
            </button>
          </div>
        ) : (
          <div className="text-xs text-slate-400">Waiting for host ({room.host_username}) to start the auction...</div>
        )}
      </div>
    </div>
  );
}

