import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import {
  Gavel,
  Pause,
  Play,
  SkipForward,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Plus,
  Users,
  Search,
  X,
  Crown,
} from 'lucide-react';
import { apiFetch, formatCr, formatNum } from '../api';
import { getSocket } from '../socket';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import PlayerAvatar from '../components/PlayerAvatar';
import { SkeletonBlock } from '../components/Skeleton';
import { getCountryFlag, getRoleMeta, isLegendRating } from '../utils/playerMeta';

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
  const [rightTab, setRightTab] = useState('bids');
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

    socket.on('connect', join);
    socket.on('disconnect', onDisconnect);
    socket.on('auction:state', onState);
    socket.on('auction:lot_resolved', onResolved);
    join();

    return () => {
      socket.off('connect', join);
      socket.off('disconnect', onDisconnect);
      socket.off('auction:state', onState);
      socket.off('auction:lot_resolved', onResolved);
      socket.emit('room:leave', { roomId });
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

  const isHost = Boolean(user && state?.room?.host_id === user.id);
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
    } finally {
      setBusy(false);
    }
  };

  const handleNominateSubmit = async () => {
    if (nomSelected.length === 0) return;
    await hostAction('nominate', { playerIds: nomSelected });
    toast.success(`Added ${nomSelected.length} player(s) to queue`);
    setNomSelected([]);
    setNominateModal(false);
  };

  if (!state) {
    return (
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 space-y-5">
        <SkeletonBlock className="h-16 w-full rounded-2xl" />
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8"><SkeletonBlock className="h-[460px] w-full rounded-2xl" /></div>
          <div className="lg:col-span-4"><SkeletonBlock className="h-[460px] w-full rounded-2xl" /></div>
        </div>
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

  const currentLegend = currentLot ? isLegendRating(currentLot.calculated_rating) : false;
  const currentRoleMeta = currentLot ? getRoleMeta(currentLot.primary_role) : null;

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-5 space-y-4">
      {/* Top Broadcast Status Strip */}
      <div className="ms-surface rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider border ${
              room.status === 'live'
                ? 'bg-[#4DD6C8]/15 border-[#4DD6C8]/45 text-[#4DD6C8]'
                : 'bg-[#E6BD70]/15 border-[#E6BD70]/45 text-[#E6BD70]'
            }`}
          >
            {room.status === 'live' && <span className="w-2 h-2 rounded-full bg-[#4DD6C8] animate-pulse" />}
            {room.status === 'live' ? 'LIVE' : room.status.toUpperCase()}
          </span>
          <div>
            <span className="font-display font-extrabold text-lg sm:text-xl text-[#F4F7FC]">{room.name}</span>
            <span className="ml-2.5 text-xs font-num text-[#91A0B3]">
              #{room.room_code} · Round {room.round_number}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span
            className={
              connected
                ? 'text-[#4DD6C8] bg-[#4DD6C8]/10 px-2.5 py-1 rounded-lg border border-[#4DD6C8]/30 font-semibold'
                : 'text-red-300 bg-red-500/15 px-2.5 py-1 rounded-lg border border-red-400/40 font-semibold'
            }
          >
            {connected ? 'Broadcast Connected' : 'Reconnecting...'}
          </span>
          <span className="text-[#91A0B3] font-num">
            Sold: <strong className="text-[#B8F36B]">{state.checklist.soldCount}</strong> · Unsold:{' '}
            <strong className="text-[#F4F7FC]">{state.checklist.unsoldCount}</strong> · Queue:{' '}
            <strong className="text-[#4DD6C8]">{state.checklist.pendingCount}</strong>
          </span>
          {myTeam && (
            <Link to={`/room/${roomId}/team/${myTeam.id}`} className="ms-btn-secondary px-3.5 py-1.5 text-xs">
              My Squad ({myTeam.purchased_count}/{room.squad_size})
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-xl bg-red-500/15 border border-red-400/40 text-red-200 text-sm font-semibold flex justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-xs underline cursor-pointer">Dismiss</button>
        </div>
      )}

      {/* SOLD / UNSOLD Broadcast Stamp Banner */}
      {banner && (
        <div
          key={`banner-${banner.lotId}-${banner.outcome}`}
          className={`ms-animate-stamp rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 border ${
            banner.outcome === 'sold'
              ? 'ms-card-gold border-[#B8F36B]/60'
              : 'ms-surface border-red-400/40'
          }`}
        >
          <div className="flex items-center gap-4">
            <div
              className={`px-3.5 py-1.5 rounded-xl font-display font-extrabold text-sm tracking-widest uppercase border-2 ${
                banner.outcome === 'sold'
                  ? 'bg-[#B8F36B] text-[#080F1C] border-[#B8F36B]'
                  : 'bg-red-500/20 text-red-300 border-red-400/60'
              }`}
            >
              {banner.outcome === 'sold' ? 'SOLD' : 'UNSOLD'}
            </div>
            <div>
              <div className="font-display font-extrabold text-xl sm:text-2xl text-[#F4F7FC]">
                {banner.outcome === 'sold'
                  ? `${banner.playerName} → ${banner.winningTeamName}`
                  : `${banner.playerName} Passed Unsold`}
              </div>
              {banner.outcome === 'sold' && (
                <div className="text-xs sm:text-sm font-num text-[#E6BD70] font-bold">
                  Hammer Price: {formatCr(banner.soldPrice)}
                </div>
              )}
            </div>
          </div>
          <button onClick={() => setBanner(null)} className="text-xs text-[#91A0B3] hover:text-white cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Left 8 Cols: Active Auction Stage + Host Controls */}
        <div className="lg:col-span-8 space-y-4">
          {currentLot ? (
            <div
              key={currentLot.id}
              className={`relative overflow-hidden rounded-2xl p-5 sm:p-6 space-y-5 ms-animate-fade-up transition-all duration-300 ${
                currentLegend ? 'ms-card-gold' : 'ms-surface'
              } ${isUrgent ? 'ring-2 ring-red-400/60' : ''}`}
            >
              {/* Subtle Cricket Pitch Texture Backdrop (static, non-distracting) */}
              <img
                src="/assets/stadium-pitch.webp"
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover opacity-[0.06] pointer-events-none"
              />

              {/* Lot Meta + Urgent Countdown Bar */}
              <div className="relative z-10 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="uppercase tracking-wider text-[#91A0B3] font-semibold">
                    Lot #{currentLot.auction_order} · Round {currentLot.round_number}
                  </span>
                  <div
                    className={`font-num text-xl sm:text-2xl font-extrabold px-3.5 py-1 rounded-xl border transition-colors ${
                      isUrgent
                        ? 'bg-red-500/20 border-red-400/70 text-red-200 animate-pulse'
                        : 'bg-[#080F1C] border-[#4DD6C8]/40 text-[#4DD6C8]'
                    }`}
                  >
                    {room.status === 'paused' ? `PAUSED · ${remainingSec}s` : `${remainingSec}s`}
                  </div>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#080F1C] border border-white/10 overflow-hidden">
                  <div
                    style={{ width: `${timerPct}%` }}
                    className={`h-full transition-all duration-200 rounded-full ${
                      isUrgent
                        ? 'bg-gradient-to-r from-red-500 to-amber-400'
                        : 'bg-gradient-to-r from-[#4DD6C8] to-[#B8F36B]'
                    }`}
                  />
                </div>
              </div>

              {/* Player Hero + Active Bid Pod */}
              <div className="relative z-10 grid md:grid-cols-12 gap-5 items-center">
                <div className="md:col-span-7 flex items-start gap-4 sm:gap-5">
                  <PlayerAvatar player={currentLot} size="xl" eager />
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2.5 py-1 rounded-lg bg-[#080F1C]/85 border border-white/10 font-semibold text-[#F4F7FC]">
                        {getCountryFlag(currentLot.country)} {currentLot.country}
                      </span>
                      {currentRoleMeta && (
                        <span className={`px-2.5 py-1 rounded-lg border font-bold ${currentRoleMeta.badgeClass}`}>
                          {currentLot.primary_role}
                        </span>
                      )}
                      {currentLegend && (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#E6BD70]/15 border border-[#E6BD70]/45 text-[#E6BD70] font-bold">
                          <Crown className="w-3 h-3" /> Legend
                        </span>
                      )}
                    </div>

                    <h2 className="font-display font-extrabold text-3xl sm:text-4xl md:text-5xl text-[#F4F7FC] leading-tight">
                      {currentLot.name}
                    </h2>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-[#91A0B3]">
                      <span>
                        {currentLot.player_status} ({currentLot.career_start || '?'}–{currentLot.career_end || '?'})
                      </span>
                      <span>
                        Rating:{' '}
                        <strong className="px-2 py-0.5 rounded-md bg-[#080F1C] border border-[#4DD6C8]/40 text-[#4DD6C8] font-num text-sm">
                          {currentLot.calculated_rating ?? 'N/A'}
                        </strong>
                      </span>
                      <span>
                        Base: <strong className="text-[#E6BD70] font-num">{formatCr(currentLot.base_price)}</strong>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Highest Bid Showcase */}
                <div
                  key={`bidbox-${currentLot.current_bidder_team_id || 'open'}`}
                  className={`md:col-span-5 rounded-2xl bg-[#080F1C]/90 p-5 space-y-2.5 text-center border ${
                    currentLot.current_bidder_team_id
                      ? 'border-[#4DD6C8]/50 ms-animate-leader-flash'
                      : 'border-[#E6BD70]/35'
                  }`}
                >
                  <div className="text-[11px] uppercase tracking-wider text-[#91A0B3] font-semibold">
                    {currentLot.current_bid !== null ? 'Current Highest Bid' : 'Opening Base Price'}
                  </div>
                  <div
                    key={`bidval-${currentLot.current_bid ?? currentLot.base_price}`}
                    className="font-num text-4xl font-extrabold text-[#B8F36B] ms-animate-bid-pop"
                  >
                    {formatCr(currentLot.current_bid ?? currentLot.base_price)}
                  </div>
                  {currentLot.current_bidder_team_id ? (
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#1B2A3D] border border-[#4DD6C8]/40 text-xs font-bold text-[#F4F7FC]">
                      <span
                        className="w-2.5 h-2.5 rounded-sm"
                        style={{ backgroundColor: currentLot.current_bidder_color }}
                      />
                      {currentLot.current_bidder_name} ({currentLot.current_bidder_short})
                    </div>
                  ) : (
                    <div className="text-xs text-[#91A0B3]">Awaiting opening bid</div>
                  )}
                  <div className="text-[11px] text-[#91A0B3] pt-1 font-num">
                    Increment: {formatCr(room.bid_increment)} · Anti-snipe: +{room.anti_snipe_seconds}s
                  </div>
                </div>
              </div>

              {/* Career Statistics Table */}
              <div className="relative z-10 overflow-x-auto rounded-xl border border-white/10">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#080F1C] text-[#E6BD70] uppercase border-b border-white/10">
                    <tr>
                      <th className="px-3 py-2.5">Format</th>
                      <th className="px-3 py-2.5">Mat</th>
                      <th className="px-3 py-2.5">Runs</th>
                      <th className="px-3 py-2.5">Bat Avg</th>
                      <th className="px-3 py-2.5">SR</th>
                      <th className="px-3 py-2.5">Wkts</th>
                      <th className="px-3 py-2.5">Bowl Avg</th>
                      <th className="px-3 py-2.5">Econ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 bg-[#101C2C]/75 text-[#F4F7FC]">
                    {(currentLot.stats || []).map((s) => (
                      <tr key={s.id}>
                        <td className="px-3 py-2 font-bold">{s.format}</td>
                        <td className="px-3 py-2 font-num">{formatNum(s.matches)}</td>
                        <td className="px-3 py-2 font-num">{formatNum(s.runs)}</td>
                        <td className="px-3 py-2 font-num">{formatNum(s.batting_average, 2)}</td>
                        <td className="px-3 py-2 font-num">{formatNum(s.strike_rate, 1)}</td>
                        <td className="px-3 py-2 font-num">{formatNum(s.wickets)}</td>
                        <td className="px-3 py-2 font-num">{formatNum(s.bowling_average, 2)}</td>
                        <td className="px-3 py-2 font-num">{formatNum(s.economy, 2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Active Owner Bid Bar */}
              {myTeam && (
                <div className="relative z-10 rounded-xl border border-white/15 bg-[#080F1C]/85 p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="text-xs space-y-1">
                    <div className="font-display font-bold text-[#F4F7FC] text-sm">
                      {myTeam.team_name} ({myTeam.short_name})
                    </div>
                    <div className="text-[#91A0B3] font-num">
                      Purse: <strong className="text-[#E6BD70]">{formatCr(myTeam.remaining_purse)}</strong> ·
                      Slots: <strong className="text-[#F4F7FC]">{myTeam.remaining_slots}</strong> · Max Bid:{' '}
                      <strong className="text-[#4DD6C8]">{formatCr(myTeam.max_bid_allowed)}</strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      onClick={() => placeBid(minNextBid)}
                      disabled={busy || !canBid}
                      className="ms-btn-primary px-6 py-2.5 text-sm cursor-pointer"
                    >
                      <Gavel className="w-4 h-4" />
                      {isHighestBidder ? 'Highest Bidder' : `Place Bid ${formatCr(minNextBid)}`}
                    </button>
                    <button
                      onClick={() => placeBid(minNextBid + Number(room.bid_increment))}
                      disabled={busy || !canBid || minNextBid + Number(room.bid_increment) > myTeam.max_bid_allowed}
                      className="ms-btn-gold px-3.5 py-2.5 text-xs font-num cursor-pointer"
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
                        className="w-24 px-3 py-2 rounded-xl bg-[#101C2C] border border-white/15 text-xs font-num text-[#F4F7FC] focus:outline-none focus:border-[#B8F36B]"
                      />
                      <button
                        onClick={() => customBid && placeBid(Number(customBid))}
                        disabled={busy || !canBid || !customBid}
                        className="ms-btn-secondary px-3 py-2 text-xs cursor-pointer"
                      >
                        Bid
                      </button>
                    </div>
                    {!isHighestBidder && room.status === 'live' && (
                      <button
                        onClick={passLot}
                        disabled={busy || hasPassedLot}
                        className="ms-btn-secondary px-3.5 py-2 text-xs cursor-pointer"
                      >
                        {hasPassedLot ? 'Passed ✓' : 'Pass'}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="ms-surface rounded-2xl p-10 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-[#E6BD70]/15 border border-[#E6BD70]/40 text-[#E6BD70] flex items-center justify-center mx-auto">
                <Gavel className="w-7 h-7" />
              </div>
              <h2 className="font-display font-extrabold text-3xl text-[#F4F7FC]">
                {state.checklist.pendingCount > 0 ? 'Ready For Next Player' : 'Auction Queue Completed'}
              </h2>
              <p className="text-sm text-[#91A0B3] max-w-lg mx-auto">
                {state.checklist.pendingCount > 0
                  ? `${state.checklist.pendingCount} players remaining in queue. Introduce the next lot to resume bidding.`
                  : state.checklist.canFinalize
                    ? 'All 8 franchises have completed their 16-player squads. Finalize the auction to build Playing XIs.'
                    : `${state.checklist.totalSlotsRemaining} squad slots remain open. Re-auction unsold players or nominate extras.`}
              </p>
              {isHost && state.checklist.pendingCount > 0 && (
                <button
                  onClick={() => hostAction('next-lot')}
                  disabled={busy}
                  className="ms-btn-primary px-6 py-3 text-sm inline-flex cursor-pointer"
                >
                  <SkipForward className="w-4 h-4" /> Introduce Next Player
                </button>
              )}
            </div>
          )}

          {/* Host Auction Controls */}
          {isHost && (
            <div className="ms-surface rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display font-bold text-lg text-[#E6BD70]">Host Auction Controls</h3>
                <div className="flex flex-wrap gap-2">
                  {!currentLot && state.checklist.pendingCount > 0 && (
                    <button
                      onClick={() => hostAction('next-lot')}
                      disabled={busy}
                      className="ms-btn-primary px-4 py-2 text-xs cursor-pointer"
                    >
                      <SkipForward className="w-3.5 h-3.5" /> Next Player
                    </button>
                  )}
                  {currentLot && (
                    <button
                      onClick={() => hostAction('resolve-lot')}
                      disabled={busy}
                      className="ms-btn-danger px-3.5 py-2 text-xs cursor-pointer"
                    >
                      <Gavel className="w-3.5 h-3.5" /> Hammer Now
                    </button>
                  )}
                  {room.status === 'live' ? (
                    <button
                      onClick={() => hostAction('pause')}
                      disabled={busy}
                      className="ms-btn-secondary px-3.5 py-2 text-xs cursor-pointer"
                    >
                      <Pause className="w-3.5 h-3.5" /> Pause
                    </button>
                  ) : room.status === 'paused' ? (
                    <button
                      onClick={() => hostAction('resume')}
                      disabled={busy}
                      className="ms-btn-primary px-3.5 py-2 text-xs cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" /> Resume
                    </button>
                  ) : null}
                  {!currentLot && state.checklist.unsoldCount > 0 && (
                    <button
                      onClick={() => hostAction('round2')}
                      disabled={busy}
                      className="ms-btn-secondary px-3.5 py-2 text-xs cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Re-Auction Unsold ({state.checklist.unsoldCount})
                    </button>
                  )}
                  {!currentLot && !state.checklist.allSlotsFilled && (
                    <button
                      onClick={() => setNominateModal(true)}
                      className="ms-btn-secondary px-3.5 py-2 text-xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Nominate Extra
                    </button>
                  )}
                  <button
                    onClick={() => hostAction('auto-advance', { enabled: !room.auto_advance })}
                    disabled={busy}
                    className={`px-3.5 py-2 text-xs cursor-pointer ${
                      room.auto_advance ? 'ms-btn-gold' : 'ms-btn-secondary'
                    }`}
                  >
                    Auto-Next: {room.auto_advance ? 'ON' : 'OFF'}
                  </button>
                  <button
                    onClick={() => hostAction('finalize')}
                    disabled={busy || !state.checklist.canFinalize}
                    className={`px-4 py-2 text-xs cursor-pointer ${
                      state.checklist.canFinalize ? 'ms-btn-primary animate-pulse' : 'ms-btn-gold'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Finalize → Playing XI
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3 pt-3 border-t border-white/10 text-xs text-[#91A0B3]">
                <div className="flex items-center gap-2">
                  {state.checklist.allSlotsFilled ? (
                    <CheckCircle2 className="w-4 h-4 text-[#B8F36B] shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-[#E6BD70] shrink-0" />
                  )}
                  <span>
                    Squads Filled:{' '}
                    <strong className="text-[#F4F7FC] font-num">
                      {state.teams.filter((t) => t.purchased_count === room.squad_size).length}/8 teams
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 shrink-0" />
                  <span>Open Slots: <strong className="text-[#F4F7FC] font-num">{state.checklist.totalSlotsRemaining}</strong></span>
                </div>
                <div className="flex items-center gap-2">
                  <Gavel className="w-4 h-4 shrink-0" />
                  <span>
                    Pending: <strong className="text-[#4DD6C8] font-num">{state.checklist.pendingCount}</strong> · Unsold:{' '}
                    <strong className="text-[#F4F7FC] font-num">{state.checklist.unsoldCount}</strong>
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right 4 Cols: 8 Franchise Budget Panels + Auction Queue */}
        <div className="lg:col-span-4 space-y-4">
          <div className="ms-surface rounded-2xl p-4 space-y-3">
            <h3 className="font-display font-bold text-lg text-[#F4F7FC]">8 Franchise Budgets</h3>
            <div className="space-y-2">
              {state.teams.map((t) => {
                const isLeading = currentLot?.current_bidder_team_id === t.id;
                const pursePct = t.initial_purse > 0 ? Math.round((t.remaining_purse / t.initial_purse) * 100) : 0;
                return (
                  <Link
                    key={t.id}
                    to={`/room/${roomId}/team/${t.id}`}
                    className={`block rounded-xl border p-3 transition-all ${
                      isLeading
                        ? 'border-[#4DD6C8]/65 bg-[#4DD6C8]/12 ms-animate-leader-flash'
                        : 'border-white/10 bg-[#080F1C]/70 hover:border-[#E6BD70]/45'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: t.color }} />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#F4F7FC] truncate flex items-center gap-1.5">
                            <span className="truncate">{t.team_name}</span>
                            {isLeading && (
                              <span className="text-[10px] bg-[#4DD6C8] text-[#080F1C] px-1.5 py-0.5 rounded font-extrabold uppercase shrink-0">
                                Leading
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#91A0B3] truncate">
                            {t.owner_display_name || 'Open'}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-num text-xs font-extrabold text-[#E6BD70]">
                          {formatCr(t.remaining_purse)}
                        </div>
                        <div className="text-[11px] text-[#91A0B3] font-num">
                          {t.purchased_count}/{room.squad_size}
                        </div>
                      </div>
                    </div>
                    <div className="mt-2 h-1 rounded-full bg-[#1B2A3D] overflow-hidden">
                      <div
                        style={{ width: `${pursePct}%` }}
                        className="h-full bg-gradient-to-r from-[#E6BD70] to-[#B8F36B] rounded-full transition-all duration-300"
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="ms-surface rounded-2xl p-4 space-y-3">
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#080F1C] border border-white/10 text-[11px]">
              {[
                ['bids', 'Bids'],
                ['queue', `Queue (${pendingLots.length})`],
                ['sold', `Sold (${soldLots.length})`],
                ['unsold', `Unsold (${unsoldLots.length})`],
              ].map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setRightTab(k)}
                  className={`py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                    rightTab === k ? 'bg-[#1B2A3D] text-[#B8F36B]' : 'text-[#91A0B3] hover:text-[#F4F7FC]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="max-h-64 overflow-y-auto space-y-1.5 text-xs">
              {rightTab === 'bids' &&
                ((currentLot?.bids || []).length === 0 ? (
                  <p className="text-[#91A0B3] py-6 text-center">No bids placed on this lot yet.</p>
                ) : (
                  currentLot.bids.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#080F1C]/80 border border-white/10"
                    >
                      <span className="font-semibold text-[#F4F7FC]">{b.team_name}</span>
                      <span className="font-num font-bold text-[#B8F36B]">{formatCr(b.bid_amount)}</span>
                    </div>
                  ))
                ))}

              {rightTab === 'queue' &&
                pendingLots.slice(0, 40).map((l) => (
                  <div key={l.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#080F1C]/80 border border-white/5">
                    <span className="text-[#F4F7FC] truncate">
                      #{l.auction_order} {l.name} <span className="text-[#91A0B3]">({l.primary_role})</span>
                    </span>
                    <span className="font-num text-[#4DD6C8] shrink-0">{formatCr(l.base_price)}</span>
                  </div>
                ))}

              {rightTab === 'sold' &&
                soldLots.map((l) => (
                  <div key={l.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#080F1C]/80 border border-white/5">
                    <span className="text-[#F4F7FC] truncate">
                      {l.name} → <span className="font-bold text-[#4DD6C8]">{l.winning_team_short}</span>
                    </span>
                    <span className="font-num font-bold text-[#E6BD70] shrink-0">{formatCr(l.sold_price)}</span>
                  </div>
                ))}

              {rightTab === 'unsold' &&
                unsoldLots.map((l) => (
                  <div key={l.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#080F1C]/80 border border-white/5">
                    <span className="text-[#91A0B3] truncate">{l.name}</span>
                    <span className="text-[#91A0B3]/70 font-num">{formatCr(l.base_price)}</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>

      {/* Nominate Extra Players Modal */}
      {nominateModal && (
        <div className="fixed inset-0 z-50 bg-[#080F1C]/85 backdrop-blur-md flex items-center justify-center p-4 ms-animate-fade-in">
          <div className="ms-card-gold w-full max-w-lg rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-xl text-[#E6BD70]">Nominate Extra Players</h3>
              <button onClick={() => setNominateModal(false)} className="text-[#91A0B3] hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-[#91A0B3] absolute left-3.5 top-3" />
              <input
                value={nomSearch}
                onChange={(e) => setNomSearch(e.target.value)}
                placeholder="Search player database..."
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#080F1C] border border-white/15 text-xs text-[#F4F7FC] focus:outline-none focus:border-[#B8F36B]"
              />
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-white/5 rounded-xl border border-white/10 bg-[#080F1C]/80">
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
                    className={`px-3.5 py-2.5 flex items-center justify-between text-xs ${
                      alreadyInPool ? 'opacity-40 cursor-not-allowed' : 'hover:bg-[#1B2A3D]/60 cursor-pointer'
                    }`}
                  >
                    <div>
                      <div className="text-[#F4F7FC] font-semibold">{p.name}</div>
                      <div className="text-[11px] text-[#91A0B3]">
                        {getCountryFlag(p.country)} {p.country} · {p.primary_role} · Rtg {p.calculated_rating ?? 'N/A'}
                      </div>
                    </div>
                    <span className="text-[11px] text-[#E6BD70] font-bold font-num">
                      {alreadyInPool ? 'In Pool' : picked ? 'Selected ✓' : formatCr(p.base_price)}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setNominateModal(false)} className="ms-btn-secondary px-4 py-2 text-xs cursor-pointer">
                Cancel
              </button>
              <button
                onClick={handleNominateSubmit}
                disabled={nomSelected.length === 0 || busy}
                className="ms-btn-primary px-4 py-2 text-xs cursor-pointer"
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
