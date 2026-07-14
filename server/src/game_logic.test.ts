import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceTank,
  buildMaze,
  countdownEndsAtMicros,
  COUNTDOWN_MICROS,
  decideBotInput,
  fireCooldownTicks,
  isCountdownDone,
  isPickupExpired,
  killStreakLabel,
  makeRoomCode,
  MAX_BOUNCES,
  MEGA_BOUNCE_BONUS,
  openCells,
  pickupExpiresAtMicros,
  PICKUP_LIFETIME_MICROS,
  resetScores,
  spawnBulletsFromTank,
  stepBullet,
} from './game_logic';

test('maze generation is deterministic for same seed', () => {
  const a = buildMaze(1234);
  const b = buildMaze(1234);
  assert.deepEqual(a, b);
});

test('room code stays fixed width', () => {
  assert.equal(makeRoomCode(1n).length, 4);
  assert.equal(makeRoomCode(43_981n).length, 4);
});

test('tank can rotate and move in open area', () => {
  const maze = buildMaze(1);
  const moved = advanceTank(
    maze,
    { seat: 0, x: 2, y: 2, rotation: 0, alive: true, score: 0 },
    1,
    1,
    0.05
  );
  assert.notEqual(moved.x, 2);
  assert.notEqual(moved.rotation, 0);
});

test('bullet bounces on wall and decrements bounces', () => {
  const maze = buildMaze(4);
  const bounced = stepBullet(
    maze,
    {
      x: 0.9,
      y: 1.2,
      vx: -5,
      vy: 0,
      remainingBounces: 3,
    },
    0.05
  );
  assert.ok(bounced);
  assert.ok((bounced?.remainingBounces ?? 0) < 3);
});

test('bullet remaining bounces decrease on wall hits', () => {
  const maze = buildMaze(4);
  const initial = stepBullet(
    maze,
    { x: 0.9, y: 1.2, vx: -5, vy: 0, remainingBounces: 3 },
    0.05
  );
  assert.ok(initial);
  assert.ok(initial.remainingBounces < 3);
});

test('openCells returns only interior walkable cells', () => {
  const maze = buildMaze(99);
  const cells = openCells(maze);
  assert.ok(cells.length > 0);
  for (const cell of cells) {
    const xi = Math.floor(cell.x);
    const yi = Math.floor(cell.y);
    assert.equal(maze[yi][xi], 0);
    assert.ok(xi > 0 && yi > 0);
  }
});

test('fireCooldownTicks respects rapid_fire upgrade', () => {
  assert.equal(fireCooldownTicks('rapid_fire'), 3n);
  assert.equal(fireCooldownTicks(''), 6n);
  assert.equal(fireCooldownTicks('shield'), 6n);
});

test('spread upgrade fires three bullets', () => {
  const bullets = spawnBulletsFromTank(
    { x: 5, y: 5, rotation: 0, active_upgrade: 'spread' },
    8,
    3
  );
  assert.equal(bullets.length, 3);
});

test('normal upgrade fires one bullet', () => {
  const bullets = spawnBulletsFromTank(
    { x: 5, y: 5, rotation: 0, active_upgrade: '' },
    8,
    3
  );
  assert.equal(bullets.length, 1);
});

test('pickup expiry is computed from now plus lifetime', () => {
  const now = 1_000_000n;
  const expires = pickupExpiresAtMicros(now, PICKUP_LIFETIME_MICROS);
  assert.equal(expires, now + PICKUP_LIFETIME_MICROS);
  assert.equal(isPickupExpired(expires, expires - 1n), false);
  assert.equal(isPickupExpired(expires, expires), true);
});

test('resetScores zeroes all scores', () => {
  assert.deepEqual(resetScores([3, 7, 1]), [0, 0, 0]);
});

test('speed_boost upgrade increases tank travel distance', () => {
  const maze = buildMaze(1);
  const normal = advanceTank(maze, { seat: 0, x: 5, y: 5, rotation: 0, alive: true, score: 0 }, 0, 1, 0.1, '');
  const boosted = advanceTank(maze, { seat: 0, x: 5, y: 5, rotation: 0, alive: true, score: 0 }, 0, 1, 0.1, 'speed_boost');
  assert.ok(boosted.x - 5 > normal.x - 5);
});

test('mega_bounce upgrade grants extra bounces', () => {
  const normal = spawnBulletsFromTank({ x: 5, y: 5, rotation: 0, active_upgrade: '' }, 8, MAX_BOUNCES);
  const mega = spawnBulletsFromTank({ x: 5, y: 5, rotation: 0, active_upgrade: 'mega_bounce' }, 8, MAX_BOUNCES);
  assert.equal(normal[0].remainingBounces, MAX_BOUNCES);
  assert.equal(mega[0].remainingBounces, MAX_BOUNCES + MEGA_BOUNCE_BONUS);
});

test('killStreakLabel returns callouts only for threshold streaks', () => {
  assert.equal(killStreakLabel(1), null);
  assert.equal(killStreakLabel(3), 'On a rampage!');
  assert.equal(killStreakLabel(5), 'Unstoppable!');
  assert.equal(killStreakLabel(7), 'Godlike!');
});

test('countdown helpers compute a fixed duration window', () => {
  const now = 10_000_000n;
  const endsAt = countdownEndsAtMicros(now);
  assert.equal(endsAt, now + COUNTDOWN_MICROS);
  assert.equal(isCountdownDone(endsAt, endsAt - 1n), false);
  assert.equal(isCountdownDone(endsAt, endsAt), true);
});

test('decideBotInput steers toward the nearest opponent and fires when aligned', () => {
  const maze = buildMaze(2);
  const input = decideBotInput(
    maze,
    { x: 3, y: 3, rotation: 0 },
    [{ x: 6, y: 3 }],
    0
  );
  assert.equal(input.turnDir, 0);
  assert.equal(input.firing, true);
});

test('decideBotInput wanders when no opponents are alive', () => {
  const maze = buildMaze(2);
  const input = decideBotInput(maze, { x: 3, y: 3, rotation: 0 }, [], 45);
  assert.equal(input.firing, false);
});
