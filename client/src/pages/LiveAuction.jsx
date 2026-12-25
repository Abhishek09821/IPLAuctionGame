import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import {
  Gavel,
  Pause,
  Play,
  SkipForward,
  FastForward,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Plus,
  Users,
  Search,
  X,
  Crown,
  Bot,
  LogOut,
  Volume2,
  VolumeX,
  Copy,
  Clock,
  Shield,
} from 'lucide-react';
import { apiFetch, formatCr, formatNum } from '@/services/api';
import { getSocket } from '@/services/socket';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import PlayerAvatar from '@/components/common/PlayerAvatar';
import RoomChat from '@/components/room/RoomChat';
import WicketLoader from '@/components/common/WicketLoader';
import { PageWicketSkeleton } from '@/components/common/Skeleton';
import { getCountryFlag, getRoleMeta, isLegendPlayer } from '@/utils/playerMeta';
import { playBidSound, playFinalCallBell, playHammerSold, playUnsoldTone } from '@/utils/soundFx';

const WAIT_TOTAL_SEC = 10;
const FINAL_CALL_TOTAL_SEC = 30;

function FranchiseSeat({ team, isLeading, isPassed, isMine, squadSize, onInspect }) {
  const fillPct = team.initial_purse > 0 ? Math.max(0, Math.min(100, (team.remaining_purse / team.initial_purse) * 100)) : 0;
  const legendCount = (team.roster || []).filter((p) => isLegendPlayer(p)).length;

  return (
    <button
      type="button"
      onClick={() => onInspect(team)}
      className={`relative w-full text-left rounded-xl border-2 border-[#111827] p-2.5 sm:p-3 transition-all cursor-pointer overflow-hidden ${
        isLeading
          ? 'bg-[#FEF08A] shadow-[4px_4px_0_#111827] -translate-y-0.5 ring-2 ring-[#B91C1C]'
          : isMine
            ? 'bg-[#ECFDF5] shadow-[4px_4px_0_#111827] ring-2 ring-[#FACC15]'
            : isPassed
              ? 'bg-white/75 opacity-65 shadow-[2px_2px_0_#111827]'
              : 'bg-white/95 hover:bg-[#FEFCE8] shadow-[3px_3px_0_#111827] hover:-translate-y-0.5'
      }`}
    >
      {/* Team Color Top Accent Strip */}
      <div className="absolute inset-x-0 top-0 h-1.5" style={{ backgroundColor: team.color }} />

      <div className="flex items-start justify-between gap-2 pt-1">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-8 h-8 rounded-lg border-2 border-[#111827] text-white font-display font-extrabold text-[10px] flex items-center justify-center shrink-0"
            style={{ backgroundColor: team.color }}
          >
            {team.short_name}
          </div>
          <div className="min-w-0">
            <div className="font-display font-bold text-xs text-[#111827] truncate leading-tight">
              {team.team_name}
            </div>
            <div className="text-[10px] text-[#4B5563] truncate flex items-center gap-1 mt-0.5">
              <span className="truncate">{team.owner_display_name || 'Open'}</span>
              {isMine && (
                <span className="px-1 rounded bg-[#166534] text-[#FACC15] font-extrabold text-[8px] uppercase shrink-0">
                  You
                </span>
              )}
              {team.is_auto_mode && isMine && (
                <span className="px-1 rounded bg-[#FDE68A] text-[#111827] border border-[#111827] font-bold text-[8px] uppercase shrink-0">
                  Auto
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Dynamic Raised Paddle / Passed Stamp */}
        {isLeading ? (
          <span className="paddle-up inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#B91C1C] text-[#FACC15] border border-[#111827] font-comic text-[10px] tracking-wider uppercase shrink-0">
            <Gavel className="w-2.5 h-2.5" /> UP!
          </span>
        ) : isPassed ? (
          <span className="px-1.5 py-0.5 rounded bg-[#E5E7EB] border border-[#111827]/40 text-[#4B5563] font-bold text-[9px] uppercase shrink-0">
            Pass
          </span>
        ) : null}
      </div>

      {/* Purse Bar & Quick Stats */}
      <div className="mt-2 space-y-1">
        <div className="flex items-center justify-between text-[11px] font-mono">
          <span className="font-extrabold text-[#166534]">{formatCr(team.remaining_purse)}</span>
          <span className="text-[#4B5563] font-bold flex items-center gap-1.5">
            {legendCount > 0 && (
              <span className="inline-flex items-center gap-0.5 text-[#B91C1C]">
                <Crown className="w-2.5 h-2.5" />
                {legendCount}
              </span>
            )}
            <span>
              {team.purchased_count}/{squadSize}
            </span>
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-[#DCFCE7] border border-[#111827]/40 overflow-hidden">
          <div
            style={{ width: `${fillPct}%`, backgroundColor: isLeading ? '#B91C1C' : '#166534' }}
            className="h-full transition-all duration-300"
          />
        </div>
      </div>
    </button>
  );
}

function AuctionTimerDial({ phase, remainingSec, totalSec, paused }) {
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const pct = totalSec > 0 ? Math.max(0, Math.min(1, remainingSec / totalSec)) : 0;
  const dashOffset = circumference * (1 - pct);

  const isWaiting = phase === 'waiting';
  const isFinalCall = phase === 'final_call';
  const isUrgent = !isWaiting && remainingSec <= 5;

  const strokeColor = isWaiting
    ? '#FACC15'
    : isFinalCall
      ? remainingSec <= 10
        ? '#B91C1C'
        : '#F97316'
      : isUrgent
        ? '#B91C1C'
        : '#22C55E';

  const statusTag = paused
    ? 'PAUSED'
    : isWaiting
      ? 'OPEN FLOOR'
      : isFinalCall
        ? 'FINAL CALL'
        : remainingSec <= 2
          ? 'GOING TWICE!'
          : remainingSec <= 5
            ? 'GOING ONCE!'
            : 'LIVE BIDDING';

  return (
    <div className="flex items-center gap-3 bg-[#111827]/85 border-2 border-[#FACC15]/60 rounded-2xl px-3.5 py-2 text-white shrink-0">
      <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 72 72" className="w-16 h-16 -rotate-90" aria-hidden="true">
          <circle cx="36" cy="36" r={radius} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="6" />
          <circle
            cx="36"
            cy="36"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="auction-table-ring"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
          {isWaiting ? (
            <>
              <Clock className="w-3.5 h-3.5 text-[#FACC15] mb-0.5" />
              <span className="font-mono text-[11px] font-extrabold text-[#FACC15] tabular-nums">
                {remainingSec}s
              </span>
            </>
          ) : (
            <span
              className={`font-mono text-xl font-extrabold tabular-nums ${
                isUrgent ? 'text-[#FCA5A5]' : isFinalCall ? 'text-[#FDBA74]' : 'text-[#FACC15]'
              }`}
            >
              {remainingSec}s
            </span>
          )}
        </div>
      </div>

      <div className="min-w-0 leading-tight space-y-0.5">
        <div
          className={`text-[10px] font-display font-extrabold uppercase tracking-wider px-2 py-0.5 rounded inline-block border border-white/20 ${
            isWaiting
              ? 'bg-[#166534] text-[#FACC15]'
              : isFinalCall
                ? 'bg-[#C2410C] text-white'
                : isUrgent
                  ? 'bg-[#B91C1C] text-[#FACC15]'
                  : 'bg-[#15803D] text-white'
          }`}
        >
          {statusTag}
        </div>
        <div className="text-[11px] text-emerald-100 font-medium max-w-[140px]">
          {isWaiting
            ? 'Timer starts on 1st bid. 30s call if idle.'
            : isFinalCall
              ? 'No bid? Player goes UNSOLD at 0s.'
              : 'Hammer falls when clock reaches 0s.'}
        </div>
      </div>
    </div>
  );
}

export default function LiveAuction() {
  const { roomId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [state, setState] = useState(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [remainingSec, setRemainingSec] = useState(0);
  const [customBid, setCustomBid] = useState('');
  const [banner, setBanner] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [rightTab, setRightTab] = useState('chat');
  const [queueLegendsOnly, setQueueLegendsOnly] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [inspectedTeam, setInspectedTeam] = useState(null);

  const rightTabRef = useRef(rightTab);
  rightTabRef.current = rightTab;
  const stateRef = useRef(state);
  stateRef.current = state;
  const clockOffsetRef = useRef(clockOffsetMs);
  clockOffsetRef.current = clockOffsetMs;
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;

  const [unreadChat, setUnreadChat] = useState(0);
  const [presence, setPresence] = useState({ viewerCount: 1, onlineUserIds: [] });
  const [nominateModal, setNominateModal] = useState(false);
  const [nomSearch, setNomSearch] = useState('');
  const [nomCandidates, setNomCandidates] = useState([]);
  const [nomSelected, setNomSelected] = useState([]);
  const [connected, setConnected] = useState(true);

  const applyServerState = (next) => {
    if (!next) return;
    if (next.serverNow) {
      setClockOffsetMs(next.serverNow - Date.now());
    }
    setState(next);
    if (next.room.status === 'xi_selection') {
      navigate(`/room/${roomId}/xi`);
    } else if (next.room.status === 'voting') {
      navigate(`/room/${roomId}/vote`);
    } else if (next.room.status === 'finished' || next.room.status === 'xi_locked') {
      navigate(`/room/${roomId}/results`);
    }
  };

  useEffect(() => {
    apiFetch(`/api/rooms/${roomId}`)
      .then(applyServerState)
      .catch((e) => setError(e.message));

    const socket = getSocket();
    const join = () => {
      setConnected(true);
      socket.emit('room:join', { roomId }, (ack) => {
        if (ack?.state) applyServerState(ack.state);
      });
    };

    const onDisconnect = () => setConnected(false);
    const onState = (next) => {
      if (next?.room?.id === roomId) applyServerState(next);
    };
    const onBid = () => {
      playBidSound(soundOnRef.current);
    };
    const onFinalCall = () => {
      playFinalCallBell(soundOnRef.current);
      toast.info('Final Call: 30 seconds to place a bid or player goes UNSOLD!');
    };
    const onResolved = (payload) => {
      setBanner(payload);
      if (payload?.outcome === 'sold') playHammerSold(soundOnRef.current);
      else playUnsoldTone(soundOnRef.current);
      setTimeout(() => setBanner(null), 2650);
    };
    const onPresence = (p) => {
      if (p?.roomId === roomId) setPresence(p);
    };
    const onChat = (msg) => {
      if (msg?.room_id === roomId && rightTabRef.current !== 'chat') {
        setUnreadChat((c) => c + 1);
      }
    };

    socket.on('connect', join);
    socket.on('disconnect', onDisconnect);
    socket.on('auction:state', onState);
    socket.on('auction:bid', onBid);
    socket.on('auction:final_call', onFinalCall);
    socket.on('auction:lot_resolved', onResolved);
    socket.on('room:presence', onPresence);
    socket.on('room:chat_message', onChat);
    join();

    // Lightweight sync watchdog for transitions/expiry/offline fallback
    const syncWatchdog = setInterval(() => {
      const s = stateRef.current;
      if (!s?.room || s.room.status !== 'live') return;
      const endsAt = s.room.lot_ends_at ? new Date(s.room.lot_ends_at).getTime() : 0;
      const serverNow = Date.now() + clockOffsetRef.current;
      const timerExpired = Boolean(s.currentLot && endsAt > 0 && serverNow - endsAt > 1500);
      const waitingBetweenAutoLots = Boolean(
        !s.currentLot && s.room.auto_advance && (s.checklist?.pendingCount || 0) > 0
      );
      if (timerExpired || waitingBetweenAutoLots || !socket.connected) {
        apiFetch(`/api/rooms/${roomId}`).then(applyServerState).catch(() => {});
      }
    }, 2000);

    return () => {
      clearInterval(syncWatchdog);
      socket.off('connect', join);
      socket.off('disconnect', onDisconnect);
      socket.off('auction:state', onState);
      socket.off('auction:bid', onBid);
      socket.off('auction:final_call', onFinalCall);
      socket.off('auction:lot_resolved', onResolved);
      socket.off('room:presence', onPresence);
      socket.off('room:chat_message', onChat);
      if (!window.location.pathname.includes(roomId)) {
        socket.emit('room:leave', { roomId, force: true });
      }
    };
  }, [roomId]);

  useEffect(() => {
    const tick = () => {
      if (!state?.room) return;
      if (state.room.status === 'paused' && state.room.paused_remaining_ms) {
        setRemainingSec(Math.ceil(state.room.paused_remaining_ms / 1000));
        return;
      }
      if (!state.room.lot_ends_at) {
        setRemainingSec(0);
        return;
      }
      const serverTime = Date.now() + clockOffsetMs;
      const diff = Math.max(0, new Date(state.room.lot_ends_at).getTime() - serverTime);
      setRemainingSec(Math.ceil(diff / 1000));
    };
    tick();
    const iv = setInterval(tick, 200);
    return () => clearInterval(iv);
  }, [state, clockOffsetMs]);

  useEffect(() => {
    if (!nominateModal) return;
    apiFetch(`/api/players?limit=30&search=${encodeURIComponent(nomSearch)}&sort=rating_desc`)
      .then((res) => setNomCandidates(res.players || []))
      .catch(() => {});
  }, [nominateModal, nomSearch]);

  const myTeam = useMemo(() => {
    if (!user || !state?.teams) return null;
    return state.teams.find((t) => t.owner_id === user.id) || null;
  }, [user, state]);

  const isHost = Boolean(user?.role === 'admin' && state?.room?.host_id === user.id);
  const currentLot = state?.currentLot;
  const room = state?.room;

  const minNextBid = useMemo(() => {
    if (!currentLot || !room) return 0;
    if (currentLot.current_bid === null) return Number(currentLot.base_price);
    return Math.round((Number(currentLot.current_bid) + Number(room.bid_increment)) * 100) / 100;
  }, [currentLot, room]);

  const placeBid = async (amount) => {
    if (!myTeam) return;
    setError('');
    setBusy(true);
    try {
      const socket = getSocket();
      if (socket.connected) {
        await new Promise((resolve, reject) => {
          socket.emit('auction:place_bid', { roomId, teamId: myTeam.id, amount }, (ack) => {
            if (ack?.error) reject(new Error(ack.error));
            else resolve(ack);
          });
        });
      } else {
        await apiFetch(`/api/rooms/${roomId}/bid`, {
          method: 'POST',
          body: JSON.stringify({ teamId: myTeam.id, amount }),
        });
      }
      setCustomBid('');
    } catch (e) {
      setError(e.message);
      toast.error(e.message);
      apiFetch(`/api/rooms/${roomId}`).then(applyServerState).catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  const passLot = async () => {
    if (!myTeam || !currentLot) return;
    setError('');
    setBusy(true);
    try {
      const socket = getSocket();
      if (socket.connected) {
        await new Promise((resolve, reject) => {
          socket.emit('auction:pass_lot', { roomId }, (ack) => {
            if (ack?.error) reject(new Error(ack.error));
            else resolve(ack);
          });
        });
      } else {
        const next = await apiFetch(`/api/rooms/${roomId}/pass-lot`, { method: 'POST' });
        applyServerState(next);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const hostAction = async (endpoint, body = null) => {
    setError('');
    setBusy(true);
    try {
      const next = await apiFetch(`/api/rooms/${roomId}/${endpoint}`, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      });
      applyServerState(next);
    } catch (e) {
      setError(e.message);
      toast.error(e.message);
      apiFetch(`/api/rooms/${roomId}`).then(applyServerState).catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMyAuto = async () => {
    setBusy(true);
    try {
      const next = await apiFetch(`/api/rooms/${roomId}/my-auto`, {
        method: 'POST',
        body: JSON.stringify({ enabled: !myTeam?.is_auto_mode }),
      });
      applyServerState(next);
      toast.info(!myTeam?.is_auto_mode ? 'Auto Mode ON — AI will bid for your seat' : 'Auto Mode OFF — manual bidding restored');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSkipDeck = async () => {
    setBusy(true);
    try {
      const next = await apiFetch(`/api/rooms/${roomId}/skip-deck`, { method: 'POST' });
      applyServerState(next);
      toast.success('Remaining auction auto-drafted! Choose your Playing XI.');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleQuitMatch = async () => {
    setBusy(true);
    try {
      await apiFetch(`/api/rooms/${roomId}/quit`, { method: 'POST' });
      toast.info('Left auction room cleanly');
      navigate('/');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleNominateSubmit = async () => {
    if (nomSelected.length === 0) return;
    await hostAction('nominate', { playerIds: nomSelected });
    toast.success(`Added ${nomSelected.length} player(s)`);
    setNomSelected([]);
    setNominateModal(false);
  };

  if (!state) {
    return (
      <div className="max-w-[1460px] mx-auto px-4 sm:px-6 py-6">
        <PageWicketSkeleton label="Stepping onto the auction table..." cards={4} />
      </div>
    );
  }

  const timerPhase = currentLot
    ? room.timer_phase && ['waiting', 'final_call', 'bidding'].includes(room.timer_phase)
      ? room.timer_phase
      : currentLot.current_bid !== null
        ? 'bidding'
        : 'waiting'
    : 'idle';

  const timerTotalSec =
    timerPhase === 'waiting'
      ? WAIT_TOTAL_SEC
      : timerPhase === 'final_call'
        ? FINAL_CALL_TOTAL_SEC
        : Math.max(10, Number(room.bid_timer_seconds) || 15);

  const isHighestBidder = Boolean(myTeam && currentLot?.current_bidder_team_id === myTeam.id);
  const hasPassedLot = Boolean(myTeam && (state.passedTeamIds || []).includes(myTeam.id));
  const canBid = Boolean(
    myTeam &&
      currentLot &&
      room.status === 'live' &&
      !isHighestBidder &&
      myTeam.remaining_slots > 0 &&
      minNextBid <= myTeam.max_bid_allowed
  );

  const pendingLots = (state.lots || []).filter((l) => l.status === 'pending');
  const pendingLegendsLeft = pendingLots.filter((l) => l.is_legend).length;
  const visibleQueue = queueLegendsOnly ? pendingLots.filter((l) => l.is_legend) : pendingLots;
  const soldLots = (state.lots || []).filter((l) => l.status === 'sold');
  const unsoldLots = (state.lots || []).filter((l) => l.status === 'unsold');

  const currentLegend = currentLot ? isLegendPlayer(currentLot) : false;
  const currentRoleMeta = currentLot ? getRoleMeta(currentLot.primary_role) : null;

  const leftSeats = (state.teams || []).slice(0, 4);
  const rightSeats = (state.teams || []).slice(4, 8);
  const myOverseasCount = myTeam ? (myTeam.roster || []).filter((p) => p.country && p.country.toLowerCase() !== 'india').length : 0;
  const myIndianCount = myTeam ? (myTeam.roster || []).length - myOverseasCount : 0;
  const bidInc = Number(room.bid_increment);
  const canSkipDeck = state.teams.filter((t) => t.owner_id && t.owner_id !== user?.id && !t.is_auto_mode).length === 0;

  return (
    <div className="max-w-[1460px] mx-auto px-3 sm:px-5 py-4 space-y-4">
      {/* Top Broadcast Scoreboard Header */}
      <div className="comic-card-green relative overflow-hidden px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <img
          src="/assets/mcg-comic.webp"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
        />
        <div className="relative z-10 flex flex-wrap items-center gap-2.5">
          <span
            className={`px-3 py-1 rounded-full border-2 border-[#111827] text-xs font-display font-extrabold uppercase ${
              room.status === 'live' ? 'bg-[#B91C1C] text-[#FACC15]' : 'bg-[#FACC15] text-[#111827]'
            }`}
          >
            {room.status === 'live' ? '● LIVE' : room.status.toUpperCase()}
          </span>
          <h1 className="font-comic text-2xl sm:text-3xl text-[#FACC15] leading-none" style={{ textShadow: '2px 2px 0 #111827' }}>
            {room.name}
          </h1>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(room.room_code);
              toast.success(`Copied room code ${room.room_code}`);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#111827]/75 hover:bg-[#111827] text-emerald-100 border border-[#FACC15]/40 font-mono text-xs font-bold cursor-pointer"
            title="Click to copy invite code"
          >
            #{room.room_code} <Copy className="w-3 h-3 text-[#FACC15]" />
          </button>
          <span className="text-xs font-display font-bold text-emerald-100 uppercase">
            Round {room.round_number}
          </span>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-2 bg-[#111827]/75 border border-white/20 rounded-xl px-3 py-1.5 font-mono font-bold text-white">
            <span>Sold <span className="text-[#4ADE80]">{state.checklist.soldCount}</span></span>
            <span className="opacity-40">|</span>
            <span>Queue <span className="text-[#FACC15]">{state.checklist.pendingCount}</span></span>
            <span className="opacity-40">|</span>
            <span className="inline-flex items-center gap-1 text-[#FCA5A5]">
              <Crown className="w-3 h-3 text-[#FACC15]" /> {pendingLegendsLeft}
            </span>
          </div>

          <span
            className={`px-2.5 py-1.5 rounded-xl border-2 border-[#111827] font-bold ${
              connected ? 'bg-[#DCFCE7] text-[#166534]' : 'bg-[#FEE2E2] text-[#B91C1C]'
            }`}
          >
            {connected ? `${presence.viewerCount || 1} Online` : 'Syncing...'}
          </span>

          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            className="p-2 rounded-xl bg-white text-[#111827] border-2 border-[#111827] hover:bg-[#FEF9C3] cursor-pointer"
            title={soundOn ? 'Mute auction sounds' : 'Enable auction sounds'}
            aria-label="Toggle sound"
          >
            {soundOn ? <Volume2 className="w-4 h-4 text-[#166534]" /> : <VolumeX className="w-4 h-4 text-[#B91C1C]" />}
          </button>

          {myTeam && (
            <Link to={`/room/${roomId}/team/${myTeam.id}`} className="comic-btn-bat px-3 py-1.5 text-xs">
              My Squad ({myTeam.purchased_count}/{room.squad_size})
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-xl bg-[#FEE2E2] border-2 border-[#111827] text-[#991B1B] text-sm font-bold flex justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-xs underline cursor-pointer">Dismiss</button>
        </div>
      )}

      {/* CENTERPIECE: Interactive Oval Cricket Stadium Auction Table (8 Seats Surrounding Center Stage!) */}
      <section className="auction-stadium-arena relative overflow-hidden p-3 sm:p-5">
        {/* Subtle Lord's + MCG background panorama */}
        <div className="absolute inset-0 pointer-events-none opacity-20">
          <img src="/assets/lords-comic.webp" alt="" aria-hidden="true" className="w-full h-full object-cover" />
        </div>
        {/* Crisp dashed 30-yard oval boundary line */}
        <div
          className="hidden lg:block absolute inset-5 rounded-[48%] border-2 border-dashed border-white/25 pointer-events-none"
          aria-hidden="true"
        />

        {/* SOLD / UNSOLD Centered Pop-Up Collectible Card Modal */}
        {banner && (
          <div
            key={`banner-${banner.lotId}-${banner.outcome}`}
            onClick={() => setBanner(null)}
            className="fixed inset-0 z-50 bg-[#111827]/72 backdrop-blur-[2px] flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`comic-animate-stamp relative w-full max-w-md overflow-hidden rounded-3xl border-[4px] border-[#111827] shadow-[10px_10px_0_#111827] ${
                banner.outcome === 'sold' ? 'bg-[#FFFBEB]' : 'bg-white'
              }`}
            >
              {/* Top Stadium Banner Strip */}
              <div
                className="relative px-5 py-3.5 border-b-[3px] border-[#111827] flex items-center justify-between text-white"
                style={{
                  backgroundColor:
                    banner.outcome === 'sold' ? (banner.winningTeamColor || '#166534') : '#374151',
                }}
              >
                <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#111827]/80 font-comic text-sm tracking-wider uppercase text-[#FACC15] border border-white/30">
                  <Gavel className="w-3.5 h-3.5" />
                  {banner.outcome === 'sold' ? 'HAMMER FALLS!' : 'PASSED UNSOLD'}
                </span>
                <button
                  type="button"
                  onClick={() => setBanner(null)}
                  className="p-1 rounded-lg bg-[#111827]/60 hover:bg-[#111827] text-white cursor-pointer"
                  aria-label="Close popup"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Player Card + Stamp + Winning Team */}
              <div className="p-6 text-center space-y-4">
                <div className="relative inline-block">
                  <div
                    className={`p-1.5 rounded-2xl border-[3px] border-[#111827] shadow-[4px_4px_0_#111827] ${
                      banner.isLegend ? 'bg-[#FACC15]' : 'bg-[#DCFCE7]'
                    }`}
                  >
                    <PlayerAvatar
                      player={{
                        name: banner.playerName,
                        image_url: banner.playerImage,
                        primary_role: banner.primaryRole,
                        is_legend: banner.isLegend,
                        calculated_rating: banner.calculatedRating,
                      }}
                      size="xl"
                      eager
                    />
                  </div>
                  <span
                    className={`absolute -bottom-2 -right-5 -rotate-6 px-4 py-1 rounded-xl border-[3px] border-[#111827] shadow-[3px_3px_0_#111827] font-comic text-2xl tracking-widest uppercase ${
                      banner.outcome === 'sold'
                        ? 'bg-[#B91C1C] text-[#FACC15]'
                        : 'bg-[#E5E7EB] text-[#111827]'
                    }`}
                  >
                    {banner.outcome === 'sold' ? 'SOLD!' : 'UNSOLD'}
                  </span>
                </div>

                <div className="space-y-1.5 pt-2">
                  <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs">
                    {banner.country && (
                      <span className="px-2 py-0.5 rounded-md bg-white border border-[#111827] font-bold">
                        {getCountryFlag(banner.country)} {banner.country}
                      </span>
                    )}
                    {banner.primaryRole && (
                      <span className="px-2 py-0.5 rounded-md bg-[#DCFCE7] border border-[#111827] font-bold text-[#166534]">
                        {banner.primaryRole}
                      </span>
                    )}
                    {banner.isLegend && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#B91C1C] text-[#FACC15] border border-[#111827] font-extrabold uppercase">
                        <Crown className="w-3 h-3" /> Legend
                      </span>
                    )}
                  </div>
                  <h2 className="font-comic text-4xl sm:text-5xl text-[#111827] leading-none pt-1">
                    {banner.playerName}
                  </h2>
                  {banner.isLegend && banner.nickname && (
                    <div className="inline-block px-2.5 py-0.5 rounded-full bg-[#FEF08A] border border-[#111827] text-xs font-extrabold italic text-[#991B1B]">
                      “{banner.nickname}”
                    </div>
                  )}
                  {banner.calculatedRating !== null && banner.calculatedRating !== undefined && (
                    <div className="text-xs font-mono font-bold text-[#4B5563]">
                      OVR <span className="text-[#166534] font-extrabold">{banner.calculatedRating}</span>
                    </div>
                  )}
                </div>

                {banner.outcome === 'sold' ? (
                  <div className="rounded-2xl border-2 border-[#111827] bg-[#14532D] p-4 space-y-2 text-white">
                    <div className="text-[11px] font-display font-bold uppercase tracking-wider text-emerald-200">
                      Sold To Franchise
                    </div>
                    <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-xl bg-white text-[#111827] border-2 border-[#111827]">
                      <span
                        className="w-4 h-4 rounded-sm border border-[#111827] shrink-0"
                        style={{ backgroundColor: banner.winningTeamColor || '#166534' }}
                      />
                      <span className="font-display font-extrabold text-base">{banner.winningTeamName}</span>
                    </div>
                    <div className="font-mono text-4xl font-extrabold text-[#FACC15] pt-1">
                      {formatCr(banner.soldPrice)}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border-2 border-[#111827] bg-[#F3F4F6] p-3 text-xs font-semibold text-[#4B5563]">
                    No franchise placed a bid. Player moves to the unsold pool.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-center">
          {/* Left Wing: 4 Franchise Podium Seats */}
          <div className="lg:col-span-3 grid grid-cols-2 lg:grid-cols-1 gap-2.5 order-2 lg:order-1">
            {leftSeats.map((t) => (
              <FranchiseSeat
                key={t.id}
                team={t}
                isLeading={currentLot?.current_bidder_team_id === t.id}
                isPassed={(state.passedTeamIds || []).includes(t.id)}
                isMine={Boolean(myTeam && t.id === myTeam.id)}
                squadSize={room.squad_size}
                onInspect={setInspectedTeam}
              />
            ))}
          </div>

          {/* Center Podium: Hero Player Card + 3-Phase Clock + Live Gavel Bidding Block */}
          <div className="lg:col-span-6 order-1 lg:order-2">
            {currentLot ? (
              <div
                key={currentLot.id}
                className={`comic-animate-in relative overflow-hidden rounded-2xl border-[3px] border-[#111827] shadow-[6px_6px_0_#111827] ${
                  currentLegend ? 'bg-[#FFFBEB]' : 'bg-white'
                }`}
              >
                {/* Header Strip: Player Lot + 3-Phase Bid-Triggered Broadcast Clock */}
                <div
                  className={`relative px-4 py-3 border-b-2 border-[#111827] flex flex-wrap items-center justify-between gap-3 ${
                    currentLegend ? 'bg-[#7F1D1D]' : 'bg-[#14532D]'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#111827]/80 text-white font-display font-bold text-[11px] uppercase border border-white/25">
                        Lot #{currentLot.auction_order} · R{currentLot.round_number}
                      </span>
                      {currentLegend && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FACC15] text-[#111827] border-2 border-[#111827] font-comic text-xs tracking-wider uppercase">
                          <Crown className="w-3.5 h-3.5 text-[#B91C1C]" /> All-Time Legend
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-emerald-100 font-semibold">
                      {currentLot.auction_order % 2 === 1 ? 'Melbourne Mega Oval' : 'London Pavilion Table'}
                    </div>
                  </div>

                  <AuctionTimerDial
                    phase={timerPhase}
                    remainingSec={remainingSec}
                    totalSec={timerTotalSec}
                    paused={room.status === 'paused'}
                  />
                </div>

                <div className="p-4 sm:p-5 space-y-4">
                  {/* Player Profile Row */}
                  <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left">
                    <div className={`p-1 rounded-2xl border-2 border-[#111827] ${currentLegend ? 'bg-[#FACC15]' : 'bg-[#DCFCE7]'}`}>
                      <PlayerAvatar player={currentLot} size="xl" eager />
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 text-xs">
                        <span className="px-2 py-0.5 rounded-md bg-[#F4FBF7] border border-[#111827] font-bold text-[#111827]">
                          {getCountryFlag(currentLot.country)} {currentLot.country}
                        </span>
                        {currentRoleMeta && (
                          <span className={`px-2 py-0.5 rounded-md border font-bold ${currentRoleMeta.badgeClass}`}>
                            {currentLot.primary_role}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md bg-white border border-[#111827]/40 text-[#374151] font-semibold">
                          {currentLot.career_start || '?'}–{currentLot.career_end || '?'}
                        </span>
                      </div>

                      <h2 className="font-comic text-4xl sm:text-5xl text-[#111827] leading-[0.95] pt-0.5">
                        {currentLot.name}
                      </h2>
                      {currentLegend && currentLot.nickname && (
                        <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF08A] border border-[#111827] text-xs font-extrabold italic text-[#991B1B]">
                          “{currentLot.nickname}”
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 pt-1">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#166534] border-2 border-[#111827] text-white">
                          <span className="text-[10px] font-display uppercase text-emerald-200">Career OVR</span>
                          <span className="font-mono text-base font-extrabold text-[#FACC15]">
                            {currentLot.calculated_rating ?? 'N/A'}
                          </span>
                        </div>
                        <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FEF9C3] border-2 border-[#111827] text-xs font-mono font-bold text-[#B91C1C]">
                          Base {formatCr(currentLot.base_price)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Highest Bid Podium */}
                  <div className="auction-pitch-strip rounded-2xl border-2 border-[#111827] bg-[#14532D] p-3.5 text-center space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-100 font-display uppercase font-bold">
                      <span>{currentLot.current_bid !== null ? 'Current Highest Bid' : 'Opening Base Price'}</span>
                      <span className="font-mono text-[#FACC15]">Step +{formatCr(bidInc)}</span>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <div
                        key={`bid-${currentLot.current_bid ?? currentLot.base_price}`}
                        className="font-mono text-4xl sm:text-5xl font-extrabold text-[#FACC15] comic-animate-bid tabular-nums"
                      >
                        {formatCr(currentLot.current_bid ?? currentLot.base_price)}
                      </div>
                      {currentLot.current_bidder_team_id && (
                        <div className="paddle-up inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white text-[#111827] border-2 border-[#111827] shadow-[2px_2px_0_#111827]">
                          <span
                            className="w-3 h-3 rounded-sm border border-[#111827]"
                            style={{ backgroundColor: currentLot.current_bidder_color }}
                          />
                          <div className="text-left leading-none">
                            <div className="text-[9px] font-bold uppercase text-[#B91C1C]">Leading Paddle</div>
                            <div className="text-xs font-display font-extrabold">{currentLot.current_bidder_name}</div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Mini Live Bid Tape (last 3 bids) */}
                    {(currentLot.bids || []).length > 0 ? (
                      <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                        {(currentLot.bids || []).slice(0, 4).map((b, idx) => (
                          <span
                            key={b.id}
                            className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold border border-[#111827] ${
                              idx === 0 ? 'bg-[#FACC15] text-[#111827]' : 'bg-[#111827]/60 text-emerald-100'
                            }`}
                          >
                            {b.short_name} {formatCr(b.bid_amount)}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-emerald-100/90 font-medium">
                        {timerPhase === 'waiting'
                          ? 'No opening bid yet — be the first franchise to raise the paddle!'
                          : 'Final Call! Raise your paddle now or this player leaves unsold.'}
                      </div>
                    )}
                  </div>

                  {/* Crisp Format Scoreboard Tiles */}
                  {(currentLot.stats || []).length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(currentLot.stats || []).slice(0, 4).map((s) => (
                        <div
                          key={`${s.format}-${s.competition}`}
                          className="rounded-xl bg-[#F4FBF7] border-2 border-[#111827]/80 px-2.5 py-2 text-xs"
                        >
                          <div className="flex items-center justify-between border-b border-[#111827]/15 pb-1 mb-1">
                            <span className="font-display font-extrabold text-[#166534] text-[10px] uppercase">{s.format}</span>
                            <span className="font-mono text-[10px] font-bold text-[#4B5563]">{formatNum(s.matches)}M</span>
                          </div>
                          <div className="grid grid-cols-2 gap-x-1 gap-y-0.5 font-mono text-[11px]">
                            <span className="text-[#4B5563]">Runs</span>
                            <span className="text-right font-bold text-[#111827]">{formatNum(s.runs)}</span>
                            <span className="text-[#4B5563]">Avg/SR</span>
                            <span className="text-right font-bold text-[#111827]">
                              {s.batting_average ?? '-'} / {s.strike_rate ? Math.round(s.strike_rate) : '-'}
                            </span>
                            <span className="text-[#4B5563]">Wkts</span>
                            <span className="text-right font-bold text-[#B91C1C]">
                              {formatNum(s.wickets)}{s.economy ? ` (${Number(s.economy).toFixed(1)})` : ''}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="comic-card p-8 text-center space-y-4">
                {room.auto_advance && room.status === 'live' && state.checklist.pendingCount > 0 ? (
                  <WicketLoader label="Next cricketer walking to the crease..." />
                ) : (
                  <>
                    <Gavel className="w-10 h-10 text-[#166534] mx-auto" />
                    <h2 className="font-comic text-4xl text-[#111827]">
                      {state.checklist.pendingCount > 0 ? 'NEXT PLAYER READY' : 'AUCTION COMPLETE!'}
                    </h2>
                    <p className="text-sm text-[#4B5563] max-w-md mx-auto">
                      {state.checklist.pendingCount > 0
                        ? `${state.checklist.pendingCount} players remaining in queue.`
                        : state.checklist.canFinalize
                          ? 'All 8 franchises completed their squads. Advancing to Playing XI!'
                          : `${state.checklist.totalSlotsRemaining} squad slots remain open.`}
                    </p>
                    {isHost && state.checklist.pendingCount > 0 && (!room.auto_advance || room.status === 'paused') && (
                      <button
                        onClick={() => hostAction('next-lot')}
                        disabled={busy}
                        className="comic-btn-wickets px-6 py-3 text-sm inline-flex cursor-pointer"
                      >
                        <SkipForward className="w-4 h-4" /> Introduce Next Player
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right Wing: 4 Franchise Podium Seats */}
          <div className="lg:col-span-3 grid grid-cols-2 lg:grid-cols-1 gap-2.5 order-3">
            {rightSeats.map((t) => (
              <FranchiseSeat
                key={t.id}
                team={t}
                isLeading={currentLot?.current_bidder_team_id === t.id}
                isPassed={(state.passedTeamIds || []).includes(t.id)}
                isMine={Boolean(myTeam && t.id === myTeam.id)}
                squadSize={room.squad_size}
                onInspect={setInspectedTeam}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Bottom Interactive Section: Player Paddle Desk (Left 8) + Locker Chat & Queue (Right 4) */}
      <div className="grid lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 space-y-4">
          {/* Tactile Bidding Paddle Console */}
          {myTeam && (
            <div className="comic-card-turf p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#111827]/15 pb-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-9 h-9 rounded-xl border-2 border-[#111827] text-white font-display font-extrabold text-xs flex items-center justify-center"
                    style={{ backgroundColor: myTeam.color }}
                  >
                    {myTeam.short_name}
                  </div>
                  <div>
                    <div className="font-comic text-2xl text-[#111827] leading-none">{myTeam.team_name}</div>
                    <div className="text-[11px] font-semibold text-[#4B5563] mt-0.5 flex flex-wrap gap-2">
                      <span>Purse <strong className="font-mono text-[#166534]">{formatCr(myTeam.remaining_purse)}</strong></span>
                      <span>· Max Bid <strong className="font-mono text-[#B91C1C]">{formatCr(myTeam.max_bid_allowed)}</strong></span>
                      <span>· IND {myIndianCount} / OS {myOverseasCount}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleToggleMyAuto}
                    disabled={busy}
                    className={`px-3 py-1.5 text-[11px] cursor-pointer ${
                      myTeam.is_auto_mode ? 'comic-btn-bat' : 'comic-btn-crease'
                    }`}
                  >
                    <Bot className="w-3.5 h-3.5" /> Auto: {myTeam.is_auto_mode ? 'ON' : 'OFF'}
                  </button>
                  {canSkipDeck && (
                    <button
                      onClick={handleSkipDeck}
                      disabled={busy}
                      className="comic-btn-bat px-3 py-1.5 text-[11px] cursor-pointer"
                      title="Auto-draft remaining slots and advance straight to Playing XI"
                    >
                      <FastForward className="w-3.5 h-3.5" /> Skip Deck → XI
                    </button>
                  )}
                  <button
                    onClick={handleQuitMatch}
                    disabled={busy}
                    className="comic-btn-crease px-3 py-1.5 text-[11px] text-[#B91C1C] cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Quit
                  </button>
                </div>
              </div>

              {currentLot ? (
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={() => placeBid(minNextBid)}
                    disabled={busy || !canBid}
                    className="comic-btn-ball px-6 py-3 text-sm sm:text-base cursor-pointer"
                  >
                    <Gavel className="w-4 h-4" />
                    {isHighestBidder
                      ? 'Your Paddle Is Up ✓'
                      : currentLot.current_bid === null
                        ? `Open Bid ${formatCr(minNextBid)}`
                        : `Raise to ${formatCr(minNextBid)}`}
                  </button>

                  <button
                    onClick={() => placeBid(minNextBid + bidInc)}
                    disabled={busy || !canBid || minNextBid + bidInc > myTeam.max_bid_allowed}
                    className="comic-btn-bat px-4 py-3 text-xs font-mono cursor-pointer"
                  >
                    +{formatCr(bidInc * 2)}
                  </button>

                  <button
                    onClick={() => placeBid(minNextBid + bidInc * 4)}
                    disabled={busy || !canBid || minNextBid + bidInc * 4 > myTeam.max_bid_allowed}
                    className="comic-btn-bat px-4 py-3 text-xs font-mono cursor-pointer"
                  >
                    +{formatCr(bidInc * 5)}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step={room.bid_increment}
                      min={minNextBid}
                      max={myTeam.max_bid_allowed}
                      value={customBid}
                      onChange={(e) => setCustomBid(e.target.value)}
                      placeholder="Custom Cr"
                      className="w-24 px-2.5 py-2.5 rounded-xl bg-white border-2 border-[#111827] text-xs font-mono font-bold"
                    />
                    <button
                      onClick={() => customBid && placeBid(Number(customBid))}
                      disabled={busy || !canBid || !customBid}
                      className="comic-btn-wickets px-3.5 py-2.5 text-xs cursor-pointer"
                    >
                      Bid
                    </button>
                  </div>

                  {!isHighestBidder && room.status === 'live' && (
                    <button
                      onClick={passLot}
                      disabled={busy || hasPassedLot}
                      className="comic-btn-crease px-4 py-3 text-xs cursor-pointer ml-auto"
                    >
                      <SkipForward className="w-3.5 h-3.5" /> {hasPassedLot ? 'Skipped ✓' : 'Pass / Skip Lot'}
                    </button>
                  )}
                </div>
              ) : (
                <div className="text-xs font-semibold text-[#4B5563]">
                  Waiting for next player to step onto the pitch...
                </div>
              )}
            </div>
          )}

          {/* Host Controls — Strictly Admin Account Only */}
          {isHost && (
            <div className="comic-card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <h3 className="font-comic text-2xl text-[#166534] flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-[#B91C1C]" /> HOST CONTROLS
                </h3>
                <div className="flex flex-wrap gap-2">
                  {!currentLot && state.checklist.pendingCount > 0 && !room.auto_advance && (
                    <button onClick={() => hostAction('next-lot')} disabled={busy} className="comic-btn-wickets px-3 py-1.5 text-xs cursor-pointer">
                      <SkipForward className="w-3.5 h-3.5" /> Next Player
                    </button>
                  )}
                  {currentLot && (
                    <button onClick={() => hostAction('resolve-lot')} disabled={busy} className="comic-btn-ball px-3 py-1.5 text-xs cursor-pointer">
                      <Gavel className="w-3.5 h-3.5" /> Hammer Now
                    </button>
                  )}
                  {room.status === 'live' ? (
                    <button onClick={() => hostAction('pause')} disabled={busy} className="comic-btn-crease px-3 py-1.5 text-xs cursor-pointer">
                      <Pause className="w-3.5 h-3.5" /> Pause
                    </button>
                  ) : room.status === 'paused' ? (
                    <button onClick={() => hostAction('resume')} disabled={busy} className="comic-btn-wickets px-3 py-1.5 text-xs cursor-pointer">
                      <Play className="w-3.5 h-3.5" /> Resume
                    </button>
                  ) : null}
                  {!currentLot && state.checklist.unsoldCount > 0 && (
                    <button onClick={() => hostAction('round2')} disabled={busy} className="comic-btn-crease px-3 py-1.5 text-xs cursor-pointer">
                      <RefreshCw className="w-3.5 h-3.5" /> Unsold ({state.checklist.unsoldCount})
                    </button>
                  )}
                  {!currentLot && !state.checklist.allSlotsFilled && (
                    <button onClick={() => setNominateModal(true)} className="comic-btn-crease px-3 py-1.5 text-xs cursor-pointer">
                      <Plus className="w-3.5 h-3.5" /> Nominate
                    </button>
                  )}
                  <button
                    onClick={() => hostAction('auto-advance', { enabled: !room.auto_advance })}
                    disabled={busy}
                    className={`px-3 py-1.5 text-xs cursor-pointer ${room.auto_advance ? 'comic-btn-bat' : 'comic-btn-crease'}`}
                  >
                    Auto-Next: {room.auto_advance ? 'ON' : 'OFF'}
                  </button>
                  <button
                    onClick={() => hostAction('finalize')}
                    disabled={busy || !state.checklist.canFinalize}
                    className={`px-3.5 py-1.5 text-xs cursor-pointer ${
                      state.checklist.canFinalize ? 'comic-btn-ball' : 'comic-btn-bat'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Finalize → XI
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-4 pt-2 border-t border-[#111827]/10 text-xs text-[#374151] font-semibold">
                <span className="inline-flex items-center gap-1">
                  {state.checklist.allSlotsFilled ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#166534]" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 text-[#B91C1C]" />
                  )}
                  Squads Full: {state.teams.filter((t) => t.purchased_count === room.squad_size).length}/8
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" /> Open Slots: {state.checklist.totalSlotsRemaining}
                </span>
                <span>Pending: {state.checklist.pendingCount} · Unsold: {state.checklist.unsoldCount}</span>
              </div>
            </div>
          )}
        </div>

        {/* Right 4 Cols: Compact Room Locker Chat / Bids / Queue / Sold / Out */}
        <div className="lg:col-span-4 space-y-3">
          <div className="comic-card p-1.5 grid grid-cols-5 gap-1 text-[11px]">
            {[
              ['chat', unreadChat > 0 ? `Chat (${unreadChat})` : 'Chat'],
              ['bids', 'Bids'],
              ['queue', `Q (${pendingLots.length})`],
              ['sold', `Sold (${soldLots.length})`],
              ['unsold', `Out (${unsoldLots.length})`],
            ].map(([k, label]) => (
              <button
                key={k}
                onClick={() => {
                  setRightTab(k);
                  if (k === 'chat') setUnreadChat(0);
                }}
                className={`py-1.5 rounded-lg font-display font-bold cursor-pointer ${
                  rightTab === k ? 'bg-[#166534] text-[#FACC15]' : 'text-[#374151] hover:bg-[#ECFDF5]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {rightTab === 'chat' ? (
            <RoomChat
              roomId={roomId}
              initialMessages={state.messages || []}
              onlineCount={presence.viewerCount || 1}
              compact
            />
          ) : (
            <div className="comic-card p-3 max-h-80 overflow-y-auto space-y-2 text-xs">
              {rightTab === 'queue' && (
                <div className="flex items-center justify-between pb-1.5 border-b border-[#111827]/10">
                  <span className="text-[11px] font-bold text-[#374151]">Upcoming Deck ({visibleQueue.length})</span>
                  <button
                    onClick={() => setQueueLegendsOnly((v) => !v)}
                    className={`px-2 py-0.5 rounded-full border border-[#111827] text-[10px] font-bold cursor-pointer inline-flex items-center gap-1 ${
                      queueLegendsOnly ? 'bg-[#B91C1C] text-[#FACC15]' : 'bg-[#FEF9C3] text-[#111827]'
                    }`}
                  >
                    <Crown className="w-2.5 h-2.5" /> Legends ({pendingLegendsLeft})
                  </button>
                </div>
              )}

              {rightTab === 'bids' &&
                ((currentLot?.bids || []).length === 0 ? (
                  <p className="text-[#4B5563] py-6 text-center">No bids on current lot yet.</p>
                ) : (
                  currentLot.bids.map((b) => (
                    <div key={b.id} className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-[#ECFDF5] border border-[#111827]/20">
                      <span className="font-bold text-[#111827]">{b.team_name}</span>
                      <span className="font-mono font-bold text-[#B91C1C]">{formatCr(b.bid_amount)}</span>
                    </div>
                  ))
                ))}

              {rightTab === 'queue' &&
                visibleQueue.slice(0, 45).map((l) => (
                  <div
                    key={l.id}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border ${
                      l.is_legend ? 'bg-[#FEF9C3] border-[#111827]' : 'bg-[#F4FBF7] border-[#111827]/15'
                    }`}
                  >
                    <span className="text-[#111827] truncate flex items-center gap-1">
                      {l.is_legend && <Crown className="w-3 h-3 text-[#B91C1C] shrink-0" />}
                      #{l.auction_order} {l.name} <span className="text-[#4B5563]">({l.primary_role})</span>
                    </span>
                    <span className="font-mono font-bold text-[#166534] shrink-0">{formatCr(l.base_price)}</span>
                  </div>
                ))}

              {rightTab === 'sold' &&
                soldLots.map((l) => (
                  <div key={l.id} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#FEF9C3] border border-[#111827]/20">
                    <span className="text-[#111827] truncate flex items-center gap-1">
                      {l.is_legend && <Crown className="w-3 h-3 text-[#B91C1C] shrink-0" />}
                      {l.name} → <strong className="text-[#166534]">{l.winning_team_short}</strong>
                    </span>
                    <span className="font-mono font-bold text-[#B91C1C] shrink-0">{formatCr(l.sold_price)}</span>
                  </div>
                ))}

              {rightTab === 'unsold' &&
                unsoldLots.map((l) => (
                  <div key={l.id} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#F4FBF7] border border-[#111827]/15">
                    <span className="text-[#4B5563] truncate">{l.name}</span>
                    <span className="font-mono text-[#6B7280]">{formatCr(l.base_price)}</span>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>

      {/* Franchise Dugout Quick-Peek Modal (Click any of the 8 seats around the oval!) */}
      {inspectedTeam && (
        <div
          className="fixed inset-0 z-50 bg-[#111827]/75 flex items-center justify-center p-4"
          onClick={() => setInspectedTeam(null)}
        >
          <div
            className="comic-card w-full max-w-lg p-5 space-y-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className="w-11 h-11 rounded-xl border-2 border-[#111827] text-white font-display font-extrabold flex items-center justify-center"
                  style={{ backgroundColor: inspectedTeam.color }}
                >
                  {inspectedTeam.short_name}
                </div>
                <div>
                  <h3 className="font-comic text-3xl text-[#111827] leading-none">{inspectedTeam.team_name}</h3>
                  <div className="text-xs font-semibold text-[#4B5563]">
                    {inspectedTeam.owner_display_name} · Purse{' '}
                    <span className="font-mono text-[#166534] font-bold">{formatCr(inspectedTeam.remaining_purse)}</span>
                  </div>
                </div>
              </div>
              <button onClick={() => setInspectedTeam(null)} className="comic-btn-crease p-1.5 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              {(inspectedTeam.roster || []).length === 0 ? (
                <p className="text-xs text-[#4B5563] text-center py-6">No players bought yet.</p>
              ) : (
                inspectedTeam.roster.map((p) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl border border-[#111827]/30 text-xs ${
                      isLegendPlayer(p) ? 'bg-[#FEF9C3]' : 'bg-[#F4FBF7]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span>{getCountryFlag(p.country)}</span>
                      <span className="font-bold text-[#111827] truncate">{p.name}</span>
                      {isLegendPlayer(p) && <Crown className="w-3 h-3 text-[#B91C1C] shrink-0" />}
                      <span className="text-[#4B5563] text-[10px]">({p.primary_role})</span>
                    </div>
                    <span className="font-mono font-bold text-[#166534] shrink-0">{formatCr(p.purchase_price)}</span>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#111827]/15">
              <Link
                to={`/room/${roomId}/team/${inspectedTeam.id}`}
                className="comic-btn-wickets px-4 py-2 text-xs"
              >
                Open Full Squad →
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Nominate Extra Players Modal (Admin Host Only) */}
      {nominateModal && (
        <div className="fixed inset-0 z-50 bg-[#111827]/75 flex items-center justify-center p-4">
          <div className="comic-card w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-comic text-2xl text-[#166534]">NOMINATE PLAYERS</h3>
              <button onClick={() => setNominateModal(false)} className="comic-btn-crease p-1.5 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-[#4B5563] absolute left-3 top-2.5" />
              <input
                value={nomSearch}
                onChange={(e) => setNomSearch(e.target.value)}
                placeholder="Search player database..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border-2 border-[#111827] text-xs"
              />
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-[#111827]/10 rounded-xl border-2 border-[#111827] bg-white">
              {nomCandidates.map((p) => {
                const picked = nomSelected.includes(p.id);
                const alreadyInPool = state.lots.some((l) => l.player_id === p.id);
                return (
                  <div
                    key={p.id}
                    onClick={() => {
                      if (alreadyInPool) return;
                      setNomSelected((prev) =>
                        prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                      );
                    }}
                    className={`px-3 py-2 flex items-center justify-between text-xs ${
                      alreadyInPool ? 'opacity-40 cursor-not-allowed' : 'hover:bg-[#ECFDF5] cursor-pointer'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-[#111827] flex items-center gap-1">
                        {p.is_legend && <Crown className="w-3 h-3 text-[#B91C1C]" />}
                        {p.name}
                      </div>
                      <div className="text-[11px] text-[#4B5563]">
                        {getCountryFlag(p.country)} {p.country} · {p.primary_role} · Rtg {p.calculated_rating ?? 'N/A'}
                      </div>
                    </div>
                    <span className="text-[11px] text-[#B91C1C] font-bold font-mono">
                      {alreadyInPool ? 'In Pool' : picked ? 'Selected ✓' : formatCr(p.base_price)}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setNominateModal(false)} className="comic-btn-crease px-4 py-2 text-xs cursor-pointer">
                Cancel
              </button>
              <button
                onClick={handleNominateSubmit}
                disabled={busy || nomSelected.length === 0}
                className="comic-btn-ball px-4 py-2 text-xs cursor-pointer"
              >
                Add ({nomSelected.length})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
