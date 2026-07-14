export type Vec2 = {
  x: number;
  y: number;
};

export type TankSimState = {
  seat: number;
  x: number;
  y: number;
  rotation: number;
  alive: boolean;
  score: number;
};

export type BulletSimState = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  remainingBounces: number;
};

export type Cell = 0 | 1;
