import { describe, expect, it } from 'vitest';
import { inputSourceForSeat, seatsToSendInput, buildInputSource } from './input';

describe('seat input mapping', () => {
  const primary = buildInputSource(0);
  const secondary = buildInputSource(1);

  it('local mode sends both seats 0 and 1', () => {
    expect(seatsToSendInput(true, [0, 1])).toEqual([0, 1]);
  });

  it('online mode sends only the player seat', () => {
    expect(seatsToSendInput(false, [2])).toEqual([2]);
  });

  it('online players always use the primary WASD control scheme', () => {
    expect(inputSourceForSeat(false, 2, primary, secondary)).toBe(primary);
    expect(inputSourceForSeat(false, 3, primary, secondary)).toBe(primary);
  });

  it('local seat 1 uses arrow controls', () => {
    expect(inputSourceForSeat(true, 1, primary, secondary)).toBe(secondary);
  });
});
