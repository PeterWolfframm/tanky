import type { DbConnection } from '../module_bindings';
import type { GameSnapshot } from '../game/types';

const EMPTY: GameSnapshot = {
  roomCode: '----',
  roundNumber: 1,
  status: 'lobby',
  mode: 'online',
  mazeSeed: 42,
  targetScore: 10,
  tanks: [],
  bullets: [],
  pickups: [],
  events: [],
};

export function readSnapshot(connection: DbConnection, roomId: bigint | null): GameSnapshot {
  if (roomId === null) return EMPTY;

  const room = connection.db.rooms.roomId.find(roomId);
  if (!room) return EMPTY;

  const allPlayers = [...connection.db.roomPlayers.iter()];
  const allTanks = [...connection.db.tanks.iter()];
  const allBullets = [...connection.db.bullets.iter()];
  const allPickups = [...connection.db.pickups.iter()];
  const allEvents = [...connection.db.roundEvents.iter()];

  return {
    roomCode: room.roomCode ?? '----',
    roundNumber: Number(room.roundNumber ?? 1),
    status: room.status ?? 'lobby',
    mode: room.mode ?? 'online',
    mazeSeed: Number(room.mazeSeed ?? 42),
    targetScore: Number(room.targetScore ?? 10),
    tanks: allTanks
      .filter((tank) => tank.roomId === roomId)
      .map((tank) => {
        const player = allPlayers.find((rp) => rp.roomId === roomId && rp.seat === tank.seat);
        return {
          seat: Number(tank.seat),
          x: Number(tank.x),
          y: Number(tank.y),
          rotation: Number(tank.rotation),
          alive: Boolean(tank.alive),
          score: Number(tank.score),
          name: player?.displayName ?? `P${tank.seat + 1}`,
          activeUpgrade: tank.activeUpgrade ?? '',
        };
      }),
    bullets: allBullets
      .filter((bullet) => bullet.roomId === roomId)
      .map((bullet) => ({
        id: Number(bullet.bulletId),
        x: Number(bullet.x),
        y: Number(bullet.y),
      })),
    pickups: allPickups
      .filter((pickup) => pickup.roomId === roomId && pickup.active)
      .map((pickup) => ({
        id: Number(pickup.pickupId),
        x: Number(pickup.x),
        y: Number(pickup.y),
        pickupType: pickup.pickupType,
      })),
    events: allEvents
      .filter((event) => event.roomId === roomId)
      .map((event) => ({
        id: Number(event.eventId),
        kind: event.kind,
        payload: event.payload,
      }))
      .sort((a, b) => a.id - b.id),
  };
}
