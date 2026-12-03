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
    return <div className="max-w-7xl mx-auto px-4 py-12 text-[#94A3B8] text-sm">Connecting to auction floor...</div>;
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
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-5 space-y-4">
      {/* Broadcast Top Bar */}
      <div className="rounded-lg border border-[#243044] bg-[#141B26] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`px-2.5 py-0.5 rounded text-[11px] font-mono font-bold uppercase tracking-wider ${
              room.status === 'live'
                ? 'bg-[#A3E635] text-[#0B0E11]'
                : 'bg-[#1B2433] text-[#F1F5F9] border border-[#243044]'
            }`}
          >
            {room.status === 'live' ? 'Live' : room.status.toUpperCase()}
          </span>
          <div>
            <span className="font-display text-xl font-bold text-[#F1F5F9]">{room.name}</span>
            <span className="ml-2.5 text-xs font-mono text-[#94A3B8]">
              #{room.room_code} · Round {room.round_number}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className={connected ? 'text-[#A3E635] font-medium' : 'text-[#EF4444] font-medium'}>
            {connected ? 'Connected' : 'Reconnecting...'}
          </span>
          <span className="text-[#94A3B8] font-mono">
            Sold: <strong className="text-[#F1F5F9]">{state.checklist.soldCount}</strong> · Unsold:{' '}
            <strong className="text-[#F1F5F9]">{state.checklist.unsoldCount}</strong> · Queue:{' '}
            <strong className="text-[#F1F5F9]">{state.checklist.pendingCount}</strong>
          </span>
          {myTeam && (
            <Link
              to={`/room/${roomId}/team/${myTeam.id}`}
              className="px-3 py-1.5 rounded-md bg-[#0B0E11] hover:bg-[#1B2433] text-[#F1F5F9] font-medium border border-[#243044]"
            >
              My Squad ({myTeam.purchased_count}/{room.squad_size})
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-md bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#EF4444] text-sm flex justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-xs underline cursor-pointer">Dismiss</button>
        </div>
      )}

      {banner && (
        <div
          className={`rounded-lg border p-4 flex items-center justify-between ${
            banner.outcome === 'sold'
              ? 'bg-[#A3E635]/10 border-[#A3E635]/40 text-[#F1F5F9]'
              : 'bg-[#141B26] border-[#243044] text-[#94A3B8]'
          }`}
        >
          <div className="flex items-center gap-3">
            <Gavel className="w-5 h-5 text-[#A3E635]" />
            <div>
              <div className="font-display text-xl font-bold text-[#F1F5F9]">
                {banner.outcome === 'sold'
                  ? `Sold: ${banner.playerName} to ${banner.winningTeamName}`
                  : `Unsold: ${banner.playerName}`}
              </div>
              {banner.outcome === 'sold' && (
                <div className="text-xs font-mono text-[#A3E635]">Hammer Price: {formatCr(banner.soldPrice)}</div>
              )}
            </div>
          </div>
          <button onClick={() => setBanner(null)} className="text-xs underline cursor-pointer">Close</button>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Main Floor (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          {currentLot ? (
            <div className="rounded-lg border border-[#243044] bg-[#141B26] p-6 space-y-5">
              {/* Countdown Strip */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="uppercase tracking-wider text-[#94A3B8] font-mono">
                    Lot #{currentLot.auction_order} · Round {currentLot.round_number}
                  </span>
                  <span
                    className={`font-mono text-lg font-bold tabular-nums ${
                      remainingSec <= 5 ? 'text-[#EF4444]' : 'text-[#A3E635]'
                    }`}
                  >
                    {room.status === 'paused' ? `PAUSED (${remainingSec}s)` : `${remainingSec}s`}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#0B0E11] overflow-hidden">
                  <div
                    style={{ width: `${timerPct}%` }}
                    className={`h-full transition-all duration-200 ${
                      remainingSec <= 5 ? 'bg-[#EF4444]' : 'bg-[#A3E635]'
                    }`}
                  />
                </div>
              </div>

              {/* Player Info & Bid Box */}
              <div className="grid md:grid-cols-12 gap-5 items-center">
                <div className="md:col-span-7 flex items-start gap-4">
                  <PlayerAvatar player={currentLot} size="xl" />
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2 py-0.5 rounded bg-[#1B2433] font-medium text-[#F1F5F9]">
                        {currentLot.country}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#1B2433] font-medium text-[#A3E635]">
                        {currentLot.primary_role}
                      </span>
                      <span className="text-[#94A3B8]">
                        {currentLot.player_status} ({currentLot.career_start || '?'}–{currentLot.career_end || '?'})
                      </span>
                    </div>
                    <h2 className="font-display text-3xl md:text-4xl font-bold text-[#F1F5F9] leading-tight">
                      {currentLot.name}
                    </h2>
                    <div className="flex items-center gap-4 text-xs text-[#94A3B8] pt-1">
                      <span>
                        Rating:{' '}
                        <strong className="text-[#A3E635] font-mono text-sm">
                          {currentLot.calculated_rating ?? 'N/A'}
                        </strong>{' '}
                        <span>({currentLot.rating_breakdown?.confidenceLabel || 'N/A'})</span>
                      </span>
                      <span>
                        Base Price:{' '}
                        <strong className="text-[#F1F5F9] font-mono">{formatCr(currentLot.base_price)}</strong>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="md:col-span-5 rounded-md border border-[#243044] bg-[#0B0E11] p-4 space-y-2 text-center">
                  <div className="text-[11px] uppercase tracking-wider text-[#94A3B8] font-semibold">
                    {currentLot.current_bid !== null ? 'Current Highest Bid' : 'Opening Base Price'}
                  </div>
                  <div className="font-mono text-3xl font-bold text-[#A3E635] tabular-nums">
                    {formatCr(currentLot.current_bid ?? currentLot.base_price)}
                  </div>
                  {currentLot.current_bidder_team_id ? (
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-[#141B26] border border-[#243044] text-xs font-semibold text-[#F1F5F9]">
                      <span
                        className="w-2.5 h-2.5 rounded-sm"
                        style={{ backgroundColor: currentLot.current_bidder_color }}
                      />
                      {currentLot.current_bidder_name} ({currentLot.current_bidder_short})
                    </div>
                  ) : (
                    <div className="text-xs text-[#64748B]">No bids placed yet</div>
                  )}
                  <div className="text-[11px] text-[#64748B] pt-1">
                    Increment: {formatCr(room.bid_increment)} · Anti-snipe: +{room.anti_snipe_seconds}s
                  </div>
                </div>
              </div>

              {/* Career Statistics Table */}
              <div className="overflow-x-auto rounded-md border border-[#243044]">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#1B2433] text-[#94A3B8] uppercase border-b border-[#243044]">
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
                  <tbody className="divide-y divide-[#243044] bg-[#0B0E11]">
                    {(currentLot.stats || []).map((s) => (
                      <tr key={s.id}>
                        <td className="px-3 py-1.5 font-semibold text-[#F1F5F9]">{s.format}</td>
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

              {/* Bidding Controls */}
              {myTeam && (
                <div className="rounded-md border border-[#243044] bg-[#0B0E11] p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="text-xs space-y-0.5">
                    <div className="font-semibold text-[#F1F5F9]">
                      {myTeam.team_name} ({myTeam.short_name})
                    </div>
                    <div className="text-[#94A3B8]">
                      Purse: <strong className="text-[#A3E635] font-mono">{formatCr(myTeam.remaining_purse)}</strong> ·
                      Slots Left: <strong className="text-[#F1F5F9]">{myTeam.remaining_slots}</strong> · Max Bid:{' '}
                      <strong className="text-[#F1F5F9] font-mono">{formatCr(myTeam.max_bid_allowed)}</strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => placeBid(minNextBid)}
                      disabled={busy || !canBid}
                      className="px-5 py-2.5 rounded-md bg-[#A3E635] hover:bg-[#BEF264] disabled:opacity-40 text-[#0B0E11] font-semibold text-sm flex items-center gap-2 cursor-pointer"
                    >
                      <Gavel className="w-4 h-4" />
                      {isHighestBidder ? 'Highest Bidder' : `Bid ${formatCr(minNextBid)}`}
                    </button>
                    <button
                      onClick={() => placeBid(minNextBid + Number(room.bid_increment))}
                      disabled={busy || !canBid || minNextBid + Number(room.bid_increment) > myTeam.max_bid_allowed}
                      className="px-3 py-2.5 rounded-md bg-[#1B2433] hover:bg-[#243044] disabled:opacity-40 text-xs font-mono text-[#F1F5F9] border border-[#2D3B52] cursor-pointer"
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
                        className="w-24 px-2.5 py-2 rounded-md bg-[#141B26] border border-[#243044] text-xs font-mono text-[#F1F5F9]"
                      />
                      <button
                        onClick={() => customBid && placeBid(Number(customBid))}
                        disabled={busy || !canBid || !customBid}
                        className="px-3 py-2 rounded-md bg-[#1B2433] hover:bg-[#243044] border border-[#2D3B52] disabled:opacity-40 text-[#F1F5F9] font-semibold text-xs cursor-pointer"
                      >
                        Bid
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-[#243044] bg-[#141B26] p-8 text-center space-y-4">
              <Gavel className="w-8 h-8 text-[#A3E635] mx-auto" />
              <h2 className="font-display text-2xl font-bold text-[#F1F5F9]">
                {state.checklist.pendingCount > 0 ? 'Ready for Next Player' : 'Auction Queue Completed'}
              </h2>
              <p className="text-sm text-[#94A3B8] max-w-lg mx-auto">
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
                  className="px-6 py-2.5 rounded-md bg-[#A3E635] hover:bg-[#BEF264] text-[#0B0E11] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <SkipForward className="w-4 h-4" /> Introduce Next Player
                </button>
              )}
            </div>
          )}

          {/* Host Controls & Checklist */}
          {isHost && (
            <div className="rounded-lg border border-[#243044] bg-[#141B26] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-lg font-bold text-[#F1F5F9]">Host Auction Controls</h3>
                <div className="flex flex-wrap gap-2">
                  {!currentLot && state.checklist.pendingCount > 0 && (
                    <button
                      onClick={() => hostAction('next-lot')}
                      disabled={busy}
                      className="px-3.5 py-2 rounded-md bg-[#A3E635] hover:bg-[#BEF264] text-[#0B0E11] font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <SkipForward className="w-3.5 h-3.5" /> Next Player
                    </button>
                  )}
                  {currentLot && (
                    <button
                      onClick={() => hostAction('resolve-lot')}
                      disabled={busy}
                      className="px-3.5 py-2 rounded-md bg-[#1B2433] hover:bg-[#243044] border border-[#2D3B52] text-[#F1F5F9] font-medium text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Gavel className="w-3.5 h-3.5 text-[#A3E635]" /> Hammer Now
                    </button>
                  )}
                  {room.status === 'live' ? (
                    <button
                      onClick={() => hostAction('pause')}
                      disabled={busy}
                      className="px-3.5 py-2 rounded-md bg-[#0B0E11] hover:bg-[#1B2433] border border-[#243044] text-xs text-[#F1F5F9] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Pause className="w-3.5 h-3.5" /> Pause
                    </button>
                  ) : room.status === 'paused' ? (
                    <button
                      onClick={() => hostAction('resume')}
                      disabled={busy}
                      className="px-3.5 py-2 rounded-md bg-[#A3E635] hover:bg-[#BEF264] text-xs text-[#0B0E11] font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" /> Resume
                    </button>
                  ) : null}
                  {!currentLot && state.checklist.unsoldCount > 0 && (
                    <button
                      onClick={() => hostAction('round2')}
                      disabled={busy}
                      className="px-3.5 py-2 rounded-md bg-[#0B0E11] hover:bg-[#1B2433] text-[#F1F5F9] border border-[#243044] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Re-Auction Unsold ({state.checklist.unsoldCount})
                    </button>
                  )}
                  {!currentLot && !state.checklist.allSlotsFilled && (
                    <button
                      onClick={() => setNominateModal(true)}
                      className="px-3.5 py-2 rounded-md bg-[#0B0E11] hover:bg-[#1B2433] text-xs text-[#F1F5F9] border border-[#243044] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Nominate Extra Players
                    </button>
                  )}
                  <button
                    onClick={() => hostAction('finalize')}
                    disabled={busy || !state.checklist.canFinalize}
                    className="px-4 py-2 rounded-md bg-[#A3E635] hover:bg-[#BEF264] disabled:opacity-40 text-[#0B0E11] font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Finalize → Playing XI
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3 pt-3 border-t border-[#243044] text-xs text-[#94A3B8]">
                <div className="flex items-center gap-2">
                  {state.checklist.allSlotsFilled ? (
                    <CheckCircle2 className="w-4 h-4 text-[#A3E635] shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-[#94A3B8] shrink-0" />
                  )}
                  <span>
                    Squads Filled:{' '}
                    <strong className="text-[#F1F5F9]">
                      {state.teams.filter((t) => t.purchased_count === room.squad_size).length}/8 teams at {room.squad_size}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#94A3B8] shrink-0" />
                  <span>Open Slots Remaining: <strong className="text-[#F1F5F9]">{state.checklist.totalSlotsRemaining}</strong></span>
                </div>
                <div className="flex items-center gap-2">
                  <Gavel className="w-4 h-4 text-[#94A3B8] shrink-0" />
                  <span>
                    Pending: <strong className="text-[#F1F5F9]">{state.checklist.pendingCount}</strong> · Unsold:{' '}
                    <strong className="text-[#F1F5F9]">{state.checklist.unsoldCount}</strong>
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Purses + Tabs (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-lg border border-[#243044] bg-[#141B26] p-4 space-y-3">
            <h3 className="font-display text-lg font-bold text-[#F1F5F9]">Franchise Purses</h3>
            <div className="space-y-1.5">
              {state.teams.map((t) => {
                const isLeading = currentLot?.current_bidder_team_id === t.id;
                return (
                  <Link
                    key={t.id}
                    to={`/room/${roomId}/team/${t.id}`}
                    className={`block rounded-md border p-2.5 transition-colors ${
                      isLeading
                        ? 'border-[#A3E635] bg-[#A3E635]/10'
                        : 'border-[#243044] bg-[#0B0E11] hover:border-[#364761]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: t.color }} />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#F1F5F9] truncate">
                            {t.team_name}
                            {isLeading && (
                              <span className="text-[10px] text-[#A3E635] font-bold ml-1.5 uppercase">Leading</span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#94A3B8] truncate">
                            {t.owner_display_name || 'Unclaimed'}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-xs font-semibold text-[#A3E635]">
                          {formatCr(t.remaining_purse)}
                        </div>
                        <div className="text-[11px] text-[#94A3B8] font-mono">
                          {t.purchased_count}/{room.squad_size} ({t.remaining_slots} left)
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="rounded-lg border border-[#243044] bg-[#141B26] p-4 space-y-3">
            <div className="grid grid-cols-4 gap-1 p-1 rounded-md bg-[#0B0E11] text-[11px]">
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
                    rightTab === k ? 'bg-[#1B2433] text-[#A3E635] font-semibold' : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="max-h-64 overflow-y-auto space-y-1.5 text-xs">
              {rightTab === 'bids' &&
                ((currentLot?.bids || []).length === 0 ? (
                  <p className="text-[#64748B] py-4 text-center">No bids on current lot yet.</p>
                ) : (
                  currentLot.bids.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between px-2.5 py-2 rounded bg-[#0B0E11] border border-[#243044]"
                    >
                      <span className="font-medium text-[#F1F5F9]">{b.team_name}</span>
                      <span className="font-mono font-semibold text-[#A3E635]">{formatCr(b.bid_amount)}</span>
                    </div>
                  ))
                ))}

              {rightTab === 'queue' &&
                pendingLots.slice(0, 40).map((l) => (
                  <div key={l.id} className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#0B0E11]">
                    <span className="text-[#F1F5F9] truncate">
                      #{l.auction_order} {l.name} <span className="text-[#94A3B8]">({l.primary_role})</span>
                    </span>
                    <span className="font-mono text-[#94A3B8] shrink-0">{formatCr(l.base_price)}</span>
                  </div>
                ))}

              {rightTab === 'sold' &&
                soldLots.map((l) => (
                  <div key={l.id} className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#0B0E11]">
                    <span className="text-[#F1F5F9] truncate">
                      {l.name} → <span className="font-medium text-[#94A3B8]">{l.winning_team_short}</span>
                    </span>
                    <span className="font-mono font-semibold text-[#A3E635] shrink-0">{formatCr(l.sold_price)}</span>
                  </div>
                ))}

              {rightTab === 'unsold' &&
                unsoldLots.map((l) => (
                  <div key={l.id} className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#0B0E11]">
                    <span className="text-[#94A3B8] truncate">{l.name}</span>
                    <span className="text-[#64748B] font-mono">{formatCr(l.base_price)}</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>

      {nominateModal && (
        <div className="fixed inset-0 z-50 bg-[#0B0E11]/80 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-lg border border-[#243044] bg-[#141B26] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-[#F1F5F9]">Nominate Additional Players</h3>
              <button onClick={() => setNominateModal(false)} className="text-[#94A3B8]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-2.5" />
              <input
                value={nomSearch}
                onChange={(e) => setNomSearch(e.target.value)}
                placeholder="Search master player almanac..."
                className="w-full pl-9 pr-3 py-2 rounded-md bg-[#0B0E11] border border-[#243044] text-xs text-[#F1F5F9]"
              />
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-[#243044] rounded-md border border-[#243044] bg-[#0B0E11]">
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
                      alreadyInPool ? 'opacity-40 cursor-not-allowed' : 'hover:bg-[#141B26] cursor-pointer'
                    }`}
                  >
                    <div>
                      <div className="text-[#F1F5F9] font-medium">{p.name}</div>
                      <div className="text-[11px] text-[#94A3B8]">
                        {p.country} · {p.primary_role} · Rtg {p.calculated_rating ?? 'N/A'}
                      </div>
                    </div>
                    <span className="text-[11px] text-[#A3E635] font-medium">
                      {alreadyInPool ? 'In Pool' : picked ? 'Selected ✓' : formatCr(p.base_price)}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setNominateModal(false)} className="px-4 py-2 rounded-md bg-[#1B2433] text-xs">
                Cancel
              </button>
              <button
                onClick={handleNominateSubmit}
                disabled={nomSelected.length === 0 || busy}
                className="px-4 py-2 rounded-md bg-[#A3E635] text-[#0B0E11] font-semibold text-xs cursor-pointer"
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
