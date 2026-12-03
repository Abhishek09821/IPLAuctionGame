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
} from 'lucide-react';
import { apiFetch, formatCr, formatNum } from '../api';
import { getSocket } from '../socket';
import { useAuth } from '../context/AuthContext';
import PlayerAvatar from '../components/PlayerAvatar';

export default function LiveAuction() {
  const { roomId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [state, setState] = useState(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [remainingSec, setRemainingSec] = useState(0);
  const [customBid, setCustomBid] = useState('');
  const [banner, setBanner] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [rightTab, setRightTab] = useState('bids'); // bids | queue | sold | unsold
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
      setTimeout(() => setBanner(null), 5000);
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

  // Synchronized countdown timer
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
    } finally {
      setBusy(false);
    }
  };

  const handleNominateSubmit = async () => {
    if (nomSelected.length === 0) return;
    await hostAction('nominate', { playerIds: nomSelected });
    setNomSelected([]);
    setNominateModal(false);
  };

  if (!state) {
    return <div className="max-w-7xl mx-auto px-4 py-12 text-slate-400 text-sm">Connecting to auction floor...</div>;
  }

  const timerPct =
    room.bid_timer_seconds > 0
      ? Math.min(100, Math.round((remainingSec / room.bid_timer_seconds) * 100))
      : 0;

  const isHighestBidder = Boolean(myTeam && currentLot?.current_bidder_team_id === myTeam.id);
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

  return (
    <div className="max-w-[1440px] mx-auto px-4 py-4 space-y-4">
      {/* Top Broadcast Status Bar */}
      <div className="rounded-xl border border-slate-800 bg-[#0d1422] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`px-2.5 py-1 rounded text-xs font-bold uppercase tracking-wider ${
              room.status === 'live'
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
            }`}
          >
            {room.status === 'live' ? '● LIVE' : room.status.toUpperCase()}
          </span>
          <div>
            <span className="font-display text-xl font-bold text-white uppercase">{room.name}</span>
            <span className="ml-2 text-xs font-mono text-slate-400">
              #{room.room_code} · Round {room.round_number}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className={connected ? 'text-emerald-400' : 'text-rose-400'}>
            {connected ? 'Socket Connected' : 'Reconnecting...'}
          </span>
          <span className="text-slate-400">
            Sold: <strong className="text-white">{state.checklist.soldCount}</strong> · Unsold:{' '}
            <strong className="text-white">{state.checklist.unsoldCount}</strong> · Queue:{' '}
            <strong className="text-white">{state.checklist.pendingCount}</strong>
          </span>
          {myTeam && (
            <Link
              to={`/room/${roomId}/team/${myTeam.id}`}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold border border-slate-700"
            >
              My Squad ({myTeam.purchased_count}/{room.squad_size})
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-sm flex justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-xs underline cursor-pointer">Dismiss</button>
        </div>
      )}

      {/* Sold / Unsold Resolution Toast Banner */}
      {banner && (
        <div
          className={`rounded-xl border p-4 flex items-center justify-between ${
            banner.outcome === 'sold'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
              : 'bg-slate-800/80 border-slate-600 text-slate-200'
          }`}
        >
          <div className="flex items-center gap-3">
            <Gavel className="w-6 h-6 text-amber-400" />
            <div>
              <div className="font-display text-xl font-bold uppercase">
                {banner.outcome === 'sold'
                  ? `SOLD! ${banner.playerName} → ${banner.winningTeamName}`
                  : `UNSOLD: ${banner.playerName}`}
              </div>
              {banner.outcome === 'sold' && (
                <div className="text-xs text-emerald-300 font-mono">
                  Final Hammer Price: {formatCr(banner.soldPrice)}
                </div>
              )}
            </div>
          </div>
          <button onClick={() => setBanner(null)} className="text-xs underline cursor-pointer">Close</button>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-4">
        {/* Main Auction Floor (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          {/* Active Lot Stage */}
          {currentLot ? (
            <div className="rounded-2xl border border-slate-800 bg-[#0d1422] p-5 md:p-6 space-y-5">
              {/* Timer Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="uppercase tracking-wider text-slate-400 font-semibold">
                    Lot #{currentLot.auction_order} · Round {currentLot.round_number}
                  </span>
                  <span
                    className={`font-mono text-lg font-bold tabular-nums ${
                      remainingSec <= 5 ? 'text-rose-400 animate-pulse' : 'text-amber-400'
                    }`}
                  >
                    {room.status === 'paused' ? `PAUSED (${remainingSec}s)` : `${remainingSec}s`}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    style={{ width: `${timerPct}%` }}
                    className={`h-full transition-all duration-200 ${
                      remainingSec <= 5 ? 'bg-rose-500' : 'bg-amber-500'
                    }`}
                  />
                </div>
              </div>

              {/* Player Info + Current Bid Split */}
              <div className="grid md:grid-cols-12 gap-5 items-center">
                <div className="md:col-span-7 flex items-start gap-4">
                  <PlayerAvatar player={currentLot} size="xl" />
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-xs font-medium text-sky-300">
                        {currentLot.country}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-xs font-medium text-amber-300">
                        {currentLot.primary_role}
                      </span>
                      <span className="text-xs text-slate-400">
                        {currentLot.player_status} ({currentLot.career_start || '?'}–{currentLot.career_end || '?'})
                      </span>
                    </div>
                    <h2 className="font-display text-3xl md:text-4xl font-extrabold uppercase text-white leading-tight">
                      {currentLot.name}
                    </h2>
                    <div className="flex items-center gap-4 text-xs text-slate-400 pt-1">
                      <div>
                        Rating:{' '}
                        <strong className="text-amber-400 font-mono text-sm">
                          {currentLot.calculated_rating ?? 'N/A'}
                        </strong>{' '}
                        <span className="text-[11px] text-slate-500">
                          ({currentLot.rating_breakdown?.confidenceLabel || 'N/A'})
                        </span>
                      </div>
                      <div>
                        Base Price:{' '}
                        <strong className="text-slate-200 font-mono">{formatCr(currentLot.base_price)}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Bid Box */}
                <div className="md:col-span-5 rounded-xl border border-slate-700/80 bg-[#080c14] p-4 space-y-2 text-center">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                    {currentLot.current_bid !== null ? 'Current Highest Bid' : 'Opening Base Price'}
                  </div>
                  <div className="font-display text-4xl font-extrabold text-emerald-400 tabular-nums">
                    {formatCr(currentLot.current_bid ?? currentLot.base_price)}
                  </div>
                  {currentLot.current_bidder_team_id ? (
                    <div
                      className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold"
                      style={{
                        backgroundColor: `${currentLot.current_bidder_color}22`,
                        color: currentLot.current_bidder_color,
                        border: `1px solid ${currentLot.current_bidder_color}55`,
                      }}
                    >
                      {currentLot.current_bidder_name} ({currentLot.current_bidder_short})
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500">No bids placed yet</div>
                  )}
                  <div className="text-[11px] text-slate-500 pt-1">
                    Increment: {formatCr(room.bid_increment)} · Anti-snipe: +{room.anti_snipe_seconds}s
                  </div>
                </div>
              </div>

              {/* Player Career Stats Strip */}
              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#080c14]">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-400 uppercase border-b border-slate-800">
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
                  <tbody className="divide-y divide-slate-800/60">
                    {(currentLot.stats || []).map((s) => (
                      <tr key={s.id}>
                        <td className="px-3 py-1.5 font-semibold text-white">{s.format}</td>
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

              {/* Team Owner Bidding Controls */}
              {myTeam && (
                <div className="rounded-xl border border-slate-800 bg-[#080c14] p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="text-xs space-y-0.5">
                    <div className="font-semibold text-white">
                      {myTeam.team_name} ({myTeam.short_name})
                    </div>
                    <div className="text-slate-400">
                      Purse: <strong className="text-emerald-400 font-mono">{formatCr(myTeam.remaining_purse)}</strong> ·
                      Slots Left: <strong className="text-white">{myTeam.remaining_slots}</strong> · Max Bid Allowed:{' '}
                      <strong className="text-amber-300 font-mono">{formatCr(myTeam.max_bid_allowed)}</strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => placeBid(minNextBid)}
                      disabled={busy || !canBid}
                      className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-sm flex items-center gap-2 cursor-pointer"
                    >
                      <Gavel className="w-4 h-4" />
                      {isHighestBidder ? 'Highest Bidder' : `Bid ${formatCr(minNextBid)}`}
                    </button>
                    <button
                      onClick={() => placeBid(minNextBid + Number(room.bid_increment))}
                      disabled={busy || !canBid || minNextBid + Number(room.bid_increment) > myTeam.max_bid_allowed}
                      className="px-3 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-mono text-amber-300 border border-slate-700 cursor-pointer"
                    >
                      +{formatCr(Number(room.bid_increment) * 2)}
                    </button>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        step={room.bid_increment}
                        min={minNextBid}
                        max={myTeam.max_bid_allowed}
                        value={customBid}
                        onChange={(e) => setCustomBid(e.target.value)}
                        placeholder="Custom"
                        className="w-24 px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-white"
                      />
                      <button
                        onClick={() => customBid && placeBid(Number(customBid))}
                        disabled={busy || !canBid || !customBid}
                        className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-semibold text-xs cursor-pointer"
                      >
                        Go
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Waiting for Host to introduce next player or Round 2 / Finalize */
            <div className="rounded-2xl border border-slate-800 bg-[#0d1422] p-8 text-center space-y-4">
              <Gavel className="w-10 h-10 text-amber-400 mx-auto" />
              <h2 className="font-display text-2xl font-bold uppercase text-white">
                {state.checklist.pendingCount > 0
                  ? 'Ready for Next Player'
                  : 'Auction Queue Completed'}
              </h2>
              <p className="text-sm text-slate-400 max-w-lg mx-auto">
                {state.checklist.pendingCount > 0
                  ? `${state.checklist.pendingCount} players remaining in queue. Host can introduce the next player.`
                  : state.checklist.canFinalize
                    ? 'All 8 franchises have completed their 16-player squads. Host can now finalize the auction to unlock Playing XI selection.'
                    : `${state.checklist.totalSlotsRemaining} squad slots remain open across teams. Host can re-auction unsold players or nominate extra players from the master database.`}
              </p>
              {isHost && state.checklist.pendingCount > 0 && (
                <button
                  onClick={() => hostAction('next-lot')}
                  disabled={busy}
                  className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <SkipForward className="w-4 h-4" /> Introduce Next Player
                </button>
              )}
            </div>
          )}

          {/* Host Control Panel & Completion Checklist */}
          {isHost && (
            <div className="rounded-2xl border border-amber-500/30 bg-[#0d1422] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-lg font-bold uppercase text-amber-400">
                  Host Auction Controls
                </h3>
                <div className="flex flex-wrap gap-2">
                  {!currentLot && state.checklist.pendingCount > 0 && (
                    <button
                      onClick={() => hostAction('next-lot')}
                      disabled={busy}
                      className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <SkipForward className="w-4 h-4" /> Next Player
                    </button>
                  )}
                  {currentLot && (
                    <button
                      onClick={() => hostAction('resolve-lot')}
                      disabled={busy}
                      className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Gavel className="w-4 h-4" /> Hammer Now
                    </button>
                  )}
                  {room.status === 'live' ? (
                    <button
                      onClick={() => hostAction('pause')}
                      disabled={busy}
                      className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Pause className="w-4 h-4" /> Pause
                    </button>
                  ) : room.status === 'paused' ? (
                    <button
                      onClick={() => hostAction('resume')}
                      disabled={busy}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-4 h-4" /> Resume
                    </button>
                  ) : null}
                  {!currentLot && state.checklist.unsoldCount > 0 && (
                    <button
                      onClick={() => hostAction('round2')}
                      disabled={busy}
                      className="px-3.5 py-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/40 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Re-Auction Unsold ({state.checklist.unsoldCount})
                    </button>
                  )}
                  {!currentLot && !state.checklist.allSlotsFilled && (
                    <button
                      onClick={() => setNominateModal(true)}
                      className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Nominate Extra Players
                    </button>
                  )}
                  <button
                    onClick={() => hostAction('finalize')}
                    disabled={busy || !state.checklist.canFinalize}
                    className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Finalize Auction → Playing XI
                  </button>
                </div>
              </div>

              {/* Completion Checklist */}
              <div className="grid sm:grid-cols-3 gap-3 pt-2 border-t border-slate-800 text-xs">
                <div className="flex items-center gap-2">
                  {state.checklist.allSlotsFilled ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  <span>
                    Squads Filled:{' '}
                    <strong>
                      {state.teams.filter((t) => t.purchased_count === room.squad_size).length}/8 teams at {room.squad_size}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>Open Squad Slots Remaining: <strong>{state.checklist.totalSlotsRemaining}</strong></span>
                </div>
                <div className="flex items-center gap-2">
                  <Gavel className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    Pending: <strong>{state.checklist.pendingCount}</strong> · Unsold:{' '}
                    <strong>{state.checklist.unsoldCount}</strong>
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: 8 Teams Purse Tracker + Bid Feed / Queue (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          {/* 8 Franchises Live Board */}
          <div className="rounded-2xl border border-slate-800 bg-[#0d1422] p-4 space-y-3">
            <h3 className="font-display text-lg font-bold uppercase text-white">
              Franchise Purses & Squads
            </h3>
            <div className="space-y-2">
              {state.teams.map((t) => {
                const isLeading = currentLot?.current_bidder_team_id === t.id;
                return (
                  <Link
                    key={t.id}
                    to={`/room/${roomId}/team/${t.id}`}
                    className={`block rounded-xl border p-2.5 transition-colors ${
                      isLeading
                        ? 'border-emerald-500/70 bg-emerald-500/10'
                        : 'border-slate-800 bg-[#080c14] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: t.color }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {t.team_name}{' '}
                            {isLeading && (
                              <span className="text-[10px] text-emerald-400 font-bold ml-1">LEADING</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {t.owner_display_name || 'Unclaimed'}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-xs font-bold text-emerald-400">
                          {formatCr(t.remaining_purse)}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {t.purchased_count}/{room.squad_size} ({t.remaining_slots} left)
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Tabs: Bids / Queue / Sold / Unsold */}
          <div className="rounded-2xl border border-slate-800 bg-[#0d1422] p-4 space-y-3">
            <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#080c14] border border-slate-800 text-[11px]">
              {[
                ['bids', 'Bids'],
                ['queue', `Queue (${pendingLots.length})`],
                ['sold', `Sold (${soldLots.length})`],
                ['unsold', `Unsold (${unsoldLots.length})`],
              ].map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setRightTab(k)}
                  className={`py-1.5 rounded font-medium cursor-pointer ${
                    rightTab === k ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="max-h-64 overflow-y-auto space-y-1.5 text-xs">
              {rightTab === 'bids' && (
                (currentLot?.bids || []).length === 0 ? (
                  <p className="text-slate-500 py-4 text-center">No bids on current lot yet.</p>
                ) : (
                  currentLot.bids.map((b) => (
                    <div key={b.id} className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-[#080c14]">
                      <span className="font-medium text-slate-200">{b.team_name}</span>
                      <span className="font-mono font-bold text-emerald-400">{formatCr(b.bid_amount)}</span>
                    </div>
                  ))
                )
              )}

              {rightTab === 'queue' &&
                pendingLots.slice(0, 40).map((l) => (
                  <div key={l.id} className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#080c14]">
                    <span className="text-slate-200 truncate">
                      #{l.auction_order} {l.name} <span className="text-slate-500">({l.primary_role})</span>
                    </span>
                    <span className="font-mono text-slate-400 shrink-0">{formatCr(l.base_price)}</span>
                  </div>
                ))}

              {rightTab === 'sold' &&
                soldLots.map((l) => (
                  <div key={l.id} className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#080c14]">
                    <span className="text-slate-200 truncate">
                      {l.name} → <span className="text-sky-300">{l.winning_team_short}</span>
                    </span>
                    <span className="font-mono text-emerald-400 shrink-0">{formatCr(l.sold_price)}</span>
                  </div>
                ))}

              {rightTab === 'unsold' &&
                unsoldLots.map((l) => (
                  <div key={l.id} className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#080c14]">
                    <span className="text-slate-300 truncate">{l.name}</span>
                    <span className="text-slate-500 font-mono">{formatCr(l.base_price)}</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>

      {/* Nominate Extra Players Modal */}
      {nominateModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#0d1422] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold uppercase text-white">
                Nominate Additional Players
              </h3>
              <button onClick={() => setNominateModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={nomSearch}
                onChange={(e) => setNomSearch(e.target.value)}
                placeholder="Search master player DB..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#080c14] border border-slate-700 text-xs text-white"
              />
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-800 rounded-lg border border-slate-800 bg-[#080c14]">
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
                      alreadyInPool ? 'opacity-40 cursor-not-allowed' : 'hover:bg-slate-800/40 cursor-pointer'
                    }`}
                  >
                    <div>
                      <div className="text-white font-medium">{p.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {p.country} · {p.primary_role} · Rtg {p.calculated_rating ?? 'N/A'}
                      </div>
                    </div>
                    <span className="text-[11px]">
                      {alreadyInPool ? 'In Pool' : picked ? '✓ Selected' : formatCr(p.base_price)}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setNominateModal(false)} className="px-4 py-2 rounded-lg bg-slate-800 text-xs">
                Cancel
              </button>
              <button
                onClick={handleNominateSubmit}
                disabled={nomSelected.length === 0 || busy}
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs cursor-pointer"
              >
                Add {nomSelected.length} Player(s) to Queue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

