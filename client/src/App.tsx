import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import {
  buildInputSource,
  inputSourceForSeat,
  seatsToSendInput,
} from './game/input';
import { interpolateSnapshot } from './game/interpolation';
import { CELL_SIZE, MAZE_HEIGHT, MAZE_WIDTH, renderGame } from './game/render';
import { readSnapshot } from './game/snapshot';
import type { GameSnapshot } from './game/types';
import type { Identity } from 'spacetimedb';
import type { DbConnection } from './module_bindings';
import { connectToSpacetime } from './spacetime/connection';
import { findMembership, watchMembership, type RoomMembership } from './spacetime/room';
import { subscribeToRoom } from './spacetime/subscriptions';

const EMPTY: GameSnapshot = {
  roomCode: '----',
  roundNumber: 1,
  status: 'lobby',
  mode: 'online',
  mazeSeed: 1,
  targetScore: 10,
  tanks: [],
  bullets: [],
  pickups: [],
  events: [],
};

function eventMessage(kind: string, payload: string): string {
  try {
    const data = JSON.parse(payload) as Record<string, unknown>;
    if (kind === 'tank_hit') return `Hit! Seat ${data.hitSeat} was tagged.`;
    if (kind === 'round_reset') return 'Round reset — back to spawns.';
    if (kind === 'match_over') return `Match over! Seat ${data.winnerSeat} wins.`;
    if (kind === 'match_start') return 'Match started!';
    if (kind === 'pickup_claimed') return `Pickup: ${data.type}`;
  } catch {
    // ignore malformed payloads
  }
  return kind;
}

function App() {
  const [displayName, setDisplayName] = useState('Player');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [connection, setConnection] = useState<DbConnection | null>(null);
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [roomId, setRoomId] = useState<bigint | null>(null);
  const [mySeats, setMySeats] = useState<number[]>([]);
  const [snapshot, setSnapshot] = useState<GameSnapshot>(EMPTY);
  const [connected, setConnected] = useState(false);
  const [localMode, setLocalMode] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [subscriptionHandle, setSubscriptionHandle] = useState<{ unsubscribe?: () => void } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const prevSnapshot = useRef<GameSnapshot>(EMPTY);
  const lastEventId = useRef(0);
  const inputSeq = useRef<Record<number, number>>({ 0: 0, 1: 0, 2: 0, 3: 0 });
  const inputPrimary = useMemo(() => buildInputSource(0), []);
  const inputSecondary = useMemo(() => buildInputSource(1), []);
  const inputSeat2 = useMemo(() => buildInputSource(2), []);
  const inputSeat3 = useMemo(() => buildInputSource(3), []);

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

  useEffect(() => {
    const conn = connectToSpacetime((ctx, nextIdentity) => {
      setConnected(true);
      setConnection(ctx);
      setIdentity(nextIdentity);
    });
    setConnection(conn);
    return () => {
      subscriptionHandle?.unsubscribe?.();
      conn.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!connection || identity == null) return;
    return watchMembership(connection, identity, applyMembership);
  }, [connection, identity, applyMembership]);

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
    subscriptionHandle?.unsubscribe?.();
    const next = subscribeToRoom(connection, roomId);
    setSubscriptionHandle(next);
  }, [connection, roomId]);

  useEffect(() => {
    if (!connection) return;
    const interval = window.setInterval(() => {
      const raw = readSnapshot(connection, roomId);
      const blended = interpolateSnapshot(prevSnapshot.current, raw, 0.35);
      prevSnapshot.current = blended;
      setSnapshot(blended);
      if (raw.roomCode !== '----') {
        setRoomCodeInput(raw.roomCode);
      }
      const latest = raw.events[raw.events.length - 1];
      if (latest && latest.id > lastEventId.current) {
        lastEventId.current = latest.id;
        setToast(eventMessage(latest.kind, latest.payload));
      }
    }, 50);
    return () => window.clearInterval(interval);
  }, [connection, roomId]);

  useEffect(() => {
    if (!canvasRef.current) return;
    renderGame(canvasRef.current, snapshot);
  }, [snapshot]);

  useEffect(() => {
    if (!connection || roomId === null || mySeats.length === 0) return;

    const seatsToSend = seatsToSendInput(localMode, mySeats);

    const interval = window.setInterval(() => {
      for (const seat of seatsToSend) {
        const input = inputSourceForSeat(localMode, seat, inputPrimary, inputSecondary).read();
        inputSeq.current[seat] = (inputSeq.current[seat] + 1) % 4_000_000;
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
  }, [connection, roomId, mySeats, localMode, inputPrimary, inputSecondary]);

  useEffect(() => {
    if (!connection || roomId === null) return;
    const onLeave = () => {
      void connection.reducers.leaveRoom({ roomId });
    };
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [connection, roomId]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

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

  return (
    <main className="layout">
      <section className="panel">
        <h1>Tank Trouble Clone</h1>
        <p>SpacetimeDB status: {connected ? 'connected' : 'connecting'}</p>
        <label>
          Display name
          <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
        </label>
        <label>
          Room code
          <input value={roomCodeInput} onChange={(event) => setRoomCodeInput(event.target.value.toUpperCase())} />
        </label>
        <div className="row">
          <button
            onClick={() => {
              if (!connection) return;
              setLocalMode(true);
              void connection.reducers.createRoom({ mode: 'local', targetScore: 10 });
              window.setTimeout(() => {
                if (connection && identity != null) {
                  applyMembership(findMembership(connection, identity));
                }
              }, 200);
            }}
          >
            Create Local Room
          </button>
          <button
            onClick={() => {
              if (!connection) return;
              setLocalMode(false);
              void connection.reducers.createRoom({ mode: 'online', targetScore: 10 });
              window.setTimeout(() => {
                if (connection && identity != null) {
                  applyMembership(findMembership(connection, identity));
                }
              }, 200);
            }}
          >
            Create Online Room
          </button>
        </div>
        <div className="row">
          <button
            onClick={() => {
              if (!connection) return;
              void connection.reducers.joinRoom({ roomCode: roomCodeInput, displayName });
            }}
          >
            Join
          </button>
          <button
            onClick={() => {
              if (!connection || roomId === null) return;
              void connection.reducers.setReady({ roomId, ready: true });
            }}
          >
            Ready
          </button>
        </div>
        <p className="hint">P1: WASD+Space · P2: Arrows+Enter · P3: IJKL+U · P4: Numpad</p>
        <p>Mode: {localMode ? 'local' : 'online'}</p>
        <p>Room: {snapshot.roomCode}</p>
        <p>
          Round {snapshot.roundNumber} · first to {snapshot.targetScore}
        </p>
        <p className={`status status-${snapshot.status}`}>Match status: {snapshot.status}</p>
        {toast ? <p className="toast">{toast}</p> : null}
      </section>
      <section className="panel game-panel">
        <canvas ref={canvasRef} width={MAZE_WIDTH * CELL_SIZE} height={MAZE_HEIGHT * CELL_SIZE} />
        <ul className="scoreboard">
          {snapshot.tanks.map((tank) => (
            <li key={tank.seat}>
              <span className={`seat seat-${tank.seat}`}>{tank.name}</span>: {tank.score}
              {tank.activeUpgrade ? ` · ${tank.activeUpgrade}` : ''}
              {tank.alive ? '' : ' (out)'}
            </li>
          ))}
        </ul>
        {snapshot.status === 'finished' && winnerName ? (
          <div className="overlay">
            <div className="overlay-card">
              <h2>{winnerName} wins!</h2>
              <p>Final score after {snapshot.roundNumber} rounds.</p>
              <button
                className="play-again"
                onClick={() => {
                  if (!connection || roomId === null) return;
                  void connection.reducers.restartMatch({ roomId });
                }}
              >
                Play Again
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </main>
  );
}

export default App;
