export type TankView = {
  seat: number;
  x: number;
  y: number;
  rotation: number;
  alive: boolean;
  score: number;
  name: string;
  activeUpgrade: string;
};

export type BulletView = {
  id: number;
  x: number;
  y: number;
};

export type PickupView = {
  id: number;
  x: number;
  y: number;
  pickupType: string;
};

export type RoundEventView = {
  id: number;
  kind: string;
  payload: string;
};

export type GameSnapshot = {
  roomCode: string;
  roundNumber: number;
  status: string;
  mode: string;
  mazeSeed: number;
  targetScore: number;
  tanks: TankView[];
  bullets: BulletView[];
  pickups: PickupView[];
  events: RoundEventView[];
};

export type PlayerInput = {
  turnDir: -1 | 0 | 1;
  throttle: -1 | 0 | 1;
  firing: boolean;
};
