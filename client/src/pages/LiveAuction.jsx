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

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-5 space-y-4">
      <div className="arena-panel rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`px-2.5 py-0.5 rounded text-xs font-mono font-bold uppercase tracking-wider border ${
              room.status === 'live'
                ? 'bg-[#E11D48]/20 border-[#E11D48] text-[#FDA4AF] animate-pulse'
                : 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#FBBF24]'
            }`}
          >
            {room.status === 'live' ? '● LIVE' : room.status.toUpperCase()}
          </span>
          <div>
            <span className="font-display text-2xl text-white uppercase tracking-wide">{room.name}</span>
            <span className="ml-2.5 text-xs font-mono text-slate-400">
              #{room.room_code} · Round {room.round_number}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span
            className={
              connected
                ? 'text-[#22D3EE] bg-[#22D3EE]/15 px-2.5 py-0.5 rounded border border-[#22D3EE]/40 font-mono font-bold uppercase'
                : 'text-[#FDA4AF] bg-[#E11D48]/20 px-2.5 py-0.5 rounded border border-[#E11D48]/40 font-mono font-bold uppercase'
            }
          >
            {connected ? 'Socket Live' : 'Reconnecting...'}
          </span>
          <span className="text-slate-400 font-mono">
            Sold: <strong className="text-[#FBBF24]">{state.checklist.soldCount}</strong> · Unsold:{' '}
            <strong className="text-white">{state.checklist.unsoldCount}</strong> · Queue:{' '}
            <strong className="text-[#22D3EE]">{state.checklist.pendingCount}</strong>
          </span>
          {myTeam && (
            <Link
              to={`/room/${roomId}/team/${myTeam.id}`}
              className="console-btn-red px-3 py-1.5 text-xs"
            >
              My Squad ({myTeam.purchased_count}/{room.squad_size})
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-md bg-[#E11D48]/15 border border-[#E11D48]/40 text-[#FDA4AF] text-sm font-bold flex justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-xs underline cursor-pointer">Dismiss</button>
        </div>
      )}

      {banner && (
        <div
          className={`rounded-lg p-4 flex items-center justify-between ${
            banner.outcome === 'sold' ? 'arena-panel-gold' : 'arena-panel border-[#E11D48]/50'
          }`}
        >
          <div className="flex items-center gap-3">
            <Gavel className={`w-6 h-6 animate-gavel ${banner.outcome === 'sold' ? 'text-[#FBBF24]' : 'text-[#F43F5E]'}`} />
            <div>
              <div className={`font-display text-2xl tracking-wide ${banner.outcome === 'sold' ? 'text-[#FBBF24]' : 'text-[#FDA4AF]'}`}>
                {banner.outcome === 'sold'
                  ? `SOLD! ${banner.playerName} → ${banner.winningTeamName}!`
                  : `UNSOLD: ${banner.playerName}`}
              </div>
              {banner.outcome === 'sold' && (
                <div className="text-xs font-mono text-white">Hammer Price: {formatCr(banner.soldPrice)}</div>
              )}
            </div>
          </div>
          <button onClick={() => setBanner(null)} className="text-xs text-slate-300 underline cursor-pointer">Close</button>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-4">
          {currentLot ? (
            <div className="arena-panel-gold rounded-lg p-6 space-y-5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="uppercase tracking-wider text-slate-400 font-mono font-bold">
                    Lot #{currentLot.auction_order} · Round {currentLot.round_number}
                  </span>
                  <span
                    className={`font-mono text-xl font-bold tabular-nums px-3 py-0.5 rounded border ${
                      remainingSec <= 5
                        ? 'bg-[#E11D48]/25 border-[#F43F5E] text-[#FDA4AF] animate-pulse'
                        : 'bg-[#07090F] border-[#22D3EE]/50 text-[#22D3EE]'
                    }`}
                  >
                    {room.status === 'paused' ? `PAUSED (${remainingSec}s)` : `${remainingSec}s`}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-sm bg-[#07090F] border border-slate-700 overflow-hidden">
                  <div
                    style={{ width: `${timerPct}%` }}
                    className={`h-full transition-all duration-200 ${
                      remainingSec <= 5 ? 'bg-[#F43F5E]' : 'bg-[#22D3EE]'
                    }`}
                  />
                </div>
              </div>

              <div className="grid md:grid-cols-12 gap-5 items-center">
                <div className="md:col-span-7 flex items-start gap-4">
                  <PlayerAvatar player={currentLot} size="xl" />
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2 py-0.5 rounded bg-[#07090F] border border-slate-700 font-bold text-slate-200">
                        {currentLot.country}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#22D3EE]/15 border border-[#22D3EE]/40 font-bold text-[#22D3EE]">
                        {currentLot.primary_role}
                      </span>
                      <span className="text-slate-400">
                        {currentLot.player_status} ({currentLot.career_start || '?'}–{currentLot.career_end || '?'})
                      </span>
                    </div>
                    <h2 className="font-display text-4xl md:text-5xl text-white uppercase leading-none pt-1">
                      {currentLot.name}
                    </h2>
                    <div className="flex items-center gap-4 text-xs text-slate-400 pt-1">
                      <span>
                        Rating:{' '}
                        <strong className="bg-[#07090F] border border-[#22D3EE]/40 text-[#22D3EE] px-1.5 py-0.5 rounded font-mono text-xs">
                          {currentLot.calculated_rating ?? 'N/A'}
                        </strong>{' '}
                        <span>({currentLot.rating_breakdown?.confidenceLabel || 'N/A'})</span>
                      </span>
                      <span>
                        Base Price:{' '}
                        <strong className="text-[#FBBF24] font-mono">{formatCr(currentLot.base_price)}</strong>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="md:col-span-5 rounded-md bg-[#07090F]/90 border border-[#F59E0B]/50 p-4 space-y-2 text-center shadow-[0_0_25px_rgba(245,158,11,0.12)]">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
                    {currentLot.current_bid !== null ? 'Current Highest Bid' : 'Opening Base Price'}
                  </div>
                  <div className="font-mono text-3xl font-bold text-[#FBBF24] tabular-nums">
                    {formatCr(currentLot.current_bid ?? currentLot.base_price)}
                  </div>
                  {currentLot.current_bidder_team_id ? (
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-[#0F172A] border border-slate-700 text-xs font-bold text-white">
                      <span
                        className="w-2.5 h-2.5 rounded-sm"
                        style={{ backgroundColor: currentLot.current_bidder_color }}
                      />
                      {currentLot.current_bidder_name} ({currentLot.current_bidder_short})
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400">No bids placed yet</div>
                  )}
                  <div className="text-[11px] text-slate-400 pt-1 font-mono">
                    Increment: {formatCr(room.bid_increment)} · Anti-snipe: +{room.anti_snipe_seconds}s
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto rounded-md border border-slate-700">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#0B101E] text-[#FBBF24] uppercase border-b border-slate-700">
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
                  <tbody className="divide-y divide-slate-800 bg-[#07090F]/70 text-slate-200">
                    {(currentLot.stats || []).map((s) => (
                      <tr key={s.id}>
                        <td className="px-3 py-1.5 font-bold text-white">{s.format}</td>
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

              {myTeam && (
                <div className="rounded-md border border-slate-700 bg-[#07090F]/80 p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="text-xs space-y-0.5">
                    <div className="font-bold text-white">
                      {myTeam.team_name} ({myTeam.short_name})
                    </div>
                    <div className="text-slate-300">
                      Purse: <strong className="text-[#FBBF24] font-mono">{formatCr(myTeam.remaining_purse)}</strong> ·
                      Slots Left: <strong className="text-white">{myTeam.remaining_slots}</strong> · Max Bid:{' '}
                      <strong className="text-[#22D3EE] font-mono">{formatCr(myTeam.max_bid_allowed)}</strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      onClick={() => placeBid(minNextBid)}
                      disabled={busy || !canBid}
                      className="console-arcade-bid px-6 py-2.5 text-sm flex items-center gap-2 cursor-pointer"
                    >
                      <span className="w-5 h-5 rounded-full bg-[#07090F] text-[#FBBF24] text-[10px] font-mono flex items-center justify-center font-bold">
                        A
                      </span>
                      <Gavel className="w-4 h-4" />
                      {isHighestBidder ? 'Highest Bidder' : `Bid ${formatCr(minNextBid)}`}
                    </button>
                    <button
                      onClick={() => placeBid(minNextBid + Number(room.bid_increment))}
                      disabled={busy || !canBid || minNextBid + Number(room.bid_increment) > myTeam.max_bid_allowed}
                      className="console-btn-red px-3.5 py-2.5 text-xs font-mono cursor-pointer"
                    >
                      B +{formatCr(Number(room.bid_increment) * 2)}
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
                        className="w-24 px-2.5 py-2 rounded-md bg-[#07090F] border border-slate-700 text-xs font-mono text-white focus:outline-none focus:border-[#F59E0B]"
                      />
                      <button
                        onClick={() => customBid && placeBid(Number(customBid))}
                        disabled={busy || !canBid || !customBid}
                        className="console-btn-grey px-3 py-2 text-xs cursor-pointer"
                      >
                        Bid
                      </button>
                    </div>
                    {!isHighestBidder && room.status === 'live' && (
                      <button
                        onClick={passLot}
                        disabled={busy || hasPassedLot}
                        className={`px-3.5 py-2 text-xs cursor-pointer ${
                          hasPassedLot ? 'console-btn-grey opacity-60' : 'console-btn-grey'
                        }`}
                      >
                        {hasPassedLot ? 'Passed ✓' : 'Pass'}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="arena-panel rounded-lg p-8 text-center space-y-4">
              <Gavel className="w-8 h-8 text-[#FBBF24] mx-auto animate-gavel" />
              <h2 className="font-display text-3xl text-white uppercase tracking-wide">
                {state.checklist.pendingCount > 0 ? 'Ready For Next Player' : 'Auction Queue Completed'}
              </h2>
              <p className="text-sm text-slate-300 max-w-lg mx-auto">
                {state.checklist.pendingCount > 0
                  ? `${state.checklist.pendingCount} players remaining in queue. Host can introduce the next player.`
                  : state.checklist.canFinalize
                    ? 'All 8 franchises have completed their 16-player squads. Host can now finalize the auction.'
                    : `${state.checklist.totalSlotsRemaining} squad slots remain open. Re-auction unsold players or nominate extras.`}
              </p>
              {isHost && state.checklist.pendingCount > 0 && (
                <button
                  onClick={() => hostAction('next-lot')}
                  disabled={busy}
                  className="console-arcade-bid px-6 py-2.5 text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <SkipForward className="w-4 h-4" /> Introduce Next Player
                </button>
              )}
            </div>
          )}

          {isHost && (
            <div className="arena-panel rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-2xl text-[#FBBF24] uppercase tracking-wide">Host Auction Controls</h3>
                <div className="flex flex-wrap gap-2.5">
                  {!currentLot && state.checklist.pendingCount > 0 && (
                    <button
                      onClick={() => hostAction('next-lot')}
                      disabled={busy}
                      className="console-arcade-bid px-4 py-2 text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <SkipForward className="w-3.5 h-3.5" /> Next Player
                    </button>
                  )}
                  {currentLot && (
                    <button
                      onClick={() => hostAction('resolve-lot')}
                      disabled={busy}
                      className="console-btn-red px-3.5 py-2 text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Gavel className="w-3.5 h-3.5" /> Hammer Now
                    </button>
                  )}
                  {room.status === 'live' ? (
                    <button
                      onClick={() => hostAction('pause')}
                      disabled={busy}
                      className="console-btn-grey px-3.5 py-2 text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Pause className="w-3.5 h-3.5" /> Pause
                    </button>
                  ) : room.status === 'paused' ? (
                    <button
                      onClick={() => hostAction('resume')}
                      disabled={busy}
                      className="console-btn-yellow px-3.5 py-2 text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" /> Resume
                    </button>
                  ) : null}
                  {!currentLot && state.checklist.unsoldCount > 0 && (
                    <button
                      onClick={() => hostAction('round2')}
                      disabled={busy}
                      className="console-btn-grey px-3.5 py-2 text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Re-Auction Unsold ({state.checklist.unsoldCount})
                    </button>
                  )}
                  {!currentLot && !state.checklist.allSlotsFilled && (
                    <button
                      onClick={() => setNominateModal(true)}
                      className="console-btn-grey px-3.5 py-2 text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Nominate Extra Players
                    </button>
                  )}
                  <button
                    onClick={() => hostAction('auto-advance', { enabled: !room.auto_advance })}
                    disabled={busy}
                    className={`px-3.5 py-2 text-xs cursor-pointer ${
                      room.auto_advance ? 'console-btn-yellow' : 'console-btn-grey'
                    }`}
                  >
                    Auto-Next: {room.auto_advance ? 'ON' : 'OFF'}
                  </button>
                  <button
                    onClick={() => hostAction('finalize')}
                    disabled={busy || !state.checklist.canFinalize}
                    className={`px-4 py-2 text-xs flex items-center gap-1.5 cursor-pointer ${
                      state.checklist.canFinalize ? 'console-arcade-bid animate-pulse' : 'console-btn-yellow'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Finalize → Playing XI
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3 pt-3 border-t border-slate-700/70 text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  {state.checklist.allSlotsFilled ? (
                    <CheckCircle2 className="w-4 h-4 text-[#22D3EE] shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-[#FBBF24] shrink-0" />
                  )}
                  <span>
                    Squads Filled:{' '}
                    <strong className="text-white">
                      {state.teams.filter((t) => t.purchased_count === room.squad_size).length}/8 teams at {room.squad_size}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Open Slots Remaining: <strong className="text-white">{state.checklist.totalSlotsRemaining}</strong></span>
                </div>
                <div className="flex items-center gap-2">
                  <Gavel className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    Pending: <strong className="text-[#22D3EE]">{state.checklist.pendingCount}</strong> · Unsold:{' '}
                    <strong className="text-white">{state.checklist.unsoldCount}</strong>
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 space-y-4">
          <div className="arena-panel rounded-lg p-4 space-y-3">
            <h3 className="font-display text-2xl text-white uppercase tracking-wide">Franchise Purses</h3>
            <div className="space-y-2">
              {state.teams.map((t) => {
                const isLeading = currentLot?.current_bidder_team_id === t.id;
                return (
                  <Link
                    key={t.id}
                    to={`/room/${roomId}/team/${t.id}`}
                    className={`block rounded-md border p-2.5 transition-colors ${
                      isLeading
                        ? 'border-[#F59E0B] bg-[#F59E0B]/15 shadow-[0_0_15px_rgba(245,158,11,0.2)]'
                        : 'border-slate-700 bg-[#07090F]/70 hover:border-[#22D3EE]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/20" style={{ backgroundColor: t.color }} />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {t.team_name}
                            {isLeading && (
                              <span className="text-[10px] bg-[#F59E0B] text-[#07090F] px-1.5 py-0.5 rounded font-bold ml-1.5 uppercase">Leading</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {t.owner_display_name || 'Unclaimed'}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-xs font-bold text-[#FBBF24]">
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

          <div className="arena-panel rounded-lg p-4 space-y-3">
            <div className="grid grid-cols-4 gap-1 p-1 rounded-md bg-[#07090F] border border-slate-700 text-[11px]">
              {[
                ['bids', 'Bids'],
                ['queue', `Queue (${pendingLots.length})`],
                ['sold', `Sold (${soldLots.length})`],
                ['unsold', `Unsold (${unsoldLots.length})`],
              ].map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setRightTab(k)}
                  className={`py-1.5 rounded font-bold cursor-pointer ${
                    rightTab === k ? 'bg-[#F59E0B] text-[#07090F]' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="max-h-64 overflow-y-auto space-y-1.5 text-xs">
              {rightTab === 'bids' &&
                ((currentLot?.bids || []).length === 0 ? (
                  <p className="text-slate-400 py-4 text-center">No bids on current lot yet.</p>
                ) : (
                  currentLot.bids.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between px-2.5 py-2 rounded bg-[#07090F]/80 border border-slate-700"
                    >
                      <span className="font-semibold text-white">{b.team_name}</span>
                      <span className="font-mono font-bold text-[#FBBF24]">{formatCr(b.bid_amount)}</span>
                    </div>
                  ))
                ))}

              {rightTab === 'queue' &&
                pendingLots.slice(0, 40).map((l) => (
                  <div key={l.id} className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#07090F]/80 border border-slate-800">
                    <span className="text-white truncate">
                      #{l.auction_order} {l.name} <span className="text-slate-400">({l.primary_role})</span>
                    </span>
                    <span className="font-mono text-[#22D3EE] shrink-0">{formatCr(l.base_price)}</span>
                  </div>
                ))}

              {rightTab === 'sold' &&
                soldLots.map((l) => (
                  <div key={l.id} className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#07090F]/80 border border-slate-800">
                    <span className="text-white truncate">
                      {l.name} → <span className="font-bold text-[#22D3EE]">{l.winning_team_short}</span>
                    </span>
                    <span className="font-mono font-bold text-[#FBBF24] shrink-0">{formatCr(l.sold_price)}</span>
                  </div>
                ))}

              {rightTab === 'unsold' &&
                unsoldLots.map((l) => (
                  <div key={l.id} className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#07090F]/80 border border-slate-800">
                    <span className="text-slate-300 truncate">{l.name}</span>
                    <span className="text-slate-500 font-mono">{formatCr(l.base_price)}</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>

      {nominateModal && (
        <div className="fixed inset-0 z-50 bg-[#07090F]/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="arena-panel-gold w-full max-w-lg rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl text-[#FBBF24] uppercase tracking-wide">Nominate Additional Players</h3>
              <button onClick={() => setNominateModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={nomSearch}
                onChange={(e) => setNomSearch(e.target.value)}
                placeholder="Search master player vault..."
                className="w-full pl-9 pr-3 py-2 rounded-md bg-[#07090F] border border-slate-700 text-xs text-white focus:outline-none focus:border-[#F59E0B]"
              />
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-800 rounded-md border border-slate-700 bg-[#07090F]/80">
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
                      alreadyInPool ? 'opacity-40 cursor-not-allowed' : 'hover:bg-[#1E293B] cursor-pointer'
                    }`}
                  >
                    <div>
                      <div className="text-white font-semibold">{p.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {p.country} · {p.primary_role} · Rtg {p.calculated_rating ?? 'N/A'}
                      </div>
                    </div>
                    <span className="text-[11px] text-[#FBBF24] font-bold font-mono">
                      {alreadyInPool ? 'In Pool' : picked ? 'Selected ✓' : formatCr(p.base_price)}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setNominateModal(false)} className="console-btn-grey px-4 py-2 text-xs cursor-pointer">
                Cancel
              </button>
              <button
                onClick={handleNominateSubmit}
                disabled={nomSelected.length === 0 || busy}
                className="console-btn-yellow px-4 py-2 text-xs cursor-pointer"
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
