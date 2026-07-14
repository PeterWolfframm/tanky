import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import { messageForEvent, type AnnouncerMessage } from './game/announcer';
import { buildInputSource, inputSourceForSeat, seatsToSendInput } from './game/input';
import { interpolateSnapshot } from './game/interpolation';
import { CELL_SIZE, createRenderer, MAZE_HEIGHT, MAZE_WIDTH } from './game/render';
import { readOwnStats, readSnapshot } from './game/snapshot';
import { createSoundEngine } from './game/sound';
import type { GameSnapshot, PlayerStatsView } from './game/types';
import type { Identity } from 'spacetimedb';
import type { DbConnection } from './module_bindings';
import { connectToSpacetime } from './spacetime/connection';
import { findMembership, watchMembership, type RoomMembership } from './spacetime/room';
import { subscribeToOwnStats, subscribeToRoom } from './spacetime/subscriptions';

const EMPTY: GameSnapshot = {
  roomCode: '----',
  roundNumber: 1,
  status: 'lobby',
  mode: 'online',
  mazeSeed: 1,
  targetScore: 10,
  phaseEndsAtMicros: 0,
  nowMicros: 0,
  tanks: [],
  bullets: [],
  pickups: [],
  events: [],
  seats: [],
};

const TARGET_SCORE_OPTIONS = [5, 10, 15, 20];

const TANK_COLOR_CLASS: Record<number, string> = {
  0: 'seat-0',
  1: 'seat-1',
  2: 'seat-2',
  3: 'seat-3',
};

const UPGRADE_LABELS: Record<string, string> = {
  rapid_fire: '\u26A1 Rapid Fire',
  shield: '\u26E8 Shield',
  spread: '\u2733 Spread',
  speed_boost: '\u2B06 Speed',
  mega_bounce: '\u25C9 Mega Bounce',
};

function App() {
  const [displayName, setDisplayName] = useState('Player');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [targetScore, setTargetScore] = useState(10);
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [roomId, setRoomId] = useState<bigint | null>(null);
  const [mySeats, setMySeats] = useState<number[]>([]);
  const [snapshot, setSnapshot] = useState<GameSnapshot>(EMPTY);
  const [connected, setConnected] = useState(false);
  const [localMode, setLocalMode] = useState(true);
  const [feed, setFeed] = useState<AnnouncerMessage[]>([]);
  const [banner, setBanner] = useState<AnnouncerMessage | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [ownStats, setOwnStats] = useState<PlayerStatsView | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const subscriptionHandleRef = useRef<{ unsubscribe?: () => void } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const snapshotRef = useRef<GameSnapshot>(EMPTY);
  const prevSnapshot = useRef<GameSnapshot>(EMPTY);
  const lastEventId = useRef(0);
  const bannerTimer = useRef<number | null>(null);
  const inputSeq = useRef<Record<number, number>>({ 0: 0, 1: 0, 2: 0, 3: 0 });
  const inputPrimary = useMemo(() => buildInputSource(0), []);
  const inputSecondary = useMemo(() => buildInputSource(1), []);
  const inputSeat2 = useMemo(() => buildInputSource(2), []);
  const inputSeat3 = useMemo(() => buildInputSource(3), []);
  const renderer = useMemo(() => createRenderer(), []);
  const sound = useMemo(() => createSoundEngine(), []);

  useEffect(() => {
    sound.setEnabled(soundOn);
  }, [sound, soundOn]);

  const applyMembership = useCallback((membership: RoomMembership | null) => {
    if (!membership) {
      setRoomId(null);
      setMySeats([]);
      return;
    }
    setRoomId(membership.roomId);
    setMySeats(membership.seats);
    setLocalMode(membership.mode === 'local');
  }, []);

  const [connection] = useState<DbConnection>(() =>
    connectToSpacetime((_ctx, nextIdentity) => {
      setConnected(true);
      setIdentity(nextIdentity);
    })
  );

  useEffect(() => {
    return () => {
      subscriptionHandleRef.current?.unsubscribe?.();
      connection.disconnect();
    };
  }, [connection]);

  useEffect(() => {
    if (!connection || identity == null) return;
    return watchMembership(connection, identity, applyMembership);
  }, [connection, identity, applyMembership]);

  useEffect(() => {
    if (!connection || identity == null) return;
    const handle = subscribeToOwnStats(connection, identity);
    return () => handle.unsubscribe?.();
  }, [connection, identity]);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      inputPrimary.onKeyDown(event);
      inputSecondary.onKeyDown(event);
      inputSeat2.onKeyDown(event);
      inputSeat3.onKeyDown(event);
    };
    const up = (event: KeyboardEvent) => {
      inputPrimary.onKeyUp(event);
      inputSecondary.onKeyUp(event);
      inputSeat2.onKeyUp(event);
      inputSeat3.onKeyUp(event);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [inputPrimary, inputSecondary, inputSeat2, inputSeat3]);

  useEffect(() => {
    if (!connection) return;
    subscriptionHandleRef.current?.unsubscribe?.();
    subscriptionHandleRef.current = subscribeToRoom(connection, roomId);
  }, [connection, roomId]);

  useEffect(() => {
    if (!connection) return;
    const interval = window.setInterval(() => {
      const raw = readSnapshot(connection, roomId);
      const blended = interpolateSnapshot(prevSnapshot.current, raw, 0.35);
      prevSnapshot.current = blended;
      snapshotRef.current = blended;
      setSnapshot(blended);
      setOwnStats(readOwnStats(connection, identity));
      if (raw.roomCode !== '----') {
        setRoomCodeInput(raw.roomCode);
      }

      const newEvents = raw.events.filter((event) => event.id > lastEventId.current);
      if (newEvents.length > 0) {
        lastEventId.current = raw.events[raw.events.length - 1].id;
        const messages = newEvents
          .map((event) => messageForEvent(event, raw.tanks))
          .filter((message): message is AnnouncerMessage => message !== null);
        if (messages.length > 0) {
          setFeed((prev) => [...prev, ...messages].slice(-6));
          for (const message of messages) {
            if (message.tone === 'streak' || message.tone === 'win') {
              setBanner(message);
              if (bannerTimer.current) window.clearTimeout(bannerTimer.current);
              bannerTimer.current = window.setTimeout(() => setBanner(null), 2600);
            }
            if (message.tone === 'hit') sound.hit();
            if (message.tone === 'pickup') sound.pickup();
            if (message.tone === 'win') sound.win();
            if (message.tone === 'info' && message.text === 'Fight!') sound.matchStart();
          }
        }
      }
    }, 50);
    return () => window.clearInterval(interval);
  }, [connection, roomId, identity, sound]);

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      if (canvasRef.current) {
        renderer.render(canvasRef.current, snapshotRef.current);
      }
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [renderer]);

  const prevAliveBySeat = useRef<Map<number, boolean>>(new Map());
  useEffect(() => {
    for (const tank of snapshot.tanks) {
      const wasAlive = prevAliveBySeat.current.get(tank.seat);
      if (wasAlive && !tank.alive) sound.explosion();
      prevAliveBySeat.current.set(tank.seat, tank.alive);
    }
  }, [snapshot.tanks, sound]);

  const prevFiring = useRef<Record<number, boolean>>({});
  useEffect(() => {
    if (!connection || roomId === null || mySeats.length === 0) return;
    const seatsToSend = seatsToSendInput(localMode, mySeats);

    const interval = window.setInterval(() => {
      for (const seat of seatsToSend) {
        const input = inputSourceForSeat(localMode, seat, inputPrimary, inputSecondary).read();
        inputSeq.current[seat] = (inputSeq.current[seat] + 1) % 4_000_000;
        if (input.firing && !prevFiring.current[seat]) sound.fire();
        prevFiring.current[seat] = input.firing;
        void connection.reducers.submitInput({
          roomId,
          seat,
          inputSeq: inputSeq.current[seat],
          turnDir: input.turnDir,
          throttle: input.throttle,
          firing: input.firing,
        });
      }
    }, 80);
    return () => window.clearInterval(interval);
  }, [connection, roomId, mySeats, localMode, inputPrimary, inputSecondary, sound]);

  useEffect(() => {
    if (!connection || roomId === null) return;
    const onLeave = () => {
      void connection.reducers.leaveRoom({ roomId });
    };
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [connection, roomId]);

  const winnerSeat = useMemo(() => {
    if (snapshot.status !== 'finished') return null;
    const matchOver = [...snapshot.events].reverse().find((event) => event.kind === 'match_over');
    if (!matchOver) return null;
    try {
      return Number(JSON.parse(matchOver.payload).winnerSeat);
    } catch {
      return null;
    }
  }, [snapshot.status, snapshot.events]);

  const winnerName =
    winnerSeat !== null
      ? snapshot.tanks.find((tank) => tank.seat === winnerSeat)?.name ?? `P${winnerSeat + 1}`
      : null;

  const createRoom = (mode: 'local' | 'online') => {
    if (!connection) return;
    setErrorMessage(null);
    setLocalMode(mode === 'local');
    void connection.reducers.createRoom({ mode, targetScore }).catch((err: unknown) => {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to create room');
    });
    window.setTimeout(() => {
      if (connection && identity != null) {
        applyMembership(findMembership(connection, identity));
      }
    }, 200);
  };

  const joinRoom = () => {
    if (!connection) return;
    setErrorMessage(null);
    void connection.reducers.joinRoom({ roomCode: roomCodeInput.trim().toUpperCase(), displayName }).catch(
      (err: unknown) => setErrorMessage(err instanceof Error ? err.message : 'Failed to join room')
    );
  };

  const myPlayerSeats = snapshot.seats.filter((seat) => mySeats.includes(seat.seat));
  const allReady = snapshot.seats.length >= 2 && snapshot.seats.every((seat) => seat.ready);
  const iAmReady = myPlayerSeats.some((seat) => seat.ready);

  return (
    <main className="layout">
      <header className="topbar">
        <div className="brand">
          <span className="brand-icon">{'\u{1F6A9}'}</span>
          <h1>Tank Trouble</h1>
        </div>
        <div className="topbar-right">
          <span className={`conn-pill ${connected ? 'conn-ok' : 'conn-pending'}`}>
            {connected ? 'Connected' : 'Connecting…'}
          </span>
          <button className="icon-btn" onClick={() => setSoundOn((value) => !value)} title="Toggle sound">
            {soundOn ? '\u{1F50A}' : '\u{1F507}'}
          </button>
        </div>
      </header>

      {errorMessage ? <div className="error-banner">{errorMessage}</div> : null}

      {roomId === null ? (
        <section className="menu">
          <div className="menu-card">
            <h2>Play</h2>
            <label className="field">
              Display name
              <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={16} />
            </label>
            <label className="field">
              Target score
              <select value={targetScore} onChange={(event) => setTargetScore(Number(event.target.value))}>
                {TARGET_SCORE_OPTIONS.map((score) => (
                  <option key={score} value={score}>
                    First to {score}
                  </option>
                ))}
              </select>
            </label>
            <div className="mode-cards">
              <button className="mode-card" onClick={() => createRoom('local')}>
                <span className="mode-icon">{'\u{1F3AE}'}</span>
                <span className="mode-title">Local Play</span>
                <span className="mode-desc">Same keyboard, 2-4 players, add bots to fill seats</span>
              </button>
              <button className="mode-card" onClick={() => createRoom('online')}>
                <span className="mode-icon">{'\u{1F310}'}</span>
                <span className="mode-title">Host Online</span>
                <span className="mode-desc">Get a room code and invite friends</span>
              </button>
            </div>
            <div className="join-row">
              <input
                className="room-code-input"
                placeholder="ROOM CODE"
                value={roomCodeInput}
                onChange={(event) => setRoomCodeInput(event.target.value.toUpperCase())}
                maxLength={4}
              />
              <button onClick={joinRoom}>Join</button>
            </div>
          </div>

          <div className="menu-card">
            <h2>Controls</h2>
            <ul className="controls-list">
              <li><span className="seat-0">P1</span> WASD + Space</li>
              <li><span className="seat-1">P2</span> Arrows + Enter</li>
              <li><span className="seat-2">P3</span> IJKL + U</li>
              <li><span className="seat-3">P4</span> Numpad 8456 + 0</li>
            </ul>
            <p className="hint">Online players always drive with WASD + Space, whichever seat they land on.</p>
            {ownStats ? (
              <div className="stats-panel">
                <h3>Your career</h3>
                <div className="stats-grid">
                  <div><strong>{ownStats.gamesPlayed}</strong><span>games</span></div>
                  <div><strong>{ownStats.wins}</strong><span>wins</span></div>
                  <div><strong>{ownStats.kills}</strong><span>kills</span></div>
                  <div><strong>{ownStats.bestStreak}</strong><span>best streak</span></div>
                </div>
              </div>
            ) : null}
          </div>
        </section>
      ) : snapshot.status === 'lobby' ? (
        <section className="lobby">
          <div className="lobby-card">
            <h2>Room {snapshot.roomCode}</h2>
            <p className="hint">Share this code so friends can join, or add bots to practice solo.</p>
            <ul className="seat-list">
              {snapshot.seats.map((seat) => (
                <li key={seat.seat} className={`seat-row ${TANK_COLOR_CLASS[seat.seat] ?? ''}`}>
                  <span className="seat-name">
                    {seat.isBot ? '\u{1F916} ' : ''}
                    {seat.name}
                  </span>
                  <span className={`seat-status ${seat.ready ? 'ready' : 'not-ready'}`}>
                    {seat.ready ? 'Ready' : 'Waiting'}
                  </span>
                  {seat.isBot ? (
                    <button
                      className="mini-btn"
                      onClick={() => connection && void connection.reducers.removeBot({ roomId, seat: seat.seat })}
                    >
                      Remove
                    </button>
                  ) : null}
                </li>
              ))}
              {Array.from({ length: Math.max(0, 4 - snapshot.seats.length) }).map((_unused, index) => (
                <li key={`empty-${index}`} className="seat-row empty">
                  <span className="seat-name">Open seat</span>
                </li>
              ))}
            </ul>
            <div className="row">
              <button
                disabled={snapshot.seats.length >= 4}
                onClick={() => connection && void connection.reducers.addBot({ roomId })}
              >
                + Add Bot
              </button>
              <button
                className={iAmReady ? 'secondary' : ''}
                onClick={() => connection && void connection.reducers.setReady({ roomId, ready: !iAmReady })}
              >
                {iAmReady ? 'Not Ready' : "I'm Ready"}
              </button>
              <button
                className="primary"
                disabled={snapshot.seats.length < 2}
                onClick={() => connection && void connection.reducers.startMatch({ roomId })}
              >
                Start Match
              </button>
              <button className="danger" onClick={() => connection && void connection.reducers.leaveRoom({ roomId })}>
                Leave
              </button>
            </div>
            {allReady ? <p className="hint ready-hint">Everyone is ready — starting shortly!</p> : null}
          </div>
        </section>
      ) : (
        <section className="game-section">
          <div className="game-panel">
            <canvas ref={canvasRef} width={MAZE_WIDTH * CELL_SIZE} height={MAZE_HEIGHT * CELL_SIZE} />
            {banner ? <div className={`banner banner-${banner.tone}`}>{banner.text}</div> : null}
            <ul className="kill-feed">
              {feed.map((message) => (
                <li key={message.id} className={`feed-item feed-${message.tone}`}>
                  {message.text}
                </li>
              ))}
            </ul>
            {snapshot.status === 'finished' && winnerName ? (
              <div className="overlay">
                <div className="overlay-card">
                  <h2>{winnerName} wins!</h2>
                  <p>Final score after {snapshot.roundNumber} rounds.</p>
                  <div className="row">
                    <button
                      className="play-again"
                      onClick={() => connection && void connection.reducers.restartMatch({ roomId })}
                    >
                      Play Again
                    </button>
                    <button
                      className="danger"
                      onClick={() => connection && void connection.reducers.leaveRoom({ roomId })}
                    >
                      Leave
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
            <div className="touch-controls">
              <div className="touch-dpad">
                <button
                  className="touch-btn"
                  onPointerDown={() => inputPrimary.setTouch('up', true)}
                  onPointerUp={() => inputPrimary.setTouch('up', false)}
                  onPointerLeave={() => inputPrimary.setTouch('up', false)}
                >
                  {'\u25B2'}
                </button>
                <div className="touch-dpad-row">
                  <button
                    className="touch-btn"
                    onPointerDown={() => inputPrimary.setTouch('left', true)}
                    onPointerUp={() => inputPrimary.setTouch('left', false)}
                    onPointerLeave={() => inputPrimary.setTouch('left', false)}
                  >
                    {'\u25C0'}
                  </button>
                  <button
                    className="touch-btn"
                    onPointerDown={() => inputPrimary.setTouch('down', true)}
                    onPointerUp={() => inputPrimary.setTouch('down', false)}
                    onPointerLeave={() => inputPrimary.setTouch('down', false)}
                  >
                    {'\u25BC'}
                  </button>
                  <button
                    className="touch-btn"
                    onPointerDown={() => inputPrimary.setTouch('right', true)}
                    onPointerUp={() => inputPrimary.setTouch('right', false)}
                    onPointerLeave={() => inputPrimary.setTouch('right', false)}
                  >
                    {'\u25B6'}
                  </button>
                </div>
              </div>
              <button
                className="touch-fire"
                onPointerDown={() => inputPrimary.setTouch('fire', true)}
                onPointerUp={() => inputPrimary.setTouch('fire', false)}
                onPointerLeave={() => inputPrimary.setTouch('fire', false)}
              >
                FIRE
              </button>
            </div>
          </div>
          <aside className="sidebar">
            <div className="room-info">
              <span className="room-code-badge">{snapshot.roomCode}</span>
              <span>Round {snapshot.roundNumber} · first to {snapshot.targetScore}</span>
            </div>
            <ul className="scoreboard">
              {snapshot.tanks.map((tank) => (
                <li key={tank.seat} className={`score-row ${TANK_COLOR_CLASS[tank.seat] ?? ''} ${!tank.alive ? 'down' : ''}`}>
                  <span className="score-name">
                    {tank.isBot ? '\u{1F916} ' : ''}
                    {tank.name}
                  </span>
                  <span className="score-value">{tank.score}</span>
                  {tank.activeUpgrade ? (
                    <span className="score-upgrade">{UPGRADE_LABELS[tank.activeUpgrade] ?? tank.activeUpgrade}</span>
                  ) : null}
                  {tank.streak >= 2 ? <span className="score-streak">🔥{tank.streak}</span> : null}
                  {!tank.alive ? <span className="score-out">out</span> : null}
                </li>
              ))}
            </ul>
            <button className="danger full-width" onClick={() => connection && void connection.reducers.leaveRoom({ roomId })}>
              Leave Match
            </button>
          </aside>
        </section>
      )}
    </main>
  );
}

export default App;
