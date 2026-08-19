import type { Identity } from 'spacetimedb';
import { tables, type DbConnection, type SubscriptionHandle } from '../module_bindings';

export function subscribeToRoom(connection: DbConnection, roomId: bigint | null): SubscriptionHandle | null {
  if (roomId === null) {
    connection.subscriptionBuilder().subscribeToAllTables();
    return null;
  }

  return connection.subscriptionBuilder().subscribe([
    tables.rooms.where((room) => room.roomId.eq(roomId)),
    tables.roomPlayers.where((player) => player.roomId.eq(roomId)),
    tables.tanks.where((tank) => tank.roomId.eq(roomId)),
    tables.bullets.where((bullet) => bullet.roomId.eq(roomId)),
    tables.pickups.where((pickup) => pickup.roomId.eq(roomId)),
    tables.roundEvents.where((event) => event.roomId.eq(roomId)),
  ]);
}

export function subscribeToOwnStats(connection: DbConnection, identity: Identity): SubscriptionHandle {
  return connection
    .subscriptionBuilder()
    .subscribe([tables.playerStats.where((stats) => stats.identity.eq(identity))]);
}

export { tables };
