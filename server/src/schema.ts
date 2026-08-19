import { schema, table, t, type ReducerExport } from 'spacetimedb/server';

let gameTickReducerRef: ReducerExport<any, any> | undefined;

export function setGameTickReducer(reducer: ReducerExport<any, any>) {
  gameTickReducerRef = reducer;
}

export const rooms = table(
  { name: 'rooms', public: true },
  {
    room_id: t.u64().primaryKey().autoInc(),
    room_code: t.string().unique(),
    mode: t.string(),
    status: t.string(),
    round_number: t.u8(),
    target_score: t.u8(),
    maze_seed: t.u32(),
    owner_identity: t.identity(),
    created_at: t.timestamp(),
    phase_ends_at: t.timestamp(),
  }
);

export const roomPlayers = table(
  { name: 'room_players', public: true },
  {
    room_player_id: t.u64().primaryKey().autoInc(),
    room_id: t.u64().index('btree'),
    identity: t.identity().index('btree'),
    seat: t.u8(),
    display_name: t.string(),
    connected: t.bool(),
    ready: t.bool(),
    is_bot: t.bool(),
    input_seq: t.u32(),
    turn_dir: t.i8(),
    throttle: t.i8(),
    firing: t.bool(),
  }
);

export const tanks = table(
  { name: 'tanks', public: true },
  {
    tank_id: t.u64().primaryKey().autoInc(),
    room_id: t.u64().index('btree'),
    seat: t.u8().index('btree'),
    x: t.f32(),
    y: t.f32(),
    rotation: t.f32(),
    alive: t.bool(),
    score: t.u8(),
    active_upgrade: t.string(),
    last_fire_tick: t.u64(),
    streak: t.u8(),
    best_streak: t.u8(),
    deaths: t.u8(),
  }
);

export const playerStats = table(
  { name: 'player_stats', public: true },
  {
    identity: t.identity().primaryKey(),
    display_name: t.string(),
    games_played: t.u32(),
    wins: t.u32(),
    kills: t.u32(),
    deaths: t.u32(),
    best_streak: t.u32(),
  }
);

export const bullets = table(
  { name: 'bullets', public: true },
  {
    bullet_id: t.u64().primaryKey().autoInc(),
    room_id: t.u64().index('btree'),
    owner_seat: t.u8(),
    x: t.f32(),
    y: t.f32(),
    vx: t.f32(),
    vy: t.f32(),
    remaining_bounces: t.i8(),
    spawn_tick: t.u64(),
  }
);

export const pickups = table(
  { name: 'pickups', public: true },
  {
    pickup_id: t.u64().primaryKey().autoInc(),
    room_id: t.u64().index('btree'),
    pickup_type: t.string(),
    x: t.f32(),
    y: t.f32(),
    active: t.bool(),
    expires_at: t.timestamp(),
  }
);

export const roundEvents = table(
  { name: 'round_events', public: true },
  {
    event_id: t.u64().primaryKey().autoInc(),
    room_id: t.u64().index('btree'),
    kind: t.string(),
    payload: t.string(),
    created_at: t.timestamp(),
  }
);

export const tickJobs = table(
  { name: 'tick_jobs', public: false, scheduled: () => gameTickReducerRef! },
  {
    tick_job_id: t.u64().primaryKey().autoInc(),
    scheduled_at: t.scheduleAt(),
    room_id: t.u64().index('btree'),
    tick_number: t.u64(),
  }
);

export const spacetimedb = schema({
  rooms,
  roomPlayers,
  tanks,
  bullets,
  pickups,
  roundEvents,
  tickJobs,
  playerStats,
});
