import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Copy, CheckCircle2, Clock, Users, Play, Settings, Bot, LogOut } from 'lucide-react';
import { apiFetch, formatCr } from '@/services/api';
import { getSocket } from '@/services/socket';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import RoomChat from '@/components/room/RoomChat';
import { PageWicketSkeleton } from '@/components/common/Skeleton';

export default function RoomLobby() {
  const { roomId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [state, setState] = useState(null);
  const [displayName, setDisplayName] = useState('');
  const [customTeamName, setCustomTeamName] = useState('');
  const [presence, setPresence] = useState({ viewerCount: 1, onlineUserIds: [] });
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
        } else if (res.room.status === 'voting') {
          navigate(`/room/${roomId}/vote`, { replace: true });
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
    const onPresence = (p) => {
      if (p?.roomId === roomId) setPresence(p);
    };
    const join = () => socket.emit('room:join', { roomId });

    socket.on('auction:state', onState);
    socket.on('room:presence', onPresence);
    socket.on('connect', join);
    join();

    return () => {
      mounted = false;
      socket.off('auction:state', onState);
      socket.off('room:presence', onPresence);
      socket.off('connect', join);
      if (!window.location.pathname.includes(roomId)) {
        socket.emit('room:leave', { roomId, force: true });
      }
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

  const handleLeaveSlot = async () => {
    setBusy(true);
    try {
      const next = await apiFetch(`/api/rooms/${roomId}/leave-team`, { method: 'POST' });
      setState(next);
      toast.info('Released franchise slot');
    } catch (e) {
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

  const handleToggleAiMode = async () => {
    setBusy(true);
    try {
      const next = await apiFetch(`/api/rooms/${roomId}/ai-mode`, {
        method: 'POST',
        body: JSON.stringify({ enabled: !state.room.ai_fill }),
      });
      setState(next);
      toast.info(next.room.ai_fill ? 'Smart AI Fill enabled for open seats' : 'AI Fill disabled (8 humans required)');
    } catch (e) {
      toast.error(e.message);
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
    return <PageWicketSkeleton label="Setting up multiplayer locker room..." cards={8} />;
  }

  const { room, teams, checklist, messages = [] } = state;
  const isAdmin = user?.role === 'admin';
  const isCreator = user && room.host_id === user.id;
  const myTeam = user ? teams.find((t) => t.owner_id === user.id) : null;
  const canLaunch =
    checklist.poolCount >= 1 &&
    checklist.humanJoinedCount >= 1 &&
    (room.ai_fill ? checklist.allJoinedReady : checklist.allTeamsReady && checklist.humanJoinedCount === 8);

  const handleQuitLobby = async () => {
    setBusy(true);
    try {
      await apiFetch(`/api/rooms/${roomId}/quit`, { method: 'POST' });
      toast.info('Left room cleanly');
      navigate('/');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-6 comic-animate-in">
      {/* Header Banner featuring England Comic Ground */}
      <div className="comic-card-green relative overflow-hidden p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <img
          src="/assets/lords-comic.webp"
          alt="English Cricket Pavilion"
          className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
        />
        <div className="relative z-10 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="comic-burst bg-[#FACC15] text-[#111827] text-[11px]">MULTIPLAYER LOBBY</span>
            {isAdmin && (
              <span className="text-xs font-bold text-emerald-100">Host: {room.host_username}</span>
            )}
          </div>
          <h1 className="font-comic text-4xl text-white" style={{ textShadow: '2px 2px 0 #111827' }}>
            {room.name}
          </h1>
          <div className="flex flex-wrap gap-3 text-xs text-emerald-50 font-semibold">
            <span>Purse: <strong className="text-[#FACC15] font-mono">{formatCr(room.purse)}</strong></span>
            <span>· Squad: <strong>{room.squad_size} Players</strong></span>
            <span>· Pool: <strong>{checklist.poolCount} Lots ({checklist.legendCount || 0} Legends)</strong></span>
            <span>· Timer: <strong>{room.bid_timer_seconds}s</strong></span>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2.5 bg-white text-[#111827] px-4 py-2.5 rounded-xl border-2 border-[#111827] shadow-[3px_3px_0_#111827]">
          <div>
            <div className="text-[10px] uppercase font-bold text-[#4B5563]">Invite Code</div>
            <div className="font-mono text-xl font-extrabold tracking-widest text-[#166534]">{room.room_code}</div>
          </div>
          <button
            onClick={() => {
              navigator.clipboard.writeText(room.room_code);
              toast.success(`Copied room code ${room.room_code}`);
            }}
            className="comic-btn-gold p-2 cursor-pointer"
            title="Copy Room Code"
          >
            <Copy className="w-4 h-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-[#FEE2E2] border-2 border-[#111827] text-[#991B1B] text-sm font-bold">
          {error}
        </div>
      )}

      {!myTeam && (
        <div className="comic-card p-4 flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[180px]">
            <label className="text-xs font-bold text-[#374151]">Your Display Name</label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Enter owner name"
              className="w-full mt-1 px-3 py-2 rounded-xl bg-white border-2 border-[#111827] text-sm"
            />
          </div>
          <div className="flex-1 min-w-[180px]">
            <label className="text-xs font-bold text-[#374151]">Custom Franchise Name (optional)</label>
            <input
              value={customTeamName}
              onChange={(e) => setCustomTeamName(e.target.value)}
              placeholder="Keep default or rename"
              className="w-full mt-1 px-3 py-2 rounded-xl bg-white border-2 border-[#111827] text-sm"
            />
          </div>
          <div className="text-xs font-semibold text-[#166534] pb-2">
            {user ? 'Pick any open franchise below!' : 'Sign in to claim a team.'}
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left 8 Cols: 8 Franchise Slots + Launch Controls */}
        <div className="lg:col-span-8 space-y-5">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {teams.map((t) => {
              const mine = user && t.owner_id === user.id;
              const isOnline = t.owner_id && presence.onlineUserIds?.includes(t.owner_id);
              return (
                <div
                  key={t.id}
                  style={{ borderTopColor: t.color, borderTopWidth: '5px' }}
                  className={`comic-interactive p-4 flex flex-col justify-between gap-3 ${
                    mine ? 'comic-card-gold' : 'comic-card'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#166534] text-[#FACC15] border border-[#111827]">
                        {t.short_name}
                      </span>
                      {t.is_ready ? (
                        <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-[#DCFCE7] border border-[#111827] text-[#166534] font-bold">
                          <CheckCircle2 className="w-3 h-3" /> Ready
                        </span>
                      ) : t.owner_id ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#B91C1C] font-bold">
                          <Clock className="w-3 h-3" /> Lobby
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#6B7280] font-semibold">
                          {room.ai_fill ? 'AI Seat' : 'Open'}
                        </span>
                      )}
                    </div>

                    <div className="font-display font-bold text-base text-[#111827] leading-tight">
                      {t.team_name}
                    </div>
                    <div className="text-xs text-[#374151] flex items-center gap-1.5">
                      {isOnline && <span className="w-2 h-2 rounded-full bg-[#16A34A] shrink-0" title="Online now" />}
                      <span className="truncate font-semibold">{t.owner_display_name || (room.ai_fill ? 'Auto AI Manager' : 'Open')}</span>
                    </div>
                    <div className="text-xs font-mono font-bold text-[#166534]">{formatCr(t.initial_purse)}</div>
                  </div>

                  <div>
                    {mine ? (
                      <div className="flex gap-1.5">
                        <button
                          onClick={handleToggleReady}
                          disabled={busy}
                          className={`flex-1 py-2 text-[11px] cursor-pointer ${
                            t.is_ready ? 'comic-btn-white' : 'comic-btn-green'
                          }`}
                        >
                          {t.is_ready ? 'Ready ✓' : 'Mark Ready'}
                        </button>
                        <button
                          onClick={handleLeaveSlot}
                          disabled={busy}
                          className="comic-btn-white px-2.5 py-2 text-[11px] cursor-pointer"
                          title="Leave / switch seat"
                        >
                          <LogOut className="w-3.5 h-3.5 text-[#B91C1C]" />
                        </button>
                      </div>
                    ) : !t.owner_id ? (
                      <button
                        onClick={() => handleJoinSlot(t.id)}
                        disabled={busy}
                        className={`w-full py-2 text-[11px] cursor-pointer ${
                          myTeam ? 'comic-btn-bat' : 'comic-btn-ball'
                        }`}
                      >
                        {user ? (myTeam ? 'Switch Here' : 'Claim Team') : 'Sign In'}
                      </button>
                    ) : (
                      <div className="text-[11px] font-mono font-bold text-[#4B5563] text-center py-1.5 bg-[#ECFDF5] rounded-lg border border-[#111827]/20">
                        Seat #{t.slot_index}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Launch & AI Mode Footer */}
          <div className="comic-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-sm">
              <Users className="w-5 h-5 text-[#166534]" />
              <div>
                <div className="font-display font-bold text-[#111827]">
                  {checklist.humanJoinedCount}/8 Humans Joined · {checklist.poolCount} Players in Pool
                </div>
                <div className="text-xs text-[#4B5563]">
                  {room.ai_fill
                    ? 'AI Mode ON: Unclaimed seats will be filled by intelligent AI strategists on start.'
                    : 'AI Mode OFF: Waiting for all 8 human players to join and mark Ready.'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {myTeam && (
                <button
                  onClick={handleQuitLobby}
                  disabled={busy}
                  className="comic-btn-crease px-3.5 py-2 text-xs cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 text-[#B91C1C]" /> Quit Room
                </button>
              )}

              {isAdmin && (
                <>
                  <button
                    onClick={handleToggleAiMode}
                    disabled={busy}
                    className={`px-3.5 py-2 text-xs cursor-pointer ${
                      room.ai_fill ? 'comic-btn-bat' : 'comic-btn-crease'
                    }`}
                  >
                    <Bot className="w-3.5 h-3.5" /> AI Mode: {room.ai_fill ? 'ON' : 'OFF'}
                  </button>
                  <button onClick={() => navigate('/host')} className="comic-btn-crease px-3.5 py-2 text-xs cursor-pointer">
                    <Settings className="w-3.5 h-3.5" /> Pool
                  </button>
                </>
              )}

              {(isAdmin || (room.is_auto_room && isCreator)) ? (
                <button
                  onClick={handleStartAuction}
                  disabled={busy || !canLaunch}
                  className="comic-btn-ball px-5 py-2.5 text-sm cursor-pointer"
                >
                  <Play className="w-4 h-4" /> {!myTeam && room.is_auto_room ? 'Claim a Team First' : 'Start Match'}
                </button>
              ) : (
                <div className="text-xs font-bold text-[#166534]">
                  Waiting for room starter to kick off...
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right 4 Cols: Real-Time Multiplayer Locker Chat */}
        <div className="lg:col-span-4">
          <RoomChat roomId={roomId} initialMessages={messages} onlineCount={presence.viewerCount || 1} />
        </div>
      </div>
    </div>
  );
}
