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
    return <div className="max-w-5xl mx-auto px-4 py-12 text-[#526071] text-sm">Loading room lobby...</div>;
  }

  const { room, teams, checklist } = state;
  const isHost = user && room.host_id === user.id;
  const myTeam = user ? teams.find((t) => t.owner_id === user.id) : null;
  const readyCount = teams.filter((t) => t.is_ready).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-lg border border-[#DCDFD8] bg-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-mono uppercase tracking-wider text-[#166534]">
            Auction Lobby · Host: {room.host_username}
          </div>
          <h1 className="font-display text-3xl font-bold text-[#14213D]">{room.name}</h1>
          <div className="flex flex-wrap gap-4 text-xs text-[#526071] pt-1">
            <span>Purse: <strong className="text-[#14213D]">{formatCr(room.purse)}</strong></span>
            <span>Squad: <strong className="text-[#14213D]">{room.squad_size} players</strong></span>
            <span>Pool: <strong className="text-[#14213D]">{checklist.poolCount} players</strong></span>
            <span>Timer: <strong className="text-[#14213D]">{room.bid_timer_seconds}s (+{room.anti_snipe_seconds}s)</strong></span>
            <span>Increment: <strong className="text-[#14213D]">{formatCr(room.bid_increment)}</strong></span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-4 py-2 rounded-md bg-[#FAFBF9] border border-[#CFD4CB] flex items-center gap-3">
            <div>
              <div className="text-[10px] uppercase text-[#64707D]">Room Code</div>
              <div className="font-mono text-xl font-bold tracking-widest text-[#14213D]">{room.room_code}</div>
            </div>
            <button
              onClick={() => {
                navigator.clipboard.writeText(room.room_code);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="p-2 rounded-md bg-white border border-[#DCDFD8] hover:bg-[#EFEFE9] text-[#14213D] cursor-pointer"
              title="Copy Room Code"
            >
              <Copy className="w-4 h-4" />
            </button>
          </div>
          {copied && <span className="text-xs text-[#166534] font-medium">Copied</span>}
        </div>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-md bg-[#991B1B]/10 border border-[#991B1B]/30 text-[#991B1B] text-sm">
          {error}
        </div>
      )}

      {!myTeam && !isHost && (
        <div className="rounded-lg border border-[#DCDFD8] bg-white p-4 flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[180px]">
            <label className="text-xs text-[#526071]">Your Owner Display Name</label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Enter display name"
              className="w-full mt-1 px-3 py-2 rounded-md bg-white border border-[#CFD4CB] text-sm text-[#14213D]"
            />
          </div>
          <div className="flex-1 min-w-[180px]">
            <label className="text-xs text-[#526071]">Custom Team Name (optional)</label>
            <input
              value={customTeamName}
              onChange={(e) => setCustomTeamName(e.target.value)}
              placeholder="Keep default franchise or rename"
              className="w-full mt-1 px-3 py-2 rounded-md bg-white border border-[#CFD4CB] text-sm text-[#14213D]"
            />
          </div>
          <div className="text-xs text-[#526071] pb-2">
            {user ? 'Select an open franchise slot below.' : 'Sign in first to claim a franchise.'}
          </div>
        </div>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {teams.map((t) => {
          const mine = user && t.owner_id === user.id;
          return (
            <div
              key={t.id}
              style={{ borderTopColor: t.color, borderTopWidth: '3px' }}
              className={`rounded-lg border bg-white p-4 flex flex-col justify-between gap-4 ${
                mine ? 'border-[#166534]' : 'border-[#DCDFD8]'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-[#EFEFE9] text-[#14213D]">
                    {t.short_name}
                  </span>
                  {t.is_ready ? (
                    <span className="inline-flex items-center gap-1 text-xs text-[#166534] font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Ready
                    </span>
                  ) : t.owner_id ? (
                    <span className="inline-flex items-center gap-1 text-xs text-[#B45309]">
                      <Clock className="w-3.5 h-3.5" /> Waiting
                    </span>
                  ) : (
                    <span className="text-xs text-[#8B95A1]">Open</span>
                  )}
                </div>
                <div className="font-display text-xl font-bold text-[#14213D]">{t.team_name}</div>
                <div className="text-xs text-[#526071]">
                  Owner: <strong className="text-[#14213D] font-medium">{t.owner_display_name || 'Unclaimed'}</strong>
                </div>
                <div className="text-xs text-[#526071]">
                  Budget: <span className="font-mono font-semibold text-[#166534]">{formatCr(t.initial_purse)}</span>
                </div>
              </div>

              <div>
                {mine ? (
                  <button
                    onClick={handleToggleReady}
                    disabled={busy}
                    className={`w-full py-2 rounded-md font-medium text-xs transition-colors cursor-pointer ${
                      t.is_ready
                        ? 'bg-[#EFEFE9] text-[#14532D] border border-[#166534]/40 hover:bg-[#E4E7DF]'
                        : 'bg-[#166534] hover:bg-[#14532D] text-white'
                    }`}
                  >
                    {t.is_ready ? 'Ready ✓ (Click to Unready)' : 'Mark Ready'}
                  </button>
                ) : !t.owner_id && !myTeam && !isHost ? (
                  <button
                    onClick={() => handleJoinSlot(t.id)}
                    disabled={busy}
                    className="w-full py-2 rounded-md bg-[#14213D] hover:bg-[#1D2D4F] text-white font-medium text-xs cursor-pointer"
                  >
                    {user ? 'Claim Franchise' : 'Sign In to Join'}
                  </button>
                ) : (
                  <div className="text-[11px] text-[#64707D] text-center py-1.5 bg-[#FAFBF9] rounded-md border border-[#ECEEE8]">
                    Slot #{t.slot_index}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-lg border border-[#DCDFD8] bg-white p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-sm">
          <Users className="w-5 h-5 text-[#166534]" />
          <div>
            <div className="font-semibold text-[#14213D]">
              {readyCount}/8 Teams Ready · {checklist.poolCount} Players in Auction Pool
            </div>
            <div className="text-xs text-[#526071]">
              {checklist.allTeamsReady
                ? 'All 8 franchises are ready. The host may begin the live auction.'
                : 'Auction starts once all 8 team owners join and mark Ready.'}
            </div>
          </div>
        </div>

        {isHost ? (
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/host')}
              className="px-4 py-2 rounded-md bg-[#FAFBF9] hover:bg-[#EFEFE9] border border-[#CFD4CB] text-xs text-[#14213D] flex items-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-4 h-4" /> Edit Pool / Settings
            </button>
            <button
              onClick={handleStartAuction}
              disabled={busy || !checklist.allTeamsReady || checklist.poolCount < 1}
              className="px-5 py-2.5 rounded-md bg-[#166534] hover:bg-[#14532D] disabled:opacity-40 text-white font-medium text-sm flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4" /> Start Live Auction
            </button>
          </div>
        ) : (
          <div className="text-xs text-[#526071]">Waiting for host ({room.host_username}) to start the auction...</div>
        )}
      </div>
    </div>
  );
}
