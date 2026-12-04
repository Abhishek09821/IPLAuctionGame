import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Copy, CheckCircle2, Clock, Users, Play, Settings } from 'lucide-react';
import { apiFetch, formatCr } from '../api';
import { getSocket } from '../socket';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { SkeletonBlock } from '../components/Skeleton';

export default function RoomLobby() {
  const { roomId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [state, setState] = useState(null);
  const [displayName, setDisplayName] = useState('');
  const [customTeamName, setCustomTeamName] = useState('');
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
      toast.success('Franchise claimed!');
    } catch (e) {
      setError(e.message);
      toast.error(e.message);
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
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!state) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <SkeletonBlock className="h-32 w-full rounded-2xl" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <SkeletonBlock key={i} className="h-44 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  const { room, teams, checklist } = state;
  const isHost = user && room.host_id === user.id;
  const myTeam = user ? teams.find((t) => t.owner_id === user.id) : null;
  const readyCount = teams.filter((t) => t.is_ready).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6 ms-animate-fade-up">
      {/* Room Header */}
      <div className="relative overflow-hidden ms-card-gold rounded-2xl p-6 sm:p-7 flex flex-wrap items-center justify-between gap-4">
        <img
          src="/assets/stadium-floodlights.webp"
          alt="Stadium Floodlights"
          className="absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none"
        />
        <div className="relative z-10 space-y-1.5">
          <div className="text-xs font-bold uppercase tracking-wider text-[#E6BD70]">
            Pre-Auction Locker · Host: {room.host_username}
          </div>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#F4F7FC]">{room.name}</h1>
          <div className="flex flex-wrap gap-4 text-xs text-[#91A0B3] pt-1">
            <span>Purse: <strong className="font-num text-[#E6BD70]">{formatCr(room.purse)}</strong></span>
            <span>Squad: <strong className="font-num text-[#F4F7FC]">{room.squad_size} players</strong></span>
            <span>Pool: <strong className="font-num text-[#4DD6C8]">{checklist.poolCount} lots</strong></span>
            <span>Timer: <strong className="font-num text-[#F4F7FC]">{room.bid_timer_seconds}s (+{room.anti_snipe_seconds}s)</strong></span>
            <span>Increment: <strong className="font-num text-[#F4F7FC]">{formatCr(room.bid_increment)}</strong></span>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-3">
          <div className="px-4 py-2.5 rounded-xl bg-[#080F1C]/90 border border-[#E6BD70]/45 flex items-center gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#91A0B3]">Room Code</div>
              <div className="font-num text-xl font-extrabold tracking-widest text-[#4DD6C8]">{room.room_code}</div>
            </div>
            <button
              onClick={() => {
                navigator.clipboard.writeText(room.room_code);
                toast.success(`Room code ${room.room_code} copied`);
              }}
              className="ms-btn-secondary p-2 rounded-lg cursor-pointer"
              title="Copy Room Code"
            >
              <Copy className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-500/15 border border-red-400/40 text-red-200 text-sm font-semibold">
          {error}
        </div>
      )}

      {!myTeam && (
        <div className="ms-surface rounded-2xl p-5 flex flex-wrap items-end gap-4">
          <div className="flex-1 min-w-[200px]">
            <label className="text-xs text-[#91A0B3] font-semibold">Your Owner Display Name</label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Enter display name"
              className="w-full mt-1.5 px-3.5 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-sm text-[#F4F7FC] focus:outline-none focus:border-[#B8F36B]"
            />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="text-xs text-[#91A0B3] font-semibold">Custom Franchise Name (optional)</label>
            <input
              value={customTeamName}
              onChange={(e) => setCustomTeamName(e.target.value)}
              placeholder="Keep default franchise or rename"
              className="w-full mt-1.5 px-3.5 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-sm text-[#F4F7FC] focus:outline-none focus:border-[#B8F36B]"
            />
          </div>
          <div className="text-xs text-[#91A0B3] pb-2.5">
            {user ? 'Select a franchise card below to join the floor.' : 'Sign in first to claim a franchise.'}
          </div>
        </div>
      )}

      {/* 8 Franchise Locker Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {teams.map((t) => {
          const mine = user && t.owner_id === user.id;
          return (
            <div
              key={t.id}
              style={{ borderTopColor: t.color, borderTopWidth: '3px' }}
              className={`ms-card-interactive rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                mine ? 'ms-card-gold' : 'ms-surface'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-num font-extrabold px-2.5 py-0.5 rounded-md bg-[#080F1C] border border-white/15 text-[#E6BD70]">
                    {t.short_name}
                  </span>
                  {t.is_ready ? (
                    <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-[#4DD6C8]/15 border border-[#4DD6C8]/35 text-[#4DD6C8] font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Ready
                    </span>
                  ) : t.owner_id ? (
                    <span className="inline-flex items-center gap-1 text-xs text-[#E6BD70] font-medium">
                      <Clock className="w-3.5 h-3.5" /> Waiting
                    </span>
                  ) : (
                    <span className="text-xs text-[#91A0B3]">Open Seat</span>
                  )}
                </div>
                <div className="font-display font-bold text-xl text-[#F4F7FC]">{t.team_name}</div>
                <div className="text-xs text-[#91A0B3]">
                  Owner: <strong className="text-[#F4F7FC]">{t.owner_display_name || 'Unclaimed'}</strong>
                </div>
                <div className="text-xs text-[#91A0B3]">
                  Purse: <span className="font-num font-bold text-[#E6BD70]">{formatCr(t.initial_purse)}</span>
                </div>
              </div>

              <div>
                {mine ? (
                  <button
                    onClick={handleToggleReady}
                    disabled={busy}
                    className={`w-full py-2.5 text-xs cursor-pointer ${
                      t.is_ready ? 'ms-btn-secondary' : 'ms-btn-primary'
                    }`}
                  >
                    {t.is_ready ? 'Ready ✓ (Click to Unready)' : 'Mark Ready'}
                  </button>
                ) : !t.owner_id && !myTeam ? (
                  <button
                    onClick={() => handleJoinSlot(t.id)}
                    disabled={busy}
                    className="ms-btn-gold w-full py-2.5 text-xs cursor-pointer"
                  >
                    {user ? 'Claim Franchise' : 'Sign In to Join'}
                  </button>
                ) : (
                  <div className="text-[11px] text-[#91A0B3] font-num text-center py-2 bg-[#080F1C]/60 rounded-xl border border-white/5">
                    Seat #{t.slot_index}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Launch Bar */}
      <div className="ms-surface rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-sm">
          <Users className="w-5 h-5 text-[#4DD6C8]" />
          <div>
            <div className="font-display font-bold text-[#F4F7FC]">
              {checklist.humanJoinedCount ?? readyCount}/8 Franchises Claimed · {checklist.poolCount} Players Ready
            </div>
            <div className="text-xs text-[#91A0B3]">
              {checklist.allJoinedReady
                ? 'Ready for launch — unclaimed seats fill automatically when the auction begins.'
                : 'Waiting for joined owners to mark Ready.'}
            </div>
          </div>
        </div>

        {isHost ? (
          <div className="flex items-center gap-3">
            <button onClick={() => navigate('/host')} className="ms-btn-secondary px-4 py-2.5 text-xs cursor-pointer">
              <Settings className="w-4 h-4" /> Edit Pool
            </button>
            <button
              onClick={handleStartAuction}
              disabled={busy || !checklist.allJoinedReady || checklist.poolCount < 1}
              className="ms-btn-primary px-6 py-3 text-sm cursor-pointer"
            >
              <Play className="w-4 h-4" /> Start Live Auction
            </button>
          </div>
        ) : (
          <div className="text-xs text-[#91A0B3]">Waiting for host ({room.host_username}) to launch the floor...</div>
        )}
      </div>
    </div>
  );
}
