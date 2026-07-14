import { describe, expect, it } from 'vitest';
import { interpolateSnapshot } from './interpolation';
import type { GameSnapshot } from './types';

const base: GameSnapshot = {
  roomCode: 'ABCD',
  roundNumber: 1,
  status: 'playing',
  mode: 'local',
  mazeSeed: 9,
  targetScore: 10,
  phaseEndsAtMicros: 0,
  nowMicros: 0,
  tanks: [
    {
      seat: 0,
      x: 1,
      y: 1,
      rotation: 0,
      alive: true,
      score: 0,
      name: 'P1',
      activeUpgrade: '',
      isBot: false,
      streak: 0,
      bestStreak: 0,
      deaths: 0,
    },
  ],
  bullets: [],
  pickups: [],
  events: [],
  seats: [],
};

describe('interpolateSnapshot', () => {
  it('blends tank positions', () => {
    const next: GameSnapshot = {
      ...base,
      tanks: [{ ...base.tanks[0], x: 5, y: 3 }],
    };
    const blended = interpolateSnapshot(base, next, 0.5);
    expect(blended.tanks[0].x).toBe(3);
    expect(blended.tanks[0].y).toBe(2);
  });
});
