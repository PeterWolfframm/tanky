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

Open the Vite dev server URL. Create a **Local Room** for same-keyboard two-player (WASD+Space vs Arrows+Enter), or **Online Room** and share the room code.

### Controls

| Player | Move | Fire |
|--------|------|------|
| P1 | WASD | Space |
| P2 | Arrow keys | Enter |
| P3 | IJKL | U |
| P4 | Numpad 8456 | Numpad 0 |

Online players always use P1 controls on their keyboard regardless of seat.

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

- Local 2-player and online room codes (up to 4 players)
- Ricocheting bullets, scoring, round resets
- Pickups: rapid fire, shield, spread (with 6s expiry)
- Play Again rematch after match end
- Automatic room cleanup when all players leave or disconnect
