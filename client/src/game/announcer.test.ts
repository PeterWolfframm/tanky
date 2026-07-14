import { describe, expect, it } from 'vitest';
import { messageForEvent, pickupLabel } from './announcer';
import type { TankView } from './types';

const tanks: TankView[] = [
  { seat: 0, x: 0, y: 0, rotation: 0, alive: true, score: 0, name: 'Ada', activeUpgrade: '', isBot: false, streak: 0, bestStreak: 0, deaths: 0 },
  { seat: 1, x: 0, y: 0, rotation: 0, alive: true, score: 0, name: 'Bo', activeUpgrade: '', isBot: true, streak: 0, bestStreak: 0, deaths: 0 },
];

describe('announcer', () => {
  it('formats a tank_hit event with both names', () => {
    const message = messageForEvent({ id: 1, kind: 'tank_hit', payload: '{"hitSeat":1,"ownerSeat":0}' }, tanks);
    expect(message?.text).toBe('Ada tagged Bo!');
    expect(message?.tone).toBe('hit');
  });

  it('formats a self-hit distinctly', () => {
    const message = messageForEvent({ id: 2, kind: 'tank_hit', payload: '{"hitSeat":0,"ownerSeat":0}' }, tanks);
    expect(message?.text).toContain('blew themselves up');
  });

  it('formats a kill streak callout', () => {
    const message = messageForEvent(
      { id: 3, kind: 'kill_streak', payload: '{"seat":0,"streak":3,"label":"On a rampage!"}' },
      tanks
    );
    expect(message?.text).toBe('Ada: On a rampage!');
    expect(message?.tone).toBe('streak');
  });

  it('formats a match_over event with winner name', () => {
    const message = messageForEvent({ id: 4, kind: 'match_over', payload: '{"winnerSeat":1}' }, tanks);
    expect(message?.text).toBe('Bo wins the match!');
    expect(message?.tone).toBe('win');
  });

  it('falls back gracefully on malformed payloads', () => {
    const message = messageForEvent({ id: 5, kind: 'mystery', payload: 'not-json' }, tanks);
    expect(message?.text).toBe('mystery');
  });

  it('maps pickup type slugs to friendly labels', () => {
    expect(pickupLabel('speed_boost')).toBe('Speed Boost');
    expect(pickupLabel('unknown_thing')).toBe('unknown_thing');
  });
});
