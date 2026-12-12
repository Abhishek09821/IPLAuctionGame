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
} from 'lucide-react';
import { apiFetch, formatCr, formatNum } from '../api';
import { getSocket } from '../socket';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import PlayerAvatar from '../components/PlayerAvatar';
import RoomChat from '../components/RoomChat';
import WicketLoader from '../components/WicketLoader';
import { PageWicketSkeleton } from '../components/Skeleton';
import { getCountryFlag, getRoleMeta, isLegendPlayer } from '../utils/playerMeta';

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
  const rightTabRef = useRef(rightTab);
  rightTabRef.current = rightTab;
  const stateRef = useRef(state);
  stateRef.current = state;
  const clockOffsetRef = useRef(clockOffsetMs);
  clockOffsetRef.current = clockOffsetMs;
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
    const onResolved = (payload) => {
      setBanner(payload);
      setTimeout(() => setBanner(null), 4600);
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
    socket.on('auction:lot_resolved', onResolved);
    socket.on('room:presence', onPresence);
    socket.on('room:chat_message', onChat);
    join();

    // Lightweight sync watchdog: only polls if transitioning between auto-lots or timer expired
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
      toast.info(!myTeam?.is_auto_mode ? 'Auto Mode ON — AI will bid for your team' : 'Auto Mode OFF — manual bidding restored');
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
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6">
        <PageWicketSkeleton label="Stepping onto the auction floor..." cards={3} />
      </div>
    );
  }

  const timerPct =
    room.bid_timer_seconds > 0
      ? Math.min(100, Math.round((remainingSec / room.bid_timer_seconds) * 100))
      : 0;
  const isUrgent = Boolean(currentLot && room.status === 'live' && remainingSec <= 5);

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
  const soldLots = (state.lots || []).filter((l) => l.status === 'sold');
  const unsoldLots = (state.lots || []).filter((l) => l.status === 'unsold');

  const currentLegend = currentLot ? isLegendPlayer(currentLot) : false;
  const currentRoleMeta = currentLot ? getRoleMeta(currentLot.primary_role) : null;

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-5 space-y-4">
      {/* Top Broadcast Bar */}
      <div className="comic-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`px-3 py-1 rounded-full border-2 border-[#111827] text-xs font-display font-bold uppercase ${
              room.status === 'live' ? 'bg-[#B91C1C] text-white' : 'bg-[#FACC15] text-[#111827]'
            }`}
          >
            {room.status === 'live' ? '● LIVE' : room.status.toUpperCase()}
          </span>
          <div>
            <span className="font-comic text-2xl text-[#111827]">{room.name}</span>
            <span className="ml-2.5 text-xs font-mono font-bold text-[#4B5563]">
              #{room.room_code} · Round {room.round_number}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span
            className={
              connected
                ? 'px-2.5 py-1 rounded-full bg-[#DCFCE7] border border-[#111827] text-[#166534] font-bold'
                : 'px-2.5 py-1 rounded-full bg-[#FEE2E2] border border-[#111827] text-[#B91C1C] font-bold'
            }
          >
            {connected ? `${presence.viewerCount || 1} Online · Synced` : 'Reconnecting...'}
          </span>
          <span className="font-mono font-bold text-[#374151]">
            Sold <span className="text-[#166534]">{state.checklist.soldCount}</span> · Queue{' '}
            <span className="text-[#B91C1C]">{state.checklist.pendingCount}</span>
          </span>
          {myTeam && (
            <Link to={`/room/${roomId}/team/${myTeam.id}`} className="comic-btn-gold px-3 py-1.5 text-xs">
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

      {/* SOLD / UNSOLD Comic Stamp Banner */}
      {banner && (
        <div
          key={`banner-${banner.lotId}-${banner.outcome}`}
          className={`comic-animate-stamp p-4 flex items-center justify-between gap-4 ${
            banner.outcome === 'sold' ? 'comic-card-gold' : 'comic-card'
          }`}
        >
          <div className="flex items-center gap-3">
            <span
              className={`px-3 py-1 rounded-lg border-2 border-[#111827] font-comic text-xl tracking-wider ${
                banner.outcome === 'sold' ? 'bg-[#B91C1C] text-[#FACC15]' : 'bg-[#E5E7EB] text-[#111827]'
              }`}
            >
              {banner.outcome === 'sold' ? 'SOLD!' : 'UNSOLD'}
            </span>
            <div>
              <div className="font-display font-extrabold text-lg sm:text-xl text-[#111827]">
                {banner.outcome === 'sold'
                  ? `${banner.playerName} → ${banner.winningTeamName}`
                  : `${banner.playerName} passed unsold`}
              </div>
              {banner.outcome === 'sold' && (
                <div className="text-xs font-mono font-bold text-[#166534]">
                  Hammer Price: {formatCr(banner.soldPrice)}
                </div>
              )}
            </div>
          </div>
          <button onClick={() => setBanner(null)} className="text-xs font-bold underline cursor-pointer">Close</button>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Left 8 Cols: Active Auction Stage + Host Controls */}
        <div className="lg:col-span-8 space-y-4">
          {currentLot ? (
            <div
              key={currentLot.id}
              className={`comic-animate-in relative overflow-hidden ${
                currentLegend ? 'comic-card-gold ring-4 ring-[#FACC15]/70' : 'comic-card'
              }`}
            >
              {/* Subtle Melbourne & Lord's Stadium Atmosphere Behind Stage */}
              <img
                src="/assets/lords-comic.webp"
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover opacity-[0.07] pointer-events-none select-none"
              />
              {/* Illustrated Stadium Header Strip */}
              <div
                className={`relative z-10 h-16 border-b-2 border-[#111827] px-5 flex items-center justify-between overflow-hidden ${
                  currentLegend ? 'bg-[#991B1B]' : 'bg-[#166534]'
                }`}
              >
                <img
                  src="/assets/mcg-comic.webp"
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover opacity-30 pointer-events-none"
                />
                <div className="relative z-10 flex items-center gap-2">
                  <span className="text-xs font-display font-bold uppercase text-white bg-[#111827]/85 px-3 py-1 rounded-full border border-[#FACC15]/50">
                    Lot #{currentLot.auction_order} · Round {currentLot.round_number}
                  </span>
                  {currentLegend && (
                    <span className="inline-flex items-center gap-1 text-xs font-comic tracking-wider uppercase text-[#111827] bg-[#FACC15] px-3 py-0.5 rounded-full border-2 border-[#111827]">
                      <Crown className="w-3.5 h-3.5 text-[#B91C1C]" /> ALL-TIME LEGEND CARD
                    </span>
                  )}
                  <span className="hidden sm:inline-block text-[11px] font-display font-bold uppercase text-[#FACC15] bg-[#111827]/75 px-2.5 py-1 rounded-full">
                    {currentLot.auction_order % 2 === 1 ? 'Melbourne Arena' : 'London Pavilion'}
                  </span>
                </div>
                <span
                  className={`relative z-10 font-mono text-lg font-extrabold px-3.5 py-0.5 rounded-lg border-2 border-[#111827] ${
                    isUrgent ? 'bg-[#B91C1C] text-[#FACC15]' : 'bg-[#FACC15] text-[#111827]'
                  }`}
                >
                  {room.status === 'paused' ? `PAUSED (${remainingSec}s)` : `${remainingSec}s`}
                </span>
              </div>

              <div className="relative z-10 p-5 sm:p-6 space-y-5">
                {/* Cricket Pitch Countdown Bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-display font-bold uppercase tracking-wider text-[#166534]">
                    <span>Stumps Crease</span>
                    <span>{isUrgent ? 'Final Over Call!' : 'Over Clock'}</span>
                    <span>Boundary</span>
                  </div>
                  <div className="h-3.5 w-full rounded-full bg-[#DCFCE7] border-2 border-[#111827] overflow-hidden">
                    <div
                      style={{ width: `${timerPct}%` }}
                      className={`h-full transition-all duration-200 ${
                        isUrgent ? 'bg-[#B91C1C]' : 'bg-[#166534]'
                      }`}
                    />
                  </div>
                </div>

                {/* Player Card & Bid Box */}
                <div className="grid md:grid-cols-12 gap-5 items-center">
                  <div className="md:col-span-7 flex items-start gap-4">
                    <PlayerAvatar player={currentLot} size="xl" eager />
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="px-2 py-0.5 rounded-md bg-white border-2 border-[#111827] font-bold">
                          {getCountryFlag(currentLot.country)} {currentLot.country}
                        </span>
                        {currentRoleMeta && (
                          <span className={`px-2 py-0.5 rounded-md border-2 font-bold ${currentRoleMeta.badgeClass}`}>
                            {currentLot.primary_role}
                          </span>
                        )}
                        {currentLegend && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#B91C1C] text-[#FACC15] border-2 border-[#111827] font-extrabold uppercase">
                            <Crown className="w-3 h-3" /> Legend
                          </span>
                        )}
                      </div>

                      <h2 className="font-comic text-4xl sm:text-5xl text-[#111827] leading-none pt-1">
                        {currentLot.name}
                      </h2>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-[#374151] font-semibold">
                        <span>
                          {currentLot.player_status} ({currentLot.career_start || '?'}–{currentLot.career_end || '?'})
                        </span>
                        <span>
                          Rating:{' '}
                          <strong className="px-2 py-0.5 rounded bg-[#166534] text-[#FACC15] font-mono">
                            {currentLot.calculated_rating ?? 'N/A'}
                          </strong>
                        </span>
                        <span>
                          Base: <strong className="text-[#B91C1C] font-mono">{formatCr(currentLot.base_price)}</strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Highest Bid Card */}
                  <div className="md:col-span-5 comic-card-green p-4 space-y-2 text-center">
                    <div className="text-[11px] uppercase tracking-wider text-emerald-100 font-bold">
                      {currentLot.current_bid !== null ? 'Current Highest Bid' : 'Opening Base Price'}
                    </div>
                    <div
                      key={`bid-${currentLot.current_bid ?? currentLot.base_price}`}
                      className="font-mono text-3xl sm:text-4xl font-extrabold text-[#FACC15] comic-animate-bid"
                    >
                      {formatCr(currentLot.current_bid ?? currentLot.base_price)}
                    </div>
                    {currentLot.current_bidder_team_id ? (
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-white text-[#111827] border-2 border-[#111827] text-xs font-bold">
                        <span
                          className="w-2.5 h-2.5 rounded-sm border border-[#111827]"
                          style={{ backgroundColor: currentLot.current_bidder_color }}
                        />
                        {currentLot.current_bidder_name} ({currentLot.current_bidder_short})
                      </div>
                    ) : (
                      <div className="text-xs text-emerald-100 font-medium">No bids yet — open the floor!</div>
                    )}
                    <div className="text-[11px] text-emerald-100 font-mono">
                      Step: {formatCr(room.bid_increment)} · Anti-snipe: +{room.anti_snipe_seconds}s
                    </div>
                  </div>
                </div>

                {/* Career Stats Table */}
                <div className="overflow-x-auto rounded-xl border-2 border-[#111827]">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#166534] text-[#FACC15] uppercase border-b-2 border-[#111827]">
                      <tr>
                        <th className="px-3 py-2">Format</th>
                        <th className="px-3 py-2">Mat</th>
                        <th className="px-3 py-2">Runs</th>
                        <th className="px-3 py-2">Bat Avg</th>
                        <th className="px-3 py-2">SR</th>
                        <th className="px-3 py-2">Wkts</th>
                        <th className="px-3 py-2">Bowl Avg</th>
                        <th className="px-3 py-2">Econ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#111827]/15 bg-white">
                      {(currentLot.stats || []).map((s) => (
                        <tr key={s.id}>
                          <td className="px-3 py-1.5 font-bold">{s.format}</td>
                          <td className="px-3 py-1.5 font-mono">{formatNum(s.matches)}</td>
                          <td className="px-3 py-1.5 font-mono">{formatNum(s.runs)}</td>
                          <td className="px-3 py-1.5 font-mono">{formatNum(s.batting_average, 2)}</td>
                          <td className="px-3 py-1.5 font-mono">{formatNum(s.strike_rate, 1)}</td>
                          <td className="px-3 py-1.5 font-mono">{formatNum(s.wickets)}</td>
                          <td className="px-3 py-1.5 font-mono">{formatNum(s.bowling_average, 2)}</td>
                          <td className="px-3 py-1.5 font-mono">{formatNum(s.economy, 2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Simple & Tactile Bidding Console */}
                {myTeam && (
                  <div className="rounded-xl border-2 border-[#111827] bg-[#ECFDF5] p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="text-xs space-y-0.5">
                      <div className="font-display font-bold text-[#111827] text-sm">
                        {myTeam.team_name} ({myTeam.short_name})
                      </div>
                      <div className="font-mono font-semibold text-[#374151]">
                        Purse: <strong className="text-[#166534]">{formatCr(myTeam.remaining_purse)}</strong> ·
                        Slots Left: <strong className="text-[#111827]">{myTeam.remaining_slots}</strong> · Max Bid:{' '}
                        <strong className="text-[#B91C1C]">{formatCr(myTeam.max_bid_allowed)}</strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        onClick={() => placeBid(minNextBid)}
                        disabled={busy || !canBid}
                        className="comic-btn-ball px-6 py-2.5 text-sm cursor-pointer"
                      >
                        <Gavel className="w-4 h-4" />
                        {isHighestBidder ? 'Leading Bid ✓' : `Bid ${formatCr(minNextBid)}`}
                      </button>
                      <button
                        onClick={() => placeBid(minNextBid + Number(room.bid_increment))}
                        disabled={busy || !canBid || minNextBid + Number(room.bid_increment) > myTeam.max_bid_allowed}
                        className="comic-btn-bat px-3.5 py-2.5 text-xs font-mono cursor-pointer"
                      >
                        +{formatCr(Number(room.bid_increment) * 2)}
                      </button>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          step={room.bid_increment}
                          min={minNextBid}
                          max={myTeam.max_bid_allowed}
                          value={customBid}
                          onChange={(e) => setCustomBid(e.target.value)}
                          placeholder="Custom"
                          className="w-20 px-2.5 py-2 rounded-xl bg-white border-2 border-[#111827] text-xs font-mono font-bold"
                        />
                        <button
                          onClick={() => customBid && placeBid(Number(customBid))}
                          disabled={busy || !canBid || !customBid}
                          className="comic-btn-wickets px-3 py-2 text-xs cursor-pointer"
                        >
                          Go
                        </button>
                      </div>
                      {!isHighestBidder && room.status === 'live' && (
                        <button
                          onClick={passLot}
                          disabled={busy || hasPassedLot}
                          className="comic-btn-crease px-3.5 py-2 text-xs cursor-pointer"
                        >
                          {hasPassedLot ? 'Passed ✓' : 'Pass'}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="comic-card relative overflow-hidden p-8 text-center space-y-4">
              <img
                src="/assets/mcg-comic.webp"
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover opacity-[0.09] pointer-events-none select-none"
              />
              <div className="relative z-10 space-y-4">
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
                          ? 'All 8 franchises have completed their squads. Head to Playing XI selection!'
                          : `${state.checklist.totalSlotsRemaining} squad slots remain open. Re-auction unsold players or nominate extras.`}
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
            </div>
          )}

          {/* Player Controls (Always visible to players — no Host/Admin controls exposed!) */}
          {myTeam && (
            <div className="comic-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h3 className="font-comic text-2xl text-[#166534]">PLAYER CONTROLS</h3>
                <p className="text-[11px] text-[#4B5563] font-semibold">
                  {myTeam.is_auto_mode
                    ? 'Auto Mode ON: Smart AI strategist is drafting for your franchise.'
                    : 'Manual Control: Bid, skip lots, toggle Auto Mode, or quit anytime.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {currentLot && !isHighestBidder && room.status === 'live' && (
                  <button
                    onClick={passLot}
                    disabled={busy || hasPassedLot}
                    className="comic-btn-crease px-3.5 py-2 text-xs cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" /> {hasPassedLot ? 'Skipped ✓' : 'Skip Lot'}
                  </button>
                )}
                <button
                  onClick={handleToggleMyAuto}
                  disabled={busy}
                  className={`px-3.5 py-2 text-xs cursor-pointer ${
                    myTeam.is_auto_mode ? 'comic-btn-bat' : 'comic-btn-wickets'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5" /> Auto Mode: {myTeam.is_auto_mode ? 'ON' : 'OFF'}
                </button>
                {state.teams.filter((t) => t.owner_id && t.owner_id !== user?.id && !t.is_auto_mode).length === 0 && (
                  <button
                    onClick={handleSkipDeck}
                    disabled={busy}
                    className="comic-btn-bat px-3.5 py-2 text-xs cursor-pointer"
                    title="Auto-draft remaining slots and advance straight to Playing XI"
                  >
                    <FastForward className="w-3.5 h-3.5" /> Skip Deck → XI
                  </button>
                )}
                <button
                  onClick={handleQuitMatch}
                  disabled={busy}
                  className="comic-btn-ball px-3.5 py-2 text-xs cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" /> Quit Game
                </button>
              </div>
            </div>
          )}

          {/* Host Controls — Strictly Admin Host Account Only */}
          {isHost && (
            <div className="comic-card p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <h3 className="font-comic text-2xl text-[#166534]">HOST CONTROLS</h3>
                <div className="flex flex-wrap gap-2">
                  {!currentLot && state.checklist.pendingCount > 0 && !room.auto_advance && (
                    <button onClick={() => hostAction('next-lot')} disabled={busy} className="comic-btn-wickets px-3.5 py-2 text-xs cursor-pointer">
                      <SkipForward className="w-3.5 h-3.5" /> Next Player
                    </button>
                  )}
                  {currentLot && (
                    <button onClick={() => hostAction('resolve-lot')} disabled={busy} className="comic-btn-ball px-3.5 py-2 text-xs cursor-pointer">
                      <Gavel className="w-3.5 h-3.5" /> Hammer Now
                    </button>
                  )}
                  {room.status === 'live' ? (
                    <button onClick={() => hostAction('pause')} disabled={busy} className="comic-btn-crease px-3.5 py-2 text-xs cursor-pointer">
                      <Pause className="w-3.5 h-3.5" /> Pause
                    </button>
                  ) : room.status === 'paused' ? (
                    <button onClick={() => hostAction('resume')} disabled={busy} className="comic-btn-wickets px-3.5 py-2 text-xs cursor-pointer">
                      <Play className="w-3.5 h-3.5" /> Resume
                    </button>
                  ) : null}
                  {!currentLot && state.checklist.unsoldCount > 0 && (
                    <button onClick={() => hostAction('round2')} disabled={busy} className="comic-btn-crease px-3.5 py-2 text-xs cursor-pointer">
                      <RefreshCw className="w-3.5 h-3.5" /> Unsold ({state.checklist.unsoldCount})
                    </button>
                  )}
                  {!currentLot && !state.checklist.allSlotsFilled && (
                    <button onClick={() => setNominateModal(true)} className="comic-btn-crease px-3.5 py-2 text-xs cursor-pointer">
                      <Plus className="w-3.5 h-3.5" /> Nominate
                    </button>
                  )}
                  <button
                    onClick={() => hostAction('auto-advance', { enabled: !room.auto_advance })}
                    disabled={busy}
                    className={`px-3 py-2 text-xs cursor-pointer ${room.auto_advance ? 'comic-btn-bat' : 'comic-btn-crease'}`}
                  >
                    Auto-Next: {room.auto_advance ? 'ON' : 'OFF'}
                  </button>
                  <button
                    onClick={() => hostAction('finalize')}
                    disabled={busy || !state.checklist.canFinalize}
                    className={`px-4 py-2 text-xs cursor-pointer ${
                      state.checklist.canFinalize ? 'comic-btn-ball' : 'comic-btn-bat'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Finalize → Playing XI
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-2 pt-2.5 border-t-2 border-[#111827]/10 text-xs text-[#374151] font-semibold">
                <div className="flex items-center gap-1.5">
                  {state.checklist.allSlotsFilled ? (
                    <CheckCircle2 className="w-4 h-4 text-[#166534] shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-[#B91C1C] shrink-0" />
                  )}
                  <span>
                    Squads Full: {state.teams.filter((t) => t.purchased_count === room.squad_size).length}/8
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Users className="w-4 h-4 shrink-0" />
                  <span>Open Slots: {state.checklist.totalSlotsRemaining}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Gavel className="w-4 h-4 shrink-0" />
                  <span>Pending: {state.checklist.pendingCount} · Unsold: {state.checklist.unsoldCount}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right 4 Cols: 8 Franchise Budgets + Room Chat / Bids / Queue */}
        <div className="lg:col-span-4 space-y-4">
          <div className="comic-card p-4 space-y-2.5">
            <h3 className="font-comic text-2xl text-[#111827]">8 FRANCHISE PURSES</h3>
            <div className="space-y-2">
              {state.teams.map((t) => {
                const isLeading = currentLot?.current_bidder_team_id === t.id;
                return (
                  <Link
                    key={t.id}
                    to={`/room/${roomId}/team/${t.id}`}
                    className={`block rounded-xl border-2 border-[#111827] p-2.5 transition-colors ${
                      isLeading ? 'bg-[#FEF08A]' : 'bg-[#F4FBF7] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-3 h-3 rounded-sm border border-[#111827] shrink-0" style={{ backgroundColor: t.color }} />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#111827] truncate flex items-center gap-1.5">
                            <span className="truncate">{t.team_name}</span>
                            {isLeading && (
                              <span className="text-[9px] bg-[#B91C1C] text-[#FACC15] px-1.5 py-0.5 rounded font-bold uppercase shrink-0">
                                Leading
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#4B5563] truncate">
                            {t.owner_display_name || 'Open'}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-xs font-extrabold text-[#166534]">
                          {formatCr(t.remaining_purse)}
                        </div>
                        <div className="text-[11px] font-mono text-[#4B5563]">
                          {t.purchased_count}/{room.squad_size}
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="comic-card p-2 grid grid-cols-5 gap-1 text-[11px]">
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
              <div className="comic-card p-3 max-h-64 overflow-y-auto space-y-1.5 text-xs">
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
                  pendingLots.slice(0, 40).map((l) => (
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
                      <span className="text-[#111827] truncate">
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
      </div>

      {/* Nominate Extra Players Modal */}
      {nominateModal && (
        <div className="fixed inset-0 z-50 bg-[#111827]/75 flex items-center justify-center p-4">
          <div className="comic-card w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-comic text-2xl text-[#166534]">NOMINATE PLAYERS</h3>
              <button onClick={() => setNominateModal(false)} className="comic-btn-white p-1.5 cursor-pointer">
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
                      <div className="font-bold text-[#111827]">{p.name}</div>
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
              <button onClick={() => setNominateModal(false)} className="comic-btn-white px-4 py-2 text-xs cursor-pointer">
                Cancel
              </button>
              <button
                onClick={handleNominateSubmit}
                disabled={nomSelected.length === 0 || busy}
                className="comic-btn-green px-4 py-2 text-xs cursor-pointer"
              >
                Add {nomSelected.length} Player(s)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
