import type { GameSnapshot, TankView } from './types';

function lerp(a: number, b: number, alpha: number): number {
  return a + (b - a) * alpha;
}

export function interpolateTanks(previous: TankView[], next: TankView[], alpha: number): TankView[] {
  const bySeat = new Map<number, TankView>();
  for (const tank of previous) {
    bySeat.set(tank.seat, tank);
  }
  return next.map((tank) => {
    const prev = bySeat.get(tank.seat);
    if (!prev) return tank;
    return {
      ...tank,
      x: lerp(prev.x, tank.x, alpha),
      y: lerp(prev.y, tank.y, alpha),
      rotation: lerp(prev.rotation, tank.rotation, alpha),
    };
  });
}

export function interpolateSnapshot(previous: GameSnapshot, next: GameSnapshot, alpha: number): GameSnapshot {
  return {
    ...next,
    tanks: interpolateTanks(previous.tanks, next.tanks, alpha),
  };
}
