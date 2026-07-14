# Tank Trouble Clone (SpacetimeDB)

A Tank Trouble-style 2D maze tank game with local and online multiplayer, built with React + Canvas and a SpacetimeDB TypeScript module.

## Architecture

```mermaid
flowchart LR
  browser[ReactClient] -->|WebSocket reducers + subscriptions| maincloud[SpacetimeDB Maincloud]
  maincloud -->|authoritative 20Hz game_tick| sim[Rooms Tanks Bullets Pickups]
```

- **Server** ([server/](server/)): Authoritative simulation — rooms, tanks, bullets, pickups, scheduled `game_tick` at 20 Hz, disconnect cleanup, pickup expiry, rematch
- **Client** ([client/](client/)): React UI, canvas rendering, typed SpacetimeDB bindings, input → `submit_input` reducer

## Prerequisites

- Node.js 20+
- [SpacetimeDB CLI](https://spacetimedb.com/docs) 1.10+ (matches `spacetimedb` npm ^2.2.0)

## Local development

```bash
npm run install:all
cp client/.env.example client/.env

spacetime start
npm run publish:server
npm run generate:bindings
npm run dev:client
```

Open the Vite dev server URL. Pick **Local Play** for same-keyboard multiplayer (up to 4 seats, fill empty seats with bots) or **Host Online** to get a shareable room code. Every room opens in a lobby where players ready up (or the host force-starts), then a 3-2-1 countdown drops everyone into the maze.

### Controls

| Player | Move | Fire |
|--------|------|------|
| P1 | WASD | Space |
| P2 | Arrow keys | Enter |
| P3 | IJKL | U |
| P4 | Numpad 8456 | Numpad 0 |

Online players always use P1 controls on their keyboard regardless of seat. On touch devices, an on-screen D-pad and fire button appear automatically during a match.

## Production deployment

### One-time setup

1. Create a [SpacetimeDB Maincloud](https://spacetimedb.com) account and generate a CLI token:
   ```bash
   spacetime login
   ```
2. Create a Cloudflare Pages project named `tanktypeshit` (or update the deploy workflow).
3. Add GitHub repository secrets:
   - `SPACETIME_TOKEN` — Maincloud CLI auth token
   - `CLOUDFLARE_API_TOKEN` — token with Pages deploy permission
   - `CLOUDFLARE_ACCOUNT_ID` — your Cloudflare account ID
4. Add GitHub repository variable:
   - `VITE_SPACETIME_URI` — `wss://maincloud.spacetimedb.com`

### Deploy

Push to `main`. The [deploy workflow](.github/workflows/deploy.yml) will:

1. Publish the server module to Maincloud as `tank-game-prod`
2. Regenerate TypeScript bindings against production
3. Build the client with production env vars
4. Deploy `client/dist` to Cloudflare Pages

### Manual production publish

```bash
spacetime login
npm run publish:server:prod
spacetime generate tank-game-prod --lang typescript --out-dir client/src/module_bindings -p server -y --server maincloud
npm run build:client
```

Production client env vars live in [client/.env.production](client/.env.production).

### Identity tokens

The client stores an anonymous SpacetimeDB identity token in `localStorage` under `tank-game-spacetime-token`. This is SpacetimeDB's standard reconnect flow and is expected in production.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev:client` | Start Vite dev server |
| `npm run build:server` | Build SpacetimeDB module |
| `npm run publish:server` | Publish module to local SpacetimeDB |
| `npm run publish:server:prod` | Publish module to Maincloud (`tank-game-prod`) |
| `npm run generate:bindings` | Generate TypeScript client bindings |
| `npm test` | Run server + client tests |

## CI

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every push/PR: install, generate bindings, typecheck, build, test.

## Game features

- Local play and online room codes for up to 4 players, with lobby seating, ready checks, and a host "Start Match" override
- **Practice bots**: fill any open seat with an AI opponent that chases, dodges, and shoots — great for solo practice or padding out a local match
- 3-2-1-GO countdown before every match and rematch
- Ricocheting bullets, scoring, and automatic round resets when a tank dies
- Five pickups (6s expiry each): rapid fire, shield, spread shot, speed boost, and mega bounce
- Kill streak system with on-screen announcer callouts ("On a rampage!", "Unstoppable!", "Godlike!")
- Live kill feed, hit/win banners, and a persistent per-player career profile (games, wins, kills, best streak) synced via SpacetimeDB
- Juicy canvas presentation: muzzle flashes, explosions, pickup sparkles, screen shake, and glowing shield/streak auras — all built from lightweight particle effects, no image assets required
- Synthesized WebAudio sound effects (fire, hits, explosions, pickups, countdown, victory fanfare) with a one-click mute toggle
- On-screen touch controls for mobile/tablet play
- Play Again rematch after match end
- Automatic room cleanup when all players leave or disconnect
