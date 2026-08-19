export type TankView = {
  seat: number;
  x: number;
  y: number;
  rotation: number;
  alive: boolean;
  score: number;
  name: string;
  activeUpgrade: string;
  isBot: boolean;
  streak: number;
  bestStreak: number;
  deaths: number;
};

export type BulletView = {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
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

export type SeatView = {
  seat: number;
  name: string;
  ready: boolean;
  connected: boolean;
  isBot: boolean;
};

export type GameSnapshot = {
  roomCode: string;
  roundNumber: number;
  status: string;
  mode: string;
  mazeSeed: number;
  targetScore: number;
  phaseEndsAtMicros: number;
  nowMicros: number;
  tanks: TankView[];
  bullets: BulletView[];
  pickups: PickupView[];
  events: RoundEventView[];
  seats: SeatView[];
};

export type PlayerStatsView = {
  gamesPlayed: number;
  wins: number;
  kills: number;
  deaths: number;
  bestStreak: number;
};

export type PlayerInput = {
  turnDir: -1 | 0 | 1;
  throttle: -1 | 0 | 1;
  firing: boolean;
};
