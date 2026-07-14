import type { Identity } from 'spacetimedb';
import type { DbConnection } from '../module_bindings';

export type RoomMembership = {
  roomId: bigint;
  seats: number[];
  mode: string;
};

export function findMembership(connection: DbConnection, identity: Identity): RoomMembership | null {
  const mine = [...connection.db.roomPlayers.identity.filter(identity)];
  if (mine.length === 0) return null;

  const roomId = mine[0].roomId;
  const room = connection.db.rooms.roomId.find(roomId);
  const seats = mine.map((row) => Number(row.seat)).sort((a, b) => a - b);

  return {
    roomId,
    seats,
    mode: room?.mode ?? 'online',
  };
}

export function watchMembership(
  connection: DbConnection,
  identity: Identity,
  onMembership: (membership: RoomMembership | null) => void
): () => void {
  const notify = () => onMembership(findMembership(connection, identity));

  notify();
  connection.db.roomPlayers.onInsert(notify);
  connection.db.roomPlayers.onDelete(notify);

  return () => {
    connection.db.roomPlayers.removeOnInsert(notify);
    connection.db.roomPlayers.removeOnDelete(notify);
  };
}
