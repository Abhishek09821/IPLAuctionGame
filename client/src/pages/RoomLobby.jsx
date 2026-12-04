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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="arena-panel-gold rounded-lg p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-mono uppercase tracking-wider text-[#FBBF24] font-bold">
            Auction Lobby · Host: {room.host_username}
          </div>
          <h1 className="font-display text-4xl text-white uppercase tracking-wide">{room.name}</h1>
          <div className="flex flex-wrap gap-4 text-xs text-slate-400 pt-1">
            <span>Purse: <strong className="text-[#FBBF24] font-mono">{formatCr(room.purse)}</strong></span>
            <span>Squad: <strong className="text-white">{room.squad_size} players</strong></span>
            <span>Pool: <strong className="text-[#22D3EE] font-mono">{checklist.poolCount} players</strong></span>
            <span>Timer: <strong className="text-white font-mono">{room.bid_timer_seconds}s (+{room.anti_snipe_seconds}s)</strong></span>
            <span>Increment: <strong className="text-white font-mono">{formatCr(room.bid_increment)}</strong></span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-4 py-2 rounded-md bg-[#07090F] border border-[#F59E0B]/50 flex items-center gap-3 shadow-[0_0_20px_rgba(245,158,11,0.15)]">
            <div>
              <div className="text-[10px] uppercase text-slate-400 font-mono">Room Code</div>
              <div className="font-mono text-xl font-bold tracking-widest text-[#22D3EE]">{room.room_code}</div>
            </div>
            <button
              onClick={() => {
                navigator.clipboard.writeText(room.room_code);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="p-2 rounded-md bg-[#0F172A] border border-slate-700 hover:border-[#22D3EE] text-white cursor-pointer"
              title="Copy Room Code"
            >
              <Copy className="w-4 h-4" />
            </button>
          </div>
          {copied && <span className="text-xs text-[#FBBF24] font-bold font-mono">Copied!</span>}
        </div>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-md bg-[#E11D48]/15 border border-[#E11D48]/40 text-[#FDA4AF] text-sm font-bold">
          {error}
        </div>
      )}

      {!myTeam && (
        <div className="arena-panel rounded-lg p-4 flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[180px]">
            <label className="text-xs text-slate-300 font-semibold">Your Owner Display Name</label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Enter display name"
              className="w-full mt-1 px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-sm text-white focus:outline-none focus:border-[#F59E0B]"
            />
          </div>
          <div className="flex-1 min-w-[180px]">
            <label className="text-xs text-slate-300 font-semibold">Custom Team Name (optional)</label>
            <input
              value={customTeamName}
              onChange={(e) => setCustomTeamName(e.target.value)}
              placeholder="Keep default franchise or rename"
              className="w-full mt-1 px-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-sm text-white focus:outline-none focus:border-[#F59E0B]"
            />
          </div>
          <div className="text-xs text-slate-400 pb-2">
            {user ? 'Pick a franchise below to enter the auction.' : 'Sign in first to claim a franchise.'}
          </div>
        </div>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {teams.map((t) => {
          const mine = user && t.owner_id === user.id;
          return (
            <div
              key={t.id}
              style={{ borderTopColor: t.color, borderTopWidth: '4px' }}
              className={`rounded-lg p-4 flex flex-col justify-between gap-4 ${
                mine ? 'arena-panel-gold' : 'arena-panel'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-[#07090F] border border-slate-700 text-[#FBBF24]">
                    {t.short_name}
                  </span>
                  {t.is_ready ? (
                    <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded bg-[#22D3EE]/15 border border-[#22D3EE]/40 text-[#22D3EE] font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Ready
                    </span>
                  ) : t.owner_id ? (
                    <span className="inline-flex items-center gap-1 text-xs text-slate-300 font-medium">
                      <Clock className="w-3.5 h-3.5 text-[#FBBF24]" /> Waiting
                    </span>
                  ) : (
                    <span className="text-xs text-slate-500">Open</span>
                  )}
                </div>
                <div className="font-display text-2xl text-white uppercase">{t.team_name}</div>
                <div className="text-xs text-slate-400">
                  Owner: <strong className="text-white">{t.owner_display_name || 'Unclaimed'}</strong>
                </div>
                <div className="text-xs text-slate-400">
                  Budget: <span className="font-mono font-bold text-[#FBBF24]">{formatCr(t.initial_purse)}</span>
                </div>
              </div>

              <div>
                {mine ? (
                  <button
                    onClick={handleToggleReady}
                    disabled={busy}
                    className={`w-full py-2 text-xs cursor-pointer ${
                      t.is_ready
                        ? 'console-btn-grey'
                        : 'console-btn-yellow'
                    }`}
                  >
                    {t.is_ready ? 'Ready ✓ (Click to Unready)' : 'Mark Ready'}
                  </button>
                ) : !t.owner_id && !myTeam ? (
                  <button
                    onClick={() => handleJoinSlot(t.id)}
                    disabled={busy}
                    className="console-btn-red w-full py-2 text-xs cursor-pointer"
                  >
                    {user ? 'Claim Franchise' : 'Sign In to Join'}
                  </button>
                ) : (
                  <div className="text-[11px] text-slate-400 font-mono text-center py-1.5 bg-[#07090F]/80 rounded-md border border-slate-800">
                    Slot #{t.slot_index}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="arena-panel rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-sm">
          <Users className="w-5 h-5 text-[#22D3EE]" />
          <div>
            <div className="font-bold text-white">
              {checklist.humanJoinedCount ?? readyCount}/8 Franchises Claimed · {checklist.poolCount} Players in Auction Pool
            </div>
            <div className="text-xs text-slate-400">
              {checklist.allJoinedReady
                ? 'Ready to launch — any unclaimed seats will be assigned automatically on start.'
                : 'Waiting for joined franchise owners to mark Ready.'}
            </div>
          </div>
        </div>

        {isHost ? (
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/host')}
              className="console-btn-grey px-4 py-2 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-4 h-4" /> Edit Pool / Settings
            </button>
            <button
              onClick={handleStartAuction}
              disabled={busy || !checklist.allJoinedReady || checklist.poolCount < 1}
              className="console-arcade-bid px-6 py-2.5 text-sm flex items-center gap-2 cursor-pointer"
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
