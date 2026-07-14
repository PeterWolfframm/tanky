import { ScheduleAt, Timestamp } from 'spacetimedb';
import { SenderError, t, type ReducerCtx } from 'spacetimedb/server';
import {
  advanceTank,
  BULLET_OWNER_IMMUNITY_TICKS,
  buildMaze,
  distance,
  fireCooldownTicks,
  isPickupExpired,
  makeRoomCode,
  MAX_BOUNCES,
  openCells,
  PICKUP_CLAIM_RADIUS,
  PICKUP_LIFETIME_MICROS,
  PICKUP_TYPES,
  pickupExpiresAtMicros,
  spawnBulletsFromTank,
  spawnForSeat,
  spawnRotationForSeat,
  stepBullet,
  TARGET_SCORE_DEFAULT,
  TICK_MICROS,
} from './game_logic';
import { spacetimedb, tickJobs, setGameTickReducer } from './schema';

type GameCtx = ReducerCtx<typeof spacetimedb.schemaType>;
type TankRow = Parameters<GameCtx['db']['tanks']['insert']>[0];

const MAX_PLAYERS = 4;

function playerForRoomSeat(ctx: GameCtx, room_id: bigint, identity: unknown, seat: number) {
  for (const player of ctx.db.roomPlayers.identity.filter(identity as never)) {
    if (player.room_id === room_id && player.seat === seat) {
      return player;
    }
  }
  return null;
}

function playerForRoom(ctx: GameCtx, room_id: bigint, identity: unknown) {
  for (const player of ctx.db.roomPlayers.identity.filter(identity as never)) {
    if (player.room_id === room_id) {
      return player;
    }
  }
  return null;
}

function playersForIdentity(ctx: GameCtx, identity: unknown) {
  return [...ctx.db.roomPlayers.identity.filter(identity as never)];
}

function roomByCode(ctx: GameCtx, code: string) {
  for (const room of ctx.db.rooms.iter()) {
    if (room.room_code === code) {
      return room;
    }
  }
  return null;
}

function roomById(ctx: GameCtx, room_id: bigint) {
  return ctx.db.rooms.room_id.find(room_id);
}

function nextSeat(ctx: GameCtx, room_id: bigint): number {
  const used = new Set<number>();
  for (const player of ctx.db.roomPlayers.room_id.filter(room_id)) {
    used.add(player.seat);
  }
  for (let seat = 0; seat < MAX_PLAYERS; seat += 1) {
    if (!used.has(seat)) {
      return seat;
    }
  }
  return -1;
}

function createTank(ctx: GameCtx, room_id: bigint, seat: number) {
  const spawn = spawnForSeat(seat);
  ctx.db.tanks.insert({
    tank_id: 0n,
    room_id,
    seat,
    x: spawn.x,
    y: spawn.y,
    rotation: spawnRotationForSeat(seat),
    alive: true,
    score: 0,
    active_upgrade: '',
    last_fire_tick: 0n,
  });
}

function insertPlayer(
  ctx: GameCtx,
  room_id: bigint,
  identity: unknown,
  seat: number,
  display_name: string,
  ready: boolean
) {
  ctx.db.roomPlayers.insert({
    room_player_id: 0n,
    room_id,
    identity: identity as never,
    seat,
    display_name,
    connected: true,
    ready,
    input_seq: 0,
    turn_dir: 0,
    throttle: 0,
    firing: false,
  });
}

function clearRoomDynamics(ctx: GameCtx, room_id: bigint) {
  for (const bullet of ctx.db.bullets.room_id.filter(room_id)) {
    ctx.db.bullets.bullet_id.delete(bullet.bullet_id);
  }
  for (const pickup of ctx.db.pickups.room_id.filter(room_id)) {
    ctx.db.pickups.pickup_id.delete(pickup.pickup_id);
  }
}

function clearTickJobs(ctx: GameCtx, room_id: bigint) {
  for (const job of ctx.db.tickJobs.room_id.filter(room_id)) {
    ctx.db.tickJobs.tick_job_id.delete(job.tick_job_id);
  }
}

function clearRoundEvents(ctx: GameCtx, room_id: bigint) {
  for (const event of ctx.db.roundEvents.room_id.filter(room_id)) {
    ctx.db.roundEvents.event_id.delete(event.event_id);
  }
}

function resetRound(ctx: GameCtx, room_id: bigint) {
  clearRoomDynamics(ctx, room_id);
  for (const tank of ctx.db.tanks.room_id.filter(room_id)) {
    const spawn = spawnForSeat(tank.seat);
    ctx.db.tanks.tank_id.update({
      ...tank,
      x: spawn.x,
      y: spawn.y,
      rotation: spawnRotationForSeat(tank.seat),
      alive: true,
      active_upgrade: '',
    });
  }
}

function publishEvent(ctx: GameCtx, room_id: bigint, kind: string, payload: string) {
  ctx.db.roundEvents.insert({
    event_id: 0n,
    room_id,
    kind,
    payload,
    created_at: ctx.timestamp,
  });
}

function scheduleNextTick(ctx: GameCtx, room_id: bigint, tickNumber: bigint) {
  ctx.db.tickJobs.insert({
    tick_job_id: 0n,
    scheduled_at: ScheduleAt.interval(TICK_MICROS),
    room_id,
    tick_number: tickNumber + 1n,
  });
}

function insertBullets(
  ctx: GameCtx,
  room_id: bigint,
  owner_seat: number,
  spawn_tick: bigint,
  tank: { x: number; y: number; rotation: number; active_upgrade: string }
) {
  const spawns = spawnBulletsFromTank({
    x: tank.x,
    y: tank.y,
    rotation: tank.rotation,
    active_upgrade: tank.active_upgrade,
  });
  for (const spawn of spawns) {
    ctx.db.bullets.insert({
      bullet_id: 0n,
      room_id,
      owner_seat,
      x: spawn.x,
      y: spawn.y,
      vx: spawn.vx,
      vy: spawn.vy,
      remaining_bounces: spawn.remainingBounces,
      spawn_tick,
    });
  }
}

function tryClaimPickup(ctx: GameCtx, room_id: bigint, tank: TankRow) {
  for (const pickup of ctx.db.pickups.room_id.filter(room_id)) {
    if (!pickup.active) continue;
    if (distance({ x: tank.x, y: tank.y }, { x: pickup.x, y: pickup.y }) >= PICKUP_CLAIM_RADIUS) {
      continue;
    }
    ctx.db.tanks.tank_id.update({ ...tank, active_upgrade: pickup.pickup_type });
    ctx.db.pickups.pickup_id.update({ ...pickup, active: false });
    publishEvent(
      ctx,
      room_id,
      'pickup_claimed',
      `{"seat":${tank.seat},"type":"${pickup.pickup_type}"}`
    );
    return true;
  }
  return false;
}

function expirePickups(ctx: GameCtx, room_id: bigint) {
  const nowMicros = ctx.timestamp.microsSinceUnixEpoch;
  for (const pickup of [...ctx.db.pickups.room_id.filter(room_id)]) {
    if (!pickup.active) continue;
    if (isPickupExpired(pickup.expires_at.microsSinceUnixEpoch, nowMicros)) {
      ctx.db.pickups.pickup_id.delete(pickup.pickup_id);
    }
  }
}

function removePlayerSeat(ctx: GameCtx, room_id: bigint, seat: number) {
  for (const player of ctx.db.roomPlayers.room_id.filter(room_id)) {
    if (player.seat === seat) {
      ctx.db.roomPlayers.room_player_id.delete(player.room_player_id);
    }
  }
  for (const tank of ctx.db.tanks.room_id.filter(room_id)) {
    if (tank.seat === seat) {
      ctx.db.tanks.tank_id.delete(tank.tank_id);
    }
  }
}

function removeIdentityFromRoom(ctx: GameCtx, room_id: bigint, identity: unknown) {
  const players = playersForIdentity(ctx, identity).filter((player) => player.room_id === room_id);
  for (const player of players) {
    removePlayerSeat(ctx, room_id, player.seat);
  }
}

function destroyRoom(ctx: GameCtx, room_id: bigint) {
  clearRoomDynamics(ctx, room_id);
  clearTickJobs(ctx, room_id);
  clearRoundEvents(ctx, room_id);
  for (const player of [...ctx.db.roomPlayers.room_id.filter(room_id)]) {
    ctx.db.roomPlayers.room_player_id.delete(player.room_player_id);
  }
  for (const tank of [...ctx.db.tanks.room_id.filter(room_id)]) {
    ctx.db.tanks.tank_id.delete(tank.tank_id);
  }
  const room = roomById(ctx, room_id);
  if (room) {
    ctx.db.rooms.room_id.delete(room.room_id);
  }
}

function maybeDestroyRoom(ctx: GameCtx, room_id: bigint) {
  let remaining = 0;
  for (const _player of ctx.db.roomPlayers.room_id.filter(room_id)) {
    remaining += 1;
  }
  if (remaining === 0) {
    destroyRoom(ctx, room_id);
  }
}

export const create_room = spacetimedb.reducer({ mode: t.string(), target_score: t.u8() }, (ctx, { mode, target_score }) => {
  const isLocal = mode === 'local';
  const row = ctx.db.rooms.insert({
    room_id: 0n,
    room_code: 'TEMP',
    mode,
    status: isLocal ? 'playing' : 'lobby',
    round_number: 1,
    target_score: target_score || TARGET_SCORE_DEFAULT,
    maze_seed: Number(ctx.timestamp.microsSinceUnixEpoch % 4_294_967_000n),
    owner_identity: ctx.sender,
    created_at: ctx.timestamp,
  });

  const room_code = makeRoomCode(row.room_id);
  ctx.db.rooms.room_id.update({ ...row, room_code });

  if (isLocal) {
    insertPlayer(ctx, row.room_id, ctx.sender, 0, 'P1', true);
    insertPlayer(ctx, row.room_id, ctx.sender, 1, 'P2', true);
    createTank(ctx, row.room_id, 0);
    createTank(ctx, row.room_id, 1);
    publishEvent(ctx, row.room_id, 'match_start', '{}');
  } else {
    const seat = nextSeat(ctx, row.room_id);
    insertPlayer(ctx, row.room_id, ctx.sender, seat, 'Host', false);
    createTank(ctx, row.room_id, seat);
  }

  scheduleNextTick(ctx, row.room_id, 0n);
});

export const join_room = spacetimedb.reducer({ room_code: t.string(), display_name: t.string() }, (ctx, { room_code, display_name }) => {
  const room = roomByCode(ctx, room_code);
  if (!room) {
    throw new SenderError('Room not found');
  }
  if (room.mode === 'local') {
    throw new SenderError('Cannot join a local room');
  }
  if (playerForRoom(ctx, room.room_id, ctx.sender)) {
    return;
  }
  const seat = nextSeat(ctx, room.room_id);
  if (seat < 0) {
    throw new SenderError('Room is full');
  }
  insertPlayer(ctx, room.room_id, ctx.sender, seat, display_name, false);
  createTank(ctx, room.room_id, seat);
});

export const leave_room = spacetimedb.reducer({ room_id: t.u64() }, (ctx, { room_id }) => {
  const players = playersForIdentity(ctx, ctx.sender).filter((player) => player.room_id === room_id);
  if (players.length === 0) {
    throw new SenderError('Not in room');
  }
  removeIdentityFromRoom(ctx, room_id, ctx.sender);
  maybeDestroyRoom(ctx, room_id);
});

export const set_ready = spacetimedb.reducer({ room_id: t.u64(), ready: t.bool() }, (ctx, { room_id, ready }) => {
  const player = playerForRoom(ctx, room_id, ctx.sender);
  if (!player) {
    throw new SenderError('Not in room');
  }
  ctx.db.roomPlayers.room_player_id.update({ ...player, ready });
  const room = roomById(ctx, room_id);
  if (!room) {
    return;
  }
  let readyCount = 0;
  let total = 0;
  for (const rp of ctx.db.roomPlayers.room_id.filter(room_id)) {
    total += 1;
    if (rp.ready) readyCount += 1;
  }
  if (total >= 2 && readyCount === total && room.status === 'lobby') {
    ctx.db.rooms.room_id.update({ ...room, status: 'playing' });
    publishEvent(ctx, room_id, 'match_start', '{}');
  }
});

export const submit_input = spacetimedb.reducer(
  {
    room_id: t.u64(),
    seat: t.u8(),
    input_seq: t.u32(),
    turn_dir: t.i8(),
    throttle: t.i8(),
    firing: t.bool(),
  },
  (ctx, { room_id, seat, input_seq, turn_dir, throttle, firing }) => {
    const player = playerForRoomSeat(ctx, room_id, ctx.sender, seat);
    if (!player) {
      throw new SenderError('Not in room for this seat');
    }
    if (input_seq < player.input_seq) {
      return;
    }
    ctx.db.roomPlayers.room_player_id.update({
      ...player,
      input_seq,
      turn_dir: Math.max(-1, Math.min(1, turn_dir)),
      throttle: Math.max(-1, Math.min(1, throttle)),
      firing,
    });
  }
);

export const fire = spacetimedb.reducer({ room_id: t.u64() }, (ctx, { room_id }) => {
  const player = playerForRoom(ctx, room_id, ctx.sender);
  if (!player) {
    throw new SenderError('Not in room');
  }
  for (const tank of ctx.db.tanks.room_id.filter(room_id)) {
    if (tank.seat !== player.seat || !tank.alive) {
      continue;
    }
    insertBullets(ctx, room_id, tank.seat, 0n, tank);
  }
});

export const claim_pickup = spacetimedb.reducer({ room_id: t.u64(), pickup_id: t.u64() }, (ctx, { room_id, pickup_id }) => {
  const player = playerForRoom(ctx, room_id, ctx.sender);
  if (!player) {
    throw new SenderError('Not in room');
  }
  const pickup = ctx.db.pickups.pickup_id.find(pickup_id);
  if (!pickup || !pickup.active || pickup.room_id !== room_id) {
    throw new SenderError('Pickup not available');
  }
  for (const tank of ctx.db.tanks.room_id.filter(room_id)) {
    if (tank.seat === player.seat) {
      ctx.db.tanks.tank_id.update({ ...tank, active_upgrade: pickup.pickup_type });
      break;
    }
  }
  ctx.db.pickups.pickup_id.update({ ...pickup, active: false });
  publishEvent(ctx, room_id, 'pickup_claimed', `{"seat":${player.seat},"type":"${pickup.pickup_type}"}`);
});

export const restart_match = spacetimedb.reducer({ room_id: t.u64() }, (ctx, { room_id }) => {
  const room = roomById(ctx, room_id);
  if (!room) {
    throw new SenderError('Room not found');
  }
  if (room.status !== 'finished') {
    throw new SenderError('Match is not finished');
  }
  if (!playerForRoom(ctx, room_id, ctx.sender)) {
    throw new SenderError('Not in room');
  }

  for (const tank of ctx.db.tanks.room_id.filter(room_id)) {
    ctx.db.tanks.tank_id.update({
      ...tank,
      score: 0,
      alive: true,
      active_upgrade: '',
      last_fire_tick: 0n,
    });
  }

  resetRound(ctx, room_id);
  ctx.db.rooms.room_id.update({ ...room, status: 'playing', round_number: 1 });
  publishEvent(ctx, room_id, 'match_start', '{}');
  scheduleNextTick(ctx, room_id, 0n);
});

spacetimedb.clientDisconnected((ctx) => {
  const players = playersForIdentity(ctx, ctx.sender);
  for (const player of players) {
    removePlayerSeat(ctx, player.room_id, player.seat);
    maybeDestroyRoom(ctx, player.room_id);
  }
});

export const game_tick = spacetimedb.reducer({ arg: tickJobs.rowType }, (ctx, { arg }) => {
  const room = roomById(ctx, arg.room_id);
  if (!room) {
    ctx.db.tickJobs.tick_job_id.delete(arg.tick_job_id);
    return;
  }

  expirePickups(ctx, room.room_id);

  const maze = buildMaze(room.maze_seed);
  const dt = Number(TICK_MICROS) / 1_000_000;
  let winnerSeat: number | null = null;

  if (room.status === 'playing') {
    for (const tank of ctx.db.tanks.room_id.filter(room.room_id)) {
      if (!tank.alive) continue;

      let input = null;
      for (const rp of ctx.db.roomPlayers.room_id.filter(room.room_id)) {
        if (rp.seat === tank.seat) {
          input = rp;
          break;
        }
      }
      if (!input) continue;

      const next = advanceTank(
        maze,
        {
          seat: tank.seat,
          x: tank.x,
          y: tank.y,
          rotation: tank.rotation,
          alive: tank.alive,
          score: tank.score,
        },
        input.turn_dir,
        input.throttle,
        dt
      );

      let updatedTank = { ...tank, x: next.x, y: next.y, rotation: next.rotation };
      const cooldown = fireCooldownTicks(tank.active_upgrade);

      if (input.firing && arg.tick_number - tank.last_fire_tick >= cooldown) {
        insertBullets(ctx, room.room_id, tank.seat, arg.tick_number, updatedTank);
        updatedTank = { ...updatedTank, last_fire_tick: arg.tick_number };
      }

      ctx.db.tanks.tank_id.update(updatedTank);
      tryClaimPickup(ctx, room.room_id, updatedTank);
    }

    for (const bullet of [...ctx.db.bullets.room_id.filter(room.room_id)]) {
      const stepped = stepBullet(
        maze,
        {
          x: bullet.x,
          y: bullet.y,
          vx: bullet.vx,
          vy: bullet.vy,
          remainingBounces: bullet.remaining_bounces,
        },
        dt
      );

      if (!stepped) {
        ctx.db.bullets.bullet_id.delete(bullet.bullet_id);
        continue;
      }

      let hitSeat: number | null = null;
      let shieldBlocked = false;

      for (const tank of ctx.db.tanks.room_id.filter(room.room_id)) {
        if (!tank.alive) continue;
        if (
          bullet.owner_seat === tank.seat &&
          arg.tick_number - bullet.spawn_tick < BULLET_OWNER_IMMUNITY_TICKS
        ) {
          continue;
        }
        if (distance({ x: tank.x, y: tank.y }, { x: stepped.x, y: stepped.y }) >= 0.55) {
          continue;
        }

        if (tank.active_upgrade === 'shield') {
          ctx.db.tanks.tank_id.update({ ...tank, active_upgrade: '' });
          shieldBlocked = true;
          break;
        }

        hitSeat = tank.seat;
        ctx.db.tanks.tank_id.update({ ...tank, alive: false });
        break;
      }

      if (shieldBlocked) {
        ctx.db.bullets.bullet_id.delete(bullet.bullet_id);
        continue;
      }

      if (hitSeat !== null) {
        ctx.db.bullets.bullet_id.delete(bullet.bullet_id);
        for (const tank of ctx.db.tanks.room_id.filter(room.room_id)) {
          if (tank.seat === bullet.owner_seat) {
            const nextScore = tank.score + 1;
            ctx.db.tanks.tank_id.update({ ...tank, score: nextScore });
            publishEvent(
              ctx,
              room.room_id,
              'tank_hit',
              `{"hitSeat":${hitSeat},"ownerSeat":${bullet.owner_seat}}`
            );
            if (nextScore >= room.target_score) {
              winnerSeat = tank.seat;
            }
          }
        }
      } else {
        ctx.db.bullets.bullet_id.update({
          ...bullet,
          x: stepped.x,
          y: stepped.y,
          vx: stepped.vx,
          vy: stepped.vy,
          remaining_bounces: stepped.remainingBounces,
        });
      }
    }
  }

  if (winnerSeat !== null) {
    ctx.db.rooms.room_id.update({ ...room, status: 'finished' });
    publishEvent(ctx, room.room_id, 'match_over', `{"winnerSeat":${winnerSeat}}`);
    clearRoomDynamics(ctx, room.room_id);
  } else if (room.status === 'playing') {
    let hasDeadTank = false;
    for (const tank of ctx.db.tanks.room_id.filter(room.room_id)) {
      if (!tank.alive) hasDeadTank = true;
    }
    if (hasDeadTank) {
      ctx.db.rooms.room_id.update({ ...room, round_number: room.round_number + 1 });
      resetRound(ctx, room.room_id);
      publishEvent(ctx, room.room_id, 'round_reset', '{}');
    }
  }

  if (arg.tick_number % 120n === 0n && room.status === 'playing') {
    const cells = openCells(maze);
    if (cells.length > 0) {
      const cycle = Number(arg.tick_number / 120n);
      const cell = cells[cycle % cells.length];
      const pickup_type = PICKUP_TYPES[cycle % PICKUP_TYPES.length];
      const expiresMicros = pickupExpiresAtMicros(ctx.timestamp.microsSinceUnixEpoch, PICKUP_LIFETIME_MICROS);
      ctx.db.pickups.insert({
        pickup_id: 0n,
        room_id: room.room_id,
        pickup_type,
        x: cell.x,
        y: cell.y,
        active: true,
        expires_at: new Timestamp(expiresMicros),
      });
    }
  }

  ctx.db.tickJobs.tick_job_id.delete(arg.tick_job_id);
  if (room.status !== 'finished') {
    scheduleNextTick(ctx, room.room_id, arg.tick_number);
  }
});

setGameTickReducer(game_tick);
