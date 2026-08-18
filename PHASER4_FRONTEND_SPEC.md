# Front-End Spec — Tank Trouble Clone

Brief for rebuilding the game front-end. Same SpacetimeDB client/server
contract as today. Ground truth is what already runs in
`client/src/game/*` and `client/src/App.tsx`.

---

## 1. What this game is

A **Tank Trouble**-style top-down 2D maze tank shooter. Two tanks (or up to
four) spawn in the corners of a procedurally generated maze, drive around
with tank-style rotate+throttle controls, and fire ricocheting bullets at
each other. First to the target score wins the round/match. Supports:

- **Local mode**: 2 players sharing one keyboard (up to 4 with extra bindings).
- **Online mode**: up to 4 players in a shared room via a 4-character room code.

The **server is fully authoritative** (SpacetimeDB TypeScript module,
`server/src/reducers.ts` + `server/src/game_logic.ts`). It runs a 20 Hz
(`TICK_MICROS = 50_000n`) simulation tick: movement, collision, bullet
bounces, hit detection, scoring, pickup spawns/expiry, round/match
transitions. The client is a view + input layer — it does not run
authoritative physics.

---

## 2. Data contract (already defined, do not change)

The client receives a `GameSnapshot` from the SpacetimeDB local cache
(`client/src/game/snapshot.ts::readSnapshot`). Reuse these types
(`client/src/game/types.ts`) as-is:

```ts
export type TankView = {
  seat: number;           // 0-3, stable seat index, drives color/spawn/controls
  x: number;              // world units (maze cells, NOT pixels — multiply by CELL_SIZE)
  y: number;
  rotation: number;       // radians
  alive: boolean;
  score: number;
  name: string;
  activeUpgrade: string;  // '' | 'rapid_fire' | 'shield' | 'spread'
};

export type BulletView = { id: number; x: number; y: number };

export type PickupView = { id: number; x: number; y: number; pickupType: string };

export type RoundEventView = { id: number; kind: string; payload: string };
// kind ∈ 'match_start' | 'round_reset' | 'tank_hit' | 'match_over' | 'pickup_claimed'
// payload is a JSON string, e.g. '{"hitSeat":1,"ownerSeat":0}', '{"winnerSeat":2}',
// '{"seat":0,"type":"shield"}'

export type GameSnapshot = {
  roomCode: string;
  roundNumber: number;
  status: string;         // 'lobby' | 'playing' | 'finished'
  mode: string;            // 'local' | 'online'
  mazeSeed: number;
  targetScore: number;
  tanks: TankView[];
  bullets: BulletView[];
  pickups: PickupView[];
  events: RoundEventView[];
};

export type PlayerInput = {
  turnDir: -1 | 0 | 1;   // -1 left, 1 right
  throttle: -1 | 0 | 1;  // 1 forward, -1 reverse
  firing: boolean;
};
```

`readSnapshot(connection, roomId)` builds this from SpacetimeDB tables
(`rooms`, `roomPlayers`, `tanks`, `bullets`, `pickups`, `roundEvents`)
subscribed via `client/src/spacetime/subscriptions.ts`. Reuse `readSnapshot`,
the generated `module_bindings`, and `spacetime/connection.ts` +
`spacetime/room.ts`. `EMPTY` fallback snapshot: `roomCode:'----'`,
`status:'lobby'`, `mazeSeed:42`, `targetScore:10`, empty arrays.

---

## 3. Maze generation (must match the server)

`client/src/game/maze.ts` (mirrored in `server/src/game_logic.ts::buildMaze`):

```ts
export const MAZE_WIDTH = 19;
export const MAZE_HEIGHT = 13;
export const CELL_SIZE = 32;   // px per cell
export type Cell = 0 | 1;      // 1 = wall, 0 = open

// Seeded LCG — NOT Math.random. Must reproduce identically from `mazeSeed`.
const LCG_A = 1_664_525, LCG_C = 1_013_904_223, LCG_M = 0xffff_ffff;
function lcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => { state = (LCG_A * state + LCG_C) & LCG_M; return state / LCG_M; };
}

function buildMaze(seed: number): Cell[][] {
  // Border ring (x/y == 0 or MAX-1) is always wall.
  // Interior: wall iff (x%2===0 && y%2===0 && rnd() > 0.42), else open.
  // Then force these cells open regardless (spawn lanes):
  //   Seat 0 (top-left):     [1][1], [1][2]
  //   Seat 1 (top-right):    [1][W-2], [1][W-3]
  //   Seat 2 (bottom-left):  [H-2][1], [H-2][2]
  //   Seat 3 (bottom-right): [H-2][W-2], [H-2][W-3]
}
```

World coordinates are in **maze cells** (floats, e.g. tank at `x=1.5`).
Screen position = `worldPos * CELL_SIZE`. Client maze geometry must match
the server for any given `mazeSeed` (same LCG, border, spawn lanes, 0.42
threshold). Note: the current client maze only opens 2-player spawn corners;
the server opens all 4 — use the server's 8-cell version.

Each room gets a `mazeSeed` from the server via `GameSnapshot.mazeSeed`. The
maze stays fixed for the life of the room.

---

## 4. How it should look

Viewport is `MAZE_WIDTH × CELL_SIZE` by `MAZE_HEIGHT × CELL_SIZE` =
**608 × 416**. Fixed bird's-eye view of the whole maze — no pan, follow,
zoom, or fog of war. Flat, simple Tank Trouble-style art (no sprite sheets
in the repo today).

Draw back to front:

1. **Background**: `#131821`.
2. **Walls**: each wall cell a `CELL_SIZE`×`CELL_SIZE` square in `#2e3b4f`.
3. **Pickups**: filled circle, radius 8px, centered at cell position.
   - `rapid_fire` → `#ffd166`
   - `shield` → `#06d6a0`
   - `spread` → `#ef476f`
   - unknown → `#ffd166`
4. **Bullets**: filled circle, radius 4px, `#f94144`.
5. **Tanks** (skip if `!alive`): at `(x*CELL_SIZE, y*CELL_SIZE)`, rotated by
   `rotation` (radians, 0 = facing east / +x).
   - If `activeUpgrade === 'shield'`: stroked circle radius 18,
     `rgba(6,214,160,0.85)`, lineWidth 3, behind the hull.
   - Hull: filled rect `x:-12, y:-9, w:24, h:18`, seat colors:
     - seat 0 → `#4cc9f0`, seat 1 → `#90be6d`, seat 2 → `#f4a261`, seat 3 → `#b388ff`
     - fallback → `#d9e2f1`
   - Barrel: filled rect `x:0, y:-3, w:14, h:6`, `#f8f9fa`, in the tank's
     local space along +x.

No gradients, borders, trails, or spin on pickups/bullets — flat fills,
high contrast.

---

## 5. Interpolation

Client polls the SpacetimeDB cache every 50 ms and blends tank motion
between the previous and next snapshot:

```ts
function lerp(a: number, b: number, alpha: number) { return a + (b - a) * alpha; }

// For each tank in `next`, find same-seat tank in `previous`; if found, lerp
// x/y/rotation by alpha = 0.35. New seats pass through unmodified.
// Only tanks are interpolated — bullets and pickups use raw next values.
```

Constant blend factor (not timestamp-based). Rotation lerp does not currently
handle angle wraparound.

---

## 6. Input

Per-seat keyboard bindings (`KeyboardEvent.code`):

| Seat | Left | Right | Up | Down | Fire |
|------|------|-------|----|----|------|
| 0 (P1) | `KeyA` | `KeyD` | `KeyW` | `KeyS` | `Space` |
| 1 (P2) | `ArrowLeft` | `ArrowRight` | `ArrowUp` | `ArrowDown` | `Enter` |
| 2 (P3) | `KeyJ` | `KeyL` | `KeyI` | `KeyK` | `KeyU` |
| 3 (P4) | `Numpad4` | `Numpad6` | `Numpad8` | `Numpad5` | `Numpad0` |

Held keys every tick (not edge-triggered):

```ts
turnDir = left === right ? 0 : left ? -1 : 1;
throttle = up === down ? 0 : up ? 1 : -1;
firing = <fire key held>;
```

**Seat routing** (`inputSourceForSeat`, `seatsToSendInput`):
- Local mode: seat 0 → WASD/Space, seat 1 → Arrows/Enter; seats 2/3 use
  their own bindings.
- Online mode: local player always uses seat-0 bindings (WASD/Space);
  server maps to their actual seat.
- `seatsToSendInput`: local with ≥2 owned seats → send `[0, 1]`; otherwise
  only `mySeats[0]`.

---

## 7. Network loop

Three independent cadences:

1. **Snapshot poll — every 50ms**: `readSnapshot` → interpolate tanks
   (alpha 0.35) → use as current view. On new event id, show toast (§9).
   If `roomCode !== '----'`, sync room-code UI.
2. **Input submit — every 80ms**: for each seat in `seatsToSendInput(...)`,
   read `PlayerInput`, increment per-seat `input_seq` (wrap at 4,000,000),
   call `connection.reducers.submitInput({ roomId, seat, inputSeq, turnDir,
   throttle, firing })`.
3. **Render** from the current snapshot.

**Reconnect / identity**: `connectToSpacetime` stores an anonymous identity
token in `localStorage['tank-game-spacetime-token']` and reuses it.

**Room membership**: `watchMembership` on `roomPlayers` insert/delete
derives `{ roomId, seats, mode }` for the local identity.

---

## 8. Room / lobby reducers (server-side, unchanged)

Call the same generated bindings (`client/src/module_bindings/*_reducer.ts`):

- `createRoom({ mode: 'local'|'online', targetScore: 10 })` — local
  auto-seats P1+P2 and starts `playing`; online seats creator, starts
  `lobby`.
- `joinRoom({ roomCode, displayName })` — online only, 4-char code.
- `setReady({ roomId, ready: true })` — online lobby; when all seated
  players (≥2) are ready → `playing` + `match_start`.
- `submitInput({ roomId, seat, inputSeq, turnDir, throttle, firing })`.
- `restartMatch({ roomId })` — only when `status === 'finished'`.
- `leaveRoom({ roomId })` — on leave / tab close (`beforeunload` today).

**Match states**: `'lobby'` → `'playing'` → (rounds via `round_number` until
someone hits `targetScore`) → `'finished'`. On finished, parse `winnerSeat`
from the last `match_over` event payload and show that tank's name.

---

## 9. HUD / UI

Around / over the game view:

- **Connection status**: "connected" / "connecting".
- **Display name** input, **room code** input (uppercased; filled from
  `snapshot.roomCode` when known).
- Buttons: **Create Local Room**, **Create Online Room**, **Join**, **Ready**.
- Control hint: `P1: WASD+Space · P2: Arrows+Enter · P3: IJKL+U · P4: Numpad`.
- Mode / Room / `Round {n} · first to {targetScore}` / status text, colored:
  lobby `#ffd166`, playing `#06d6a0`, finished `#ef476f`.
- **Toast** (3s) on new `RoundEventView`:
  - `tank_hit` → `Hit! Seat {hitSeat} was tagged.`
  - `round_reset` → `Round reset — back to spawns.`
  - `match_over` → `Match over! Seat {winnerSeat} wins.`
  - `match_start` → `Match started!`
  - `pickup_claimed` → `Pickup: {type}`
  - else: raw `kind`.
- **Scoreboard**: one row per tank — `{name}: {score}` + ` · {activeUpgrade}`
  if set + ` (out)` if dead. Name in seat color (§4).
- **Match-over overlay**: full-panel `rgba(8,12,20,0.72)` with centered
  card: `"{winnerName} wins!"`, `"Final score after {roundNumber} rounds."`,
  **Play Again** → `restartMatch`.

---

## 10. Screens / flow

**Menu** (no room)
- Connection status, display name, Create Local / Create Online / Join,
  control hint. No maze.

**Local lobby** (`lobby`, local)
- Room code shown. Maze + seats 0 & 1 at spawn corners, facing east,
  motionless. Scoreboard at 0. Prompt to press a movement/fire key to start;
  first input moves the room to `playing`.

**Online lobby** (`lobby`, online)
- Room code prominent. Waiting / ready count. Ready button for seated
  players. When all seated (≥2) ready → `match_start` → `playing`.

**Playing**
- Full maze, live tanks/bullets/pickups, scoreboard, toasts. Hits flip
  `alive`; respawns are server-driven. Continues until someone hits
  `targetScore` → `match_over` → `finished`.

**Finished**
- Input stops. Match-over overlay. Play Again → `restartMatch` (scores 0,
  tanks to spawn, round 1, back to `playing`). Leave → `leaveRoom` → menu.

**Join online**: enter 4-char code + name → `joinRoom`. Errors (full / not
found) surface to the player.
