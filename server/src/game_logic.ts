import type { BulletSimState, Cell, TankSimState, Vec2 } from './types';

export const MAZE_WIDTH = 19;
export const MAZE_HEIGHT = 13;
export const TANK_RADIUS = 0.35;
export const TICK_MICROS = 50_000n;
export const MAX_BOUNCES = 3;
export const MEGA_BOUNCE_BONUS = 3;
export const TARGET_SCORE_DEFAULT = 10;
export const BULLET_SPEED = 8;
export const FIRE_COOLDOWN_TICKS = 6n;
export const RAPID_FIRE_COOLDOWN_TICKS = 3n;
export const BULLET_OWNER_IMMUNITY_TICKS = 8n;
export const PICKUP_CLAIM_RADIUS = 0.6;
export const PICKUP_TYPES = ['rapid_fire', 'shield', 'spread', 'speed_boost', 'mega_bounce'] as const;
export const PICKUP_LIFETIME_MICROS = 6_000_000n;
export const SPEED_BOOST_MULTIPLIER = 1.6;
export const COUNTDOWN_MICROS = 3_000_000n;
export const KILL_STREAK_THRESHOLDS = [3, 5, 7] as const;
export const KILL_STREAK_LABELS: Record<number, string> = {
  3: 'On a rampage!',
  5: 'Unstoppable!',
  7: 'Godlike!',
};

export function pickupExpiresAtMicros(
  nowMicros: bigint,
  lifetimeMicros: bigint = PICKUP_LIFETIME_MICROS
): bigint {
  return nowMicros + lifetimeMicros;
}

export function isPickupExpired(expiresAtMicros: bigint, nowMicros: bigint): boolean {
  return nowMicros >= expiresAtMicros;
}

export function resetScores(scores: number[]): number[] {
  return scores.map(() => 0);
}

export type BulletSpawn = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  remainingBounces: number;
};

const LCG_A = 1_664_525;
const LCG_C = 1_013_904_223;
const LCG_M = 0xffff_ffff;

function lcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (LCG_A * state + LCG_C) & LCG_M;
    return state / LCG_M;
  };
}

export function buildMaze(seed: number): Cell[][] {
  const rnd = lcg(seed);
  const maze: Cell[][] = Array.from({ length: MAZE_HEIGHT }, (_unused, y) =>
    Array.from({ length: MAZE_WIDTH }, (_unused2, x) => {
      if (x === 0 || y === 0 || x === MAZE_WIDTH - 1 || y === MAZE_HEIGHT - 1) {
        return 1;
      }
      if (x % 2 === 0 && y % 2 === 0 && rnd() > 0.42) {
        return 1;
      }
      return 0;
    })
  );

  // Keep spawn lanes open for all four corners (up to 4 players).
  maze[1][1] = 0;
  maze[1][2] = 0;
  maze[MAZE_HEIGHT - 2][MAZE_WIDTH - 2] = 0;
  maze[MAZE_HEIGHT - 2][MAZE_WIDTH - 3] = 0;
  maze[1][MAZE_WIDTH - 2] = 0;
  maze[1][MAZE_WIDTH - 3] = 0;
  maze[MAZE_HEIGHT - 2][1] = 0;
  maze[MAZE_HEIGHT - 2][2] = 0;
  return maze;
}

const SPAWN_BY_SEAT: Record<number, Vec2> = {
  0: { x: 1.5, y: 1.5 },
  1: { x: MAZE_WIDTH - 2.5, y: MAZE_HEIGHT - 2.5 },
  2: { x: MAZE_WIDTH - 2.5, y: 1.5 },
  3: { x: 1.5, y: MAZE_HEIGHT - 2.5 },
};

const SPAWN_ROTATION_BY_SEAT: Record<number, number> = {
  0: 0,
  1: Math.PI,
  2: Math.PI * 0.75,
  3: -Math.PI * 0.25,
};

export function spawnForSeat(seat: number): Vec2 {
  return SPAWN_BY_SEAT[seat] ?? { x: 1.5 + seat, y: 1.5 };
}

export function spawnRotationForSeat(seat: number): number {
  return SPAWN_ROTATION_BY_SEAT[seat] ?? 0;
}

function isWall(maze: Cell[][], x: number, y: number): boolean {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  if (yi < 0 || yi >= maze.length || xi < 0 || xi >= maze[0].length) {
    return true;
  }
  return maze[yi][xi] === 1;
}

export function canOccupy(maze: Cell[][], point: Vec2): boolean {
  const checks: Vec2[] = [
    { x: point.x - TANK_RADIUS, y: point.y - TANK_RADIUS },
    { x: point.x + TANK_RADIUS, y: point.y - TANK_RADIUS },
    { x: point.x - TANK_RADIUS, y: point.y + TANK_RADIUS },
    { x: point.x + TANK_RADIUS, y: point.y + TANK_RADIUS },
  ];
  for (const check of checks) {
    if (isWall(maze, check.x, check.y)) {
      return false;
    }
  }
  return true;
}

export function advanceTank(
  maze: Cell[][],
  tank: TankSimState,
  turnDir: number,
  throttle: number,
  dtSeconds: number,
  activeUpgrade: string = ''
): TankSimState {
  const turnSpeed = 2.5;
  const baseMoveSpeed = 4.0;
  const moveSpeed = activeUpgrade === 'speed_boost' ? baseMoveSpeed * SPEED_BOOST_MULTIPLIER : baseMoveSpeed;
  const nextRotation = tank.rotation + turnDir * turnSpeed * dtSeconds;
  const moveDir = Math.max(-1, Math.min(1, throttle));
  const nx = tank.x + Math.cos(nextRotation) * moveDir * moveSpeed * dtSeconds;
  const ny = tank.y + Math.sin(nextRotation) * moveDir * moveSpeed * dtSeconds;
  if (canOccupy(maze, { x: nx, y: ny })) {
    return { ...tank, x: nx, y: ny, rotation: nextRotation };
  }
  return { ...tank, rotation: nextRotation };
}

export function stepBullet(maze: Cell[][], bullet: BulletSimState, dtSeconds: number): BulletSimState | null {
  if (bullet.remainingBounces < 0) {
    return null;
  }

  let x = bullet.x + bullet.vx * dtSeconds;
  let y = bullet.y + bullet.vy * dtSeconds;
  let vx = bullet.vx;
  let vy = bullet.vy;
  let remainingBounces = bullet.remainingBounces;

  const hitX = isWall(maze, x, bullet.y);
  const hitY = isWall(maze, bullet.x, y);
  const hitBoth = isWall(maze, x, y);

  if (hitBoth || hitX) {
    vx = -vx;
    x = bullet.x;
    remainingBounces -= 1;
  }
  if (hitBoth || hitY) {
    vy = -vy;
    y = bullet.y;
    remainingBounces -= 1;
  }

  if (remainingBounces < 0) {
    return null;
  }

  return { ...bullet, x, y, vx, vy, remainingBounces };
}

export function distance(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function makeRoomCode(roomId: bigint): string {
  return roomId.toString(36).toUpperCase().padStart(4, '0').slice(-4);
}

export function openCells(maze: Cell[][]): Vec2[] {
  const cells: Vec2[] = [];
  for (let y = 1; y < MAZE_HEIGHT - 1; y += 1) {
    for (let x = 1; x < MAZE_WIDTH - 1; x += 1) {
      if (maze[y][x] === 0) {
        cells.push({ x: x + 0.5, y: y + 0.5 });
      }
    }
  }
  return cells;
}

export function fireCooldownTicks(activeUpgrade: string): bigint {
  if (activeUpgrade === 'rapid_fire') {
    return RAPID_FIRE_COOLDOWN_TICKS;
  }
  return FIRE_COOLDOWN_TICKS;
}

export function spawnBulletsFromTank(
  tank: { x: number; y: number; rotation: number; active_upgrade: string },
  bulletSpeed: number = BULLET_SPEED,
  maxBounces: number = MAX_BOUNCES
): BulletSpawn[] {
  const muzzle = 0.7;
  const bounces = tank.active_upgrade === 'mega_bounce' ? maxBounces + MEGA_BOUNCE_BONUS : maxBounces;

  if (tank.active_upgrade === 'spread') {
    return [-0.15, 0, 0.15].map((offset) => {
      const heading = tank.rotation + offset;
      return {
        x: tank.x + Math.cos(heading) * muzzle,
        y: tank.y + Math.sin(heading) * muzzle,
        vx: Math.cos(heading) * bulletSpeed,
        vy: Math.sin(heading) * bulletSpeed,
        remainingBounces: bounces,
      };
    });
  }

  const heading = tank.rotation;
  return [
    {
      x: tank.x + Math.cos(heading) * muzzle,
      y: tank.y + Math.sin(heading) * muzzle,
      vx: Math.cos(heading) * bulletSpeed,
      vy: Math.sin(heading) * bulletSpeed,
      remainingBounces: bounces,
    },
  ];
}

/** Kill streak announcer label, or null if the streak count has no callout. */
export function killStreakLabel(streak: number): string | null {
  return KILL_STREAK_LABELS[streak] ?? null;
}

export function countdownEndsAtMicros(nowMicros: bigint): bigint {
  return nowMicros + COUNTDOWN_MICROS;
}

export function isCountdownDone(endsAtMicros: bigint, nowMicros: bigint): boolean {
  return nowMicros >= endsAtMicros;
}

export type BotInput = {
  turnDir: -1 | 0 | 1;
  throttle: -1 | 0 | 1;
  firing: boolean;
};

/**
 * Simple heuristic AI: steer toward the nearest alive opponent, keep moving
 * forward unless blocked, and open fire once roughly facing a target.
 */
export function decideBotInput(
  maze: Cell[][],
  self: Vec2 & { rotation: number },
  opponents: Vec2[],
  wanderSeed: number
): BotInput {
  let target: Vec2 | null = null;
  let best = Infinity;
  for (const opponent of opponents) {
    const d = distance(self, opponent);
    if (d < best) {
      best = d;
      target = opponent;
    }
  }

  let desiredHeading: number;
  if (target) {
    desiredHeading = Math.atan2(target.y - self.y, target.x - self.x);
  } else {
    desiredHeading = ((wanderSeed % 360) / 180) * Math.PI;
  }

  let angleDiff = desiredHeading - self.rotation;
  while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
  while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

  const turnDir: -1 | 0 | 1 = Math.abs(angleDiff) < 0.08 ? 0 : angleDiff > 0 ? 1 : -1;

  const aheadX = self.x + Math.cos(self.rotation) * (TANK_RADIUS + 0.4);
  const aheadY = self.y + Math.sin(self.rotation) * (TANK_RADIUS + 0.4);
  const blocked = !canOccupy(maze, { x: aheadX, y: aheadY });
  const throttle: -1 | 0 | 1 = blocked ? (wanderSeed % 2 === 0 ? -1 : 1) : 1;

  const firing = target !== null && Math.abs(angleDiff) < 0.22 && best < 9;

  return { turnDir, throttle, firing };
}
