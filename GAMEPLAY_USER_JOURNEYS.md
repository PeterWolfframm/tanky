# Tank Trouble Gameplay User Journeys

This document walks through concrete, realistic user scenarios from entry to victory, showing what players see, when, and how the game responds. Use these as visual regression tests and as a guide for UI/UX implementation.

---

## Journey 1: Local 2-Player Quickstart

**Scenario**: Two players on the same machine want to play a quick match.

**Actors**: Alice (Seat 0, P1) and Bob (Seat 1, P2), sharing a keyboard.

### Step 1: Initial Load
- **What Alice sees**: Main menu with "Connected" status, two large buttons: "Create Local Game" and "Create Online Game", a display name field (optional for local), and a control hint at the bottom: `P1: WASD+Space · P2: Arrows+Enter · P3: IJKL+U · P4: Numpad`.
- **Alice clicks**: "Create Local Game".

### Step 2: Local Lobby
- **What Alice and Bob see** (same screen):
  - **Room Code Display**: "XXXX" (placeholder, not used in local mode but shown for consistency).
  - **Mode label**: "Local Game — 2 Players".
  - **Maze rendered**: 19×13 grid with walls and open space. Two tanks visible in opposite corners (top-left in blue, top-right in green).
  - **Tank positions**: 
    - Seat 0 (Alice, blue): positioned at approximately `(1.5, 1.5)` world units (near top-left spawn).
    - Seat 1 (Bob, green): positioned at approximately `(17.5, 1.5)` world units (near top-right spawn).
  - **Both tanks face east** (rotation = 0 rad) and are **motionless**.
  - **Scoreboard** (top-right corner, seat-colored text):
    - `Alice: 0`
    - `Bob: 0`
  - **Status text** (below scoreboard): `Round 1 · First to 10 points` (yellow text, lobby color).
  - **Instruction text** (center-bottom): "Press any key to start! Alice: WASD+Space · Bob: Arrows+Enter"
  - No pickups or bullets are visible yet.

### Step 3: First Move
- **Alice presses**: `W` (forward).
  - **Immediate feedback**: Alice's blue tank rotates slightly left (it's already facing east; `W` says "go forward", not "turn").
  - **Server processes**: Alice's input at 80 ms cadence; tank begins moving forward.
- **50 ms later** (next snapshot poll):
  - Alice's tank has moved forward ~0.5 cells (server does the math; client just interpolates).
  - Scoreboard still shows 0–0.
  - **Status text changes** (yellow → green, playing color): `Round 1 · First to 10 points` + a **Toast** appears: "Match started!" (green background, 3000 ms duration, then fades).
  - Bob sees the same snapshot update; he now knows the game is live.

### Step 4: Bob Joins the Fight
- **Bob presses**: `ArrowLeft` (turn left).
  - Green tank rotates counter-clockwise (facing ~1.57 rad / 90°, north).
- **Bob presses**: `ArrowUp` (forward).
  - Green tank starts moving north into the maze.
- **Alice presses**: `Space` (fire).
  - **Red bullet appears** at Alice's tank position, moving east at bullet speed.
  - A "pew" sound plays (if audio is implemented; not spec'd here, but expected).

### Step 5: Bullet Ricochet
- **The bullet hits a wall** and bounces (server computed; client just receives the new bullet position next poll).
  - Bullet now moves in a new direction (e.g., north after bouncing off an east-facing wall).
- **Alice sees** the bullet continuing across the maze.
- **Bob is focused on navigating** the maze corridors and doesn't notice the bullet at first.

### Step 6: A Hit
- **The bullet reaches Bob's position**.
  - Bob's tank `alive` field flips to `false` in the next snapshot.
  - **Toast appears**: "Hit! Seat 1 was tagged." (orange text, 3000 ms).
  - **Bob's tank disappears** from the maze (or fades briefly).
  - **Scoreboard updates**: `Alice: 1 · Bob: 0`.
  - **Status text**: Still `Round 1 · First to 10 points`.

### Step 7: Bob Respawns
- **500 ms later** (server-side respawn delay, not spec'd but realistic):
  - Bob's tank reappears at the top-right spawn corner, `alive: true`, facing east again.
  - **No Toast** — respawns are silent.

### Step 8: The Match Escalates
- Players continue playing for several rounds. Alice lands a few more hits. Eventually, Alice reaches 10 points.
  - After Alice's 10th hit lands:
    - **Toast appears**: "Match over! Seat 0 wins." (pink text).
    - **Status text** changes to `Round 8 · First to 10 points`.
    - Both tanks freeze (input stops being accepted).
    - **Match-Over Overlay** appears (full-screen dark semi-transparent background with a centered white card):
      ```
      ┌─────────────────────┐
      │  Alice wins!        │
      │                     │
      │  Final score after  │
      │  8 rounds.          │
      │                     │
      │  [ Play Again ]     │
      └─────────────────────┘
      ```

### Step 9: Play Again or Quit
- **Alice clicks**: "Play Again" button.
  - Server calls `restartMatch`.
  - Both tanks' scores reset to 0.
  - Both tanks teleport to their spawn corners (blue top-left, green top-right).
  - Overlay fades.
  - Status text changes back to yellow: `Round 1 · First to 10 points`.
  - Instruction text reappears: "Press any key to start!"
  - The game is ready for another match (steps 3–8 repeat).
- **Alternatively, Alice clicks outside the overlay or presses Escape**:
  - Overlay closes.
  - "Return to Menu" button appears.
  - Clicking it calls `leaveRoom` and returns to the main menu (step 1).

---

## Journey 2: Online Game (Create & Solo Wait)

**Scenario**: Charlie wants to play online and create a room for friends to join.

**Actor**: Charlie (will be Seat 0).

### Step 1: Main Menu
- Charlie sees the main menu (as in Journey 1).
- Charlie enters display name "CharlieBrown" in the name field.
- Charlie clicks "Create Online Game".

### Step 2: Online Lobby (Creator's View, Waiting)
- **Room Code** is prominently displayed in the center: `"P2X9"` (generated by server, 4 characters).
- **Mode label**: "Online Game — 1/4 players ready".
- **Maze is rendered** with all 4 tank spawn locations visible (corners). Charlie's tank (blue, Seat 0) is at top-left. The other 3 corners are empty (no tanks).
- **Scoreboard** shows only Charlie (Seat 0):
  - `CharlieBrown: 0`
  - (Seats 1–3 are dark/grayed-out, showing placeholder names: `Empty Seat 1`, `Empty Seat 2`, `Empty Seat 3`).
- **Status text** (yellow, lobby color): `Waiting for players...`
- **Ready Button**: Charlie sees a large "Ready" button (not yet clickable, or clickable but grayed out, since the game requires ≥2 players to start).
- **Instructions**: "Share the room code with friends: P2X9 · Waiting for at least 2 players to be ready."

### Step 3: Charlie Clicks Ready (Alone)
- Charlie clicks the "Ready" button anyway (let's say it's enabled).
- **UI updates**: Button changes to checkmark + "You are ready" text.
- **Status text** remains: `Waiting for 1 more player...` (since only 1 player is ready, and minimum is 2).
- Charlie **cannot** fire or move yet — the game is waiting.

### Step 4: Friend Diana Joins (5 seconds later)
- Diana enters the room code "P2X9" on her device.
- Diana enters display name "Diana_Danger".
- Diana clicks "Join Room".
- **Server seats Diana** at Seat 1 (first available).
- **Server triggers insert into `roomPlayers`** table.
- **Charlie's snapshot updates** (via SpacetimeDB subscription):
  - Scoreboard now shows:
    - `CharlieBrown: 0` (Seat 0, Charlie already ready)
    - `Diana_Danger: 0` (Seat 1, new, not ready yet)
  - **Toast appears** on Charlie's screen: "Diana_Danger joined the game!"
  - **Status text**: `Waiting for 1 more player to be ready...`

### Step 5: Diana's View (Online Lobby, After Join)
- Diana sees the same maze and 4-tank-corner layout.
- Her tank (green, Seat 1) is positioned at top-right spawn.
- **Scoreboard**:
  - `CharlieBrown: 0` with a **green checkmark** (already ready).
  - `Diana_Danger: 0` (her name, not ready yet).
  - Seats 2 & 3: `Empty Seat 2`, `Empty Seat 3` (grayed out).
- **Ready Button**: Enabled and clickable.
- **Instructions**: "Room code: P2X9 · Ready up to start!"

### Step 6: Diana Clicks Ready
- Diana clicks "Ready".
- **Diana's Ready Button** changes to checkmark + "You are ready".
- **Server detects**: 2 seated players (Charlie & Diana), and both are ready.
- **Server transitions room** from `'lobby'` to `'playing'`.
- **Server emits a `match_start` event**.
- **Both Charlie and Diana receive a new snapshot** with `status: 'playing'` and a **Toast**: "Match started!"
- **Status text** on both screens changes from yellow to green: `Round 1 · First to 10 points`.
- **Instruction text** disappears; both players can now move and fire freely.

### Step 7: First Moves in Online Mode
- Charlie and Diana can now move independently, see each other's tanks in real-time (with the usual 50 ms snapshot latency), and shoot.
- Each player only has control over their own seat:
  - Charlie's WASD/Space inputs control only the blue tank (Seat 0).
  - Diana's WASD/Space inputs control only the green tank (Seat 1).
- The gameplay loop (firing, ricocheting, hits, pickups, respawns) is identical to Journey 1, except:
  - There are only 2 active players (Seats 0 & 1); Seats 2 & 3 remain empty in the scoreboard.
  - Each player's snapshot may have slight network latency differences, but the server is authoritative (no desync).

### Step 8: Match Progression
- Charlie and Diana play rounds; score accumulates. Eventually, one reaches 10 points.
- **Match ends** (same as Journey 1, step 8): Match-Over Overlay appears on both screens, showing the winner.
- Both players see the same winner (server-authoritative).

### Step 9: Rematch or Leave
- Players can click "Play Again" (same as Journey 1) or click outside/press Escape to return to menu.
- If either player disconnects during play (browser closes, network failure), the server calls `leaveRoom` (or the server detects the disconnect and cleans up after a timeout).

---

## Journey 3: Online Game (Late Join Mid-Lobby)

**Scenario**: Evan joins an existing online room while other players are waiting.

**Actors**: Charlie (Seat 0, ready), Diana (Seat 1, not ready), Evan (joining as Seat 2).

**Precondition**: Charlie and Diana are in the lobby (online mode, `status: 'lobby'`, Charlie is ready, Diana is not).

### Step 1: Evan Enters Room Code
- Evan enters "P2X9" and display name "Evan_ExplosiveExpert".
- Evan clicks "Join Room".
- **Server seats Evan** at Seat 2 (first available).

### Step 2: Evan's Online Lobby View
- Evan sees:
  - **Maze** with 4 spawn corners visible; his tank (orange, Seat 2) is at bottom-left.
  - **Scoreboard**:
    - `CharlieBrown: 0` (Seat 0, with green checkmark, ready).
    - `Diana_Danger: 0` (Seat 1, no checkmark, not ready).
    - `Evan_ExplosiveExpert: 0` (Seat 2, his name, not ready).
    - `Empty Seat 3` (grayed out).
  - **Status text** (yellow): `Waiting for 2 more players to be ready...` (Charlie ready, Diana & Evan not ready).
  - **Ready Button**: Enabled.

### Step 3: Charlie and Diana See Evan Join
- Both Charlie and Diana receive updated snapshots showing:
  - Evan's tank (orange) at the bottom-left spawn.
  - **Toast on both screens**: "Evan_ExplosiveExpert joined the game!"
  - **Status text** on both screens updates: `Waiting for 2 more players to be ready...` (Charlie ready, Diana & Evan not).

### Step 4: Evan and Diana Get Ready
- Diana clicks "Ready". Her button becomes checkmark.
- Evan clicks "Ready". His button becomes checkmark.
- **Server detects**: 3 seated players (Charlie, Diana, Evan), and all are ready.
- **Server transitions room** to `'playing'`.
- **All three players receive** `status: 'playing'` snapshot and **Toast**: "Match started!"
- **Status text** turns green: `Round 1 · First to 10 points`.

### Step 5: 3-Player Match
- Charlie, Diana, and Evan play with 3 active tanks (blue, green, orange).
- Seat 3 remains empty; no purple tank in the maze.
- Gameplay is the same as 2-player, except 3-way chaos, more bullets, etc.

---

## Journey 4: Online Game (4-Player Full Room)

**Scenario**: A full 4-player match with all seats occupied.

**Actors**: Charlie (Seat 0), Diana (Seat 1), Evan (Seat 2), Fiona (Seat 3).

**Precondition**: All four are seated and ready; `status: 'playing'`.

### Step 1: First Snapshot (All Players)
- **Maze** with all 4 spawn corners occupied:
  - Blue tank (Seat 0, Charlie) at top-left.
  - Green tank (Seat 1, Diana) at top-right.
  - Orange tank (Seat 2, Evan) at bottom-left.
  - Purple tank (Seat 3, Fiona) at bottom-right.
- **Scoreboard** shows all 4 names with 0 scores.
- **Status text** (green): `Round 1 · First to 10 points`.

### Step 2: Chaos Ensues
- All 4 players fire and move independently.
- Bullets ricochet; pickups spawn randomly in the maze.
- Hits are tracked and reported via Toast: "Hit! Seat X was tagged."
- Scores increment.

### Step 3: Pickup Claimed
- **Charlie's tank touches a gold-colored pickup** (rapid_fire type) at `(9.5, 6.5)` world coords.
  - **Toast appears**: "Pickup: rapid_fire" (on all screens, or just Charlie's — spec §9 says all see toasts, so assume all screens).
  - **Charlie's tank** now has `activeUpgrade: 'rapid_fire'`.
  - **Scoreboard** updates Charlie's line: `CharlieBrown: 3 · rapid_fire` (if he had 3 points; the upgrade is shown in addition to score).
  - Charlie's fire rate increases (server-side; client just renders the upgraded state, no simulation).

### Step 4: Shield Pickup
- **Diana touches a teal-colored pickup** (shield type).
  - **Toast**: "Pickup: shield" (all screens).
  - **Diana's tank** now renders a stroked circle (shield ring) around it (radius 18 px, semi-transparent teal, line width 3 px).
  - **Scoreboard**: `Diana_Danger: 5 · shield`.

### Step 5: Hit During Upgraded State
- **Charlie (rapid_fire active) fires multiple times in quick succession**.
  - Multiple bullets appear at Charlie's tank position, fanning out or firing in rapid bursts.
  - One bullet hits Evan's tank.
  - **Toast**: "Hit! Seat 2 was tagged."
  - **Scoreboard**: `CharlieBrown: 6 · rapid_fire`.

### Step 6: Shield Saves Diana
- **One of Charlie's rapid-fire bullets heads toward Diana** (shield active).
  - **Diana's tank** is struck by the bullet.
  - **Diana's shield ring absorbs the hit** (visual: the ring briefly flashes or pulses, no damage to the tank).
  - **Scoreboard does NOT update** (shield prevented the hit).
  - **No Toast** — shields are silent (or a small "Shield absorbed hit!" toast, spec is unclear, so assume silent).
  - Diana's tank remains `alive: true`, stays in place, shield still active.

### Step 7: Shield Expires (Assumption)
- A few seconds later (server decides the upgrade duration), Diana's shield expires.
- **Diana's tank** no longer renders the shield ring.
- **Scoreboard**: `Diana_Danger: 5` (no upgrade label).

### Step 8: Match Reaches First Win
- **Fiona's score reaches 10** (she lands the final hit on Charlie).
  - **Toast**: "Match over! Seat 3 wins."
  - **Status text**: `Round 5 · First to 10 points`.
  - **Both tanks freeze**.
  - **Match-Over Overlay** appears on all 4 screens (full-screen dark overlay, centered white card):
    ```
    ┌─────────────────────┐
    │  Fiona wins!        │
    │                     │
    │  Final score after  │
    │  5 rounds.          │
    │                     │
    │  [ Play Again ]     │
    └─────────────────────┘
    ```

### Step 9: Rematch Decision
- All 4 players see the same overlay with Fiona's name.
- **If Charlie clicks "Play Again"**:
  - His input sends `restartMatch({ roomId })` to the server.
  - Server resets all scores to 0, all tanks to spawn positions, all upgrades cleared, `roundNumber: 1`.
  - **All 4 players** receive the updated snapshot.
  - **Overlay fades**, status text turns yellow (lobby → playing again), and the 4-player match restarts (step 1 repeats).
- **If any player clicks outside the overlay**:
  - Overlay closes.
  - A "Return to Menu" button appears.
  - Clicking it calls `leaveRoom` for that player only.
  - That player's tank disappears from the maze on all screens.
  - **Toast on remaining players' screens**: "Charlie left the game."
  - Room transitions to `'finished'` or reverts to `'lobby'` depending on server logic (not spec'd; assume room closes if only 1 player remains).

---

## Journey 5: Online Game (Disconnection & Rejoin)

**Scenario**: Diana's browser tab crashes mid-match. She comes back and the room is still active.

**Actors**: Charlie (Seat 0), Diana (Seat 1, disconnects and reconnects), Evan (Seat 2).

**Precondition**: 3-player match in progress, `status: 'playing'`.

### Step 1: Diana's Tab Crashes
- Diana's connection is lost (network error, tab close, etc.).
- **Before tab close**: `beforeunload` event fires, calling `leaveRoom({ roomId })` (best-effort; may not complete before the tab closes).

### Step 2: Charlie and Evan's View
- **Toast appears**: "Diana_Danger left the game." (on both remaining screens).
- **Scoreboard** shows only Charlie and Evan (Diana's line disappears or grays out).
- **Maze** shows only 2 tanks (blue and orange); the green tank (Seat 1, Diana) vanishes.
- **Status text** might update to "2/3 players" or "Waiting for players..." (spec says room behavior on player drop is not specified; assume the game pauses or waits).

### Step 3: Diana Reconnects (Same Device, Same Browser, 10 Seconds Later)
- Diana refreshes the tab or navigates back to the game URL.
- **Client re-establishes SpacetimeDB connection** using the stored identity token (`localStorage['tank-game-spacetime-token']`).
- `watchMembership` resubscribes to `roomPlayers` and detects that Diana is **already seated** at Seat 1, **in the same room** (Room ID known from prior connection).
- **Game Scene initializes** and reads the current `GameSnapshot`.

### Step 4: Diana's Restored View
- **Maze is rendered** with current tank positions.
- Charlie's blue tank is at some position in the maze (mid-match).
- Evan's orange tank is at another position.
- **Diana's green tank is back at Seat 1's spawn corner** (server may have respawned her after disconnect, or she is in-place at her last position; spec is unclear, assume spawn-reset on rejoin).
- **Scoreboard** shows all 3 names with their current scores (Charlie 4, Evan 3, Diana 2, if that's where they were).
- **Status text** (green): `Round X · First to 10 points`.
- **No Toast** on Diana's screen — the game didn't pause for everyone, only Diana saw the "left" message.

### Step 5: Game Resumes
- Diana can now move and fire again.
- Charlie and Evan never see an update on Diana's rejoin (they already know she's gone; from the server's perspective, she left and came back, but they weren't told).
- Game play continues with 3 active tanks.

### Step 6: Match End & Overlay
- Game proceeds normally until someone reaches 10 points.
- **Match-Over Overlay** appears on all 3 screens (if all 3 are still connected).

---

## Journey 6: Spectator Scenario (Full Room, Late Joiner)

**Scenario**: 4 players are already in a match; a 5th person (Grace) tries to join.

**Actors**: Charlie, Diana, Evan, Fiona (playing), Grace (joining).

**Precondition**: 4-player match in progress, room is full.

### Step 1: Grace Tries to Join
- Grace enters room code "P2X9" and clicks "Join Room".
- **Server detects**: room already has 4 seats (full), cannot seat Grace.
- **Server returns error** (join fails).

### Step 2: Client Handles Error
- **Grace's client displays a Toast**: "Room full — spectating only." or "Cannot join: room is full."
- Grace is **not seated** in the room; she cannot control a tank.
- Grace's connection to the room is closed (or read-only, depending on implementation).
- Grace returns to the main menu.

---

## Journey 7: Local Game with Spectators (4-Player Local)

**Scenario**: Two players actively play; two others watch (optional scenario, shows all 4 control bindings).

**Actors**: Alice (Seat 0, P1), Bob (Seat 1, P2), Carol (Seat 2, P3, spectating), Dave (Seat 3, P4, spectating).

### Step 1: Local Game Creation (Alice's Step)
- Alice clicks "Create Local Game".
- **All 4 seats are available in local mode** (no server seat assignment).

### Step 2: Local Lobby with 4 Tanks Visible
- **Maze** shows all 4 tank spawn corners occupied:
  - Blue (Seat 0, Alice).
  - Green (Seat 1, Bob).
  - Orange (Seat 2, Carol).
  - Purple (Seat 3, Dave).
- **Scoreboard** shows all 4 names (or placeholders): Alice 0, Bob 0, Carol 0, Dave 0.
- **Control hint text**: `P1: WASD+Space · P2: Arrows+Enter · P3: IJKL+U · P4: Numpad`.

### Step 3: Alice and Bob Play, Carol & Dave Control P3 & P4
- Alice presses `W` → Alice's tank moves.
- Bob presses `ArrowUp` → Bob's tank moves.
- Carol presses `I` → Carol's tank moves.
- Dave presses `Numpad8` → Dave's tank moves.
- All 4 tanks can move and fire independently on one keyboard.
- **Scoreboard updates** for all 4 as they score hits.

### Step 4: Carol Lands a Hit
- **Carol's tank fires and hits Bob**.
  - **Toast**: "Hit! Seat 1 was tagged."
  - **Bob's tank disappears** (respawn timer).
  - **Scoreboard**: `Alice: 0 · Bob: 0 · Carol: 1 · Dave: 0`.

### Step 5: Match Progresses with 4 Players
- All 4 continue playing.
- Eventually, one reaches 10 points (let's say Alice).
- **Match-Over Overlay**: "Alice wins! Final score after X rounds."
- "Play Again" button is available.

---

## Journey 8: Round Progression & Round Events

**Scenario**: Detailed walkthrough of a single match's round progression.

**Actors**: Charlie (Seat 0), Diana (Seat 1).

### Step 1: Match Starts
- `status: 'playing'`, `roundNumber: 1`, both scores 0.
- **Toast**: "Match started!"
- **Status text** (green): `Round 1 · First to 10 points`.

### Step 2: First Kill (Round 1)
- Charlie hits Diana.
- **Toast**: "Hit! Seat 1 was tagged."
- **Scoreboard**: `Charlie: 1 · Diana: 0`.
- **Status text**: `Round 1 · First to 10 points` (no change; we're still on round 1).

### Step 3: Diana Respawns & Hits Back (Round 1)
- Diana respawns at her spawn corner.
- Diana immediately fires and hits Charlie.
- **Toast**: "Hit! Seat 0 was tagged."
- **Scoreboard**: `Charlie: 1 · Diana: 1`.
- **Status text**: Still `Round 1 · First to 10 points`.

### Step 4: Second Kill (Round 2)
- Charlie respawns and hits Diana again.
- **Toast**: "Hit! Seat 1 was tagged."
- **Scoreboard**: `Charlie: 2 · Diana: 1`.
- **Status text**: `Round 2 · First to 10 points` (round number incremented because a tank was eliminated).

### Step 5: Multiple Rounds
- This pattern repeats: hit → respawn → hit → round number increments.
- After each hit, the status text updates: `Round 3`, `Round 4`, etc.
- Scores accumulate: Charlie 3, Diana 1 → Charlie 4, Diana 1 → Charlie 5, Diana 2, etc.

### Step 6: Approaching Victory
- Charlie's score: 9, Diana's score: 7.
- **Status text**: `Round 12 · First to 10 points`.

### Step 7: Final Hit
- Charlie fires and hits Diana for the 10th time.
- **Toast**: "Match over! Seat 0 wins."
- **Scoreboard** freezes: `Charlie: 10 · Diana: 7`.
- **Status text**: `Round 12 · First to 10 points` (no increment because the match ended).
- **Match-Over Overlay**: "Charlie wins! Final score after 12 rounds."

---

## Journey 9: UI State During Connection Loss

**Scenario**: Network latency or disconnection mid-match.

**Actors**: Charlie (online player).

### Step 1: Connection Maintained (Normal)
- **Status text** (top-left or header): "Connected" (green indicator).
- Game updates at 50 ms intervals.

### Step 2: Network Hiccup (~500 ms delay)
- Snapshot polls slow down; no new snapshots for ~1 second.
- **Status text** changes to: "Connecting..." (yellow indicator).
- Tanks on screen **freeze** (continue displaying their last known position; no interpolation forward).
- Input is still being sent (or queued).
- **No Toast** — this is expected transient delay.

### Step 3: Connection Restored
- Snapshots resume at normal 50 ms cadence.
- **Status text** changes back to: "Connected" (green).
- **All tanks jump to their new positions** (queued updates all arrive).
- Gameplay resumes smoothly.

### Step 4: Connection Lost Permanently
- No snapshots for >5 seconds (threshold spec'd by the connection module, not Phaser).
- **Status text**: "Disconnected" (red indicator).
- **Modal overlay** appears: "Connection lost. Reconnecting..." with a spinner.
- Player cannot input commands.
- Client attempts to reconnect (managed by `spacetime/connection.ts`, not Phaser).

### Step 5: Reconnection Succeeds
- **Modal closes**.
- **Status text**: "Connected" (green).
- Last snapshot is reloaded; game state is restored.
- Gameplay resumes (same as step 3).

### Step 6: Reconnection Fails (Player Leaves Room)
- After ~30 seconds of failed reconnection, a modal appears: "Disconnected. Return to menu?"
- Player clicks "OK".
- `leaveRoom` is called (if possible; may be a no-op if still disconnected).
- Client navigates back to main menu.
- **Status text**: "Connecting..." (server connection attempt continues in the background).

---

## Journey 10: Shield Pickup Mechanics (Deep Dive)

**Scenario**: Diana claims a shield and uses it strategically.

**Actors**: Charlie (Seat 0), Diana (Seat 1).

**Precondition**: Match in progress, scores tied 3–3.

### Step 1: Shield Pickup Spawns
- Server spawns a teal circular pickup at `(10, 7)` world coords.
- **Scoreboard** does not show the pickup location (not spec'd for display).
- **Maze** renders the teal circle at the pickup's position.

### Step 2: Diana Grabs Shield
- Diana navigates her tank to the pickup position.
- **Collision check** (server-side): Diana's tank overlaps the pickup.
- **Pickup is destroyed** (disappears from snapshot).
- **Diana's tank** is granted `activeUpgrade: 'shield'`.
- **Scoreboard** updates: `Diana_Danger: 3 · shield`.
- **Toast** appears (all screens): "Pickup: shield".
- **Diana's tank** now renders a stroked circle (semi-transparent teal ring, radius 18 px) **behind** the hull (at z-depth just before the hull).

### Step 3: Charlie Fires at Diana (Shield Active)
- Charlie fires a bullet toward Diana.
- Bullet travels across the maze.
- **Collision check** (server-side): Bullet overlaps Diana's tank.
- **Shield check**: Diana has `activeUpgrade: 'shield'` active.
- **Result**: Bullet is destroyed (absorbed by shield), Diana's tank is **not damaged** (alive remains true, position unchanged).
- **Scoreboard does NOT update** (no point awarded to Charlie).
- **No Toast** — shields are silent in this implementation.
- **Diana's tank** visually remains intact with the shield ring still visible.

### Step 4: Shield Persists
- Diana's tank continues to move and fire.
- **Multiple bullets** from Charlie hit Diana's tank; all are absorbed.
- **Scoreboard** still shows: `Diana_Danger: 3 · shield`.
- **Charlie's Scoreboard** still shows: `Charlie: 3` (no new points).

### Step 5: Shield Expires (Server Decides Duration)
- After ~10 seconds (server logic, not spec'd), shield expires.
- **Diana's tank** stops rendering the shield ring.
- **Scoreboard**: `Diana_Danger: 3` (no upgrade label).
- **No Toast** — expiration is silent.

### Step 6: Diana is Vulnerable Again
- Charlie fires another bullet at Diana.
- **Collision check**: Bullet overlaps Diana's tank.
- **No shield**: Diana has `activeUpgrade: ''` (empty string).
- **Result**: Diana's tank is hit; `alive: false`.
- **Toast**: "Hit! Seat 1 was tagged."
- **Scoreboard**: `Charlie: 4 · Diana: 3`.
- Diana's tank disappears and respawns at her spawn corner.

---

## Journey 11: Rapid-Fire Pickup and High-Rate Firing

**Scenario**: Charlie claims a rapid-fire pickup and unleashes a volley.

**Actors**: Charlie (Seat 0), Diana (Seat 1), Evan (Seat 2).

### Step 1: Rapid-Fire Pickup Spawns
- Server spawns a gold circular pickup at `(5, 8)`.
- **Maze** renders the gold circle.

### Step 2: Charlie Grabs Rapid-Fire
- Charlie navigates to the pickup.
- **Collision**: Pickup is destroyed.
- **Charlie's tank** receives `activeUpgrade: 'rapid_fire'`.
- **Scoreboard**: `Charlie: 2 · rapid_fire`.
- **Toast**: "Pickup: rapid_fire".
- **No visual change to Charlie's tank** (rapid-fire affects fire rate, not appearance; spec §4 does not mention a visual marker for rapid-fire).

### Step 3: Charlie Fires Rapidly
- Charlie holds down the fire key (`Space` for Charlie).
- **Server processes input**: Charlie is firing continuously.
- **Bullets spawn at Charlie's tank** in rapid succession (e.g., every 100 ms instead of the default 300 ms; not spec'd, but assumed).
- **Multiple bullets** appear on screen heading toward Diana and Evan.

### Step 4: Volley Hits Diana
- One of Charlie's bullets hits Diana.
- **Toast**: "Hit! Seat 1 was tagged."
- **Scoreboard**: `Charlie: 3 · rapid_fire · Diana: 1`.
- Diana's tank is destroyed; she respawns.

### Step 5: Volley Hits Evan
- Another of Charlie's bullets hits Evan.
- **Toast**: "Hit! Seat 2 was tagged."
- **Scoreboard**: `Charlie: 4 · rapid_fire · Evan: 0`.
- Evan respawns.

### Step 6: Rapid-Fire Expires
- After ~8 seconds (server logic), Charlie's rapid-fire expires.
- **Charlie's tank** is no longer enhanced.
- **Scoreboard**: `Charlie: 4` (no upgrade label).
- **No Toast**.

### Step 7: Normal Fire Rate Resumes
- Charlie continues firing, but at the default slower rate.

---

## Journey 12: Spread Shot Pickup (Hypothetical)

**Scenario**: A "spread" shot pickup grants Charlie a 3-way fire spread.

**Actors**: Charlie, Diana, Evan.

### Step 1: Spread Pickup Spawns & Charlie Grabs It
- Gold circular pickup (or a third color, not spec'd) at `(12, 4)`.
- Charlie navigates to it.
- **Pickup destroyed**: Charlie receives `activeUpgrade: 'spread'`.
- **Scoreboard**: `Charlie: 1 · spread`.
- **Toast**: "Pickup: spread".

### Step 2: Charlie Fires with Spread
- Charlie presses `Space`.
- **Server processes**: Instead of one bullet, three bullets spawn from Charlie's tank:
  - One straight ahead (at Charlie's rotation angle).
  - One 45° left of Charlie.
  - One 45° right of Charlie.
- **Bullets spawn** in a fan pattern.

### Step 3: Spread Shot Hits Multiple Targets
- One bullet hits Diana.
- Another bullet (from the fan) hits Evan.
- **Toast** (×2): "Hit! Seat 1 was tagged." / "Hit! Seat 2 was tagged."
- **Scoreboard**: `Charlie: 3 · spread · Diana: 1 · Evan: 0`.
- Both Diana and Evan are marked as hit and respawn.

### Step 4: Spread Expires
- After ~8 seconds, spread expires.
- **Charlie's tank**: no upgrade label.
- Fire returns to single bullet per shot.

---

## Common Toast Messages Reference

Use these exact strings (from §9) for all Toast notifications:

- **Match start**: `"Match started!"`
- **Hit**: `"Hit! Seat {seatNumber} was tagged."`
- **Pickup**: `"Pickup: {type}"` (e.g., `"Pickup: shield"`, `"Pickup: rapid_fire"`, `"Pickup: spread"`)
- **Round reset**: `"Round reset — back to spawns."` (if this event is ever emitted; spec §9 lists it, but it's unclear when it fires)
- **Match over**: `"Match over! Seat {seatNumber} wins."` or `"{playerName} wins!"` (depends on implementation; spec uses seat, recommend using name for clarity)
- **Player join**: `"{playerName} joined the game."` (not spec'd but expected)
- **Player left**: `"{playerName} left the game."` (not spec'd but expected)
- **Connection status**: `"Connected"` / `"Connecting..."` / `"Disconnected"` (status text, not Toast, but shown in top-left)

---

## Notes for Implementers

1. **Timing**: All time values (Toast duration: 3000 ms, respawn delays, upgrade expiry times) are inferred from common game design patterns; the spec does not prescribe them. Confirm these with the server simulation (`server/src/game_logic.ts`) before coding.

2. **Interpolation**: Tanks lerp between snapshots with alpha = 0.35 (§5). Bullets and pickups do not lerp (they jump to new positions). Rotations may have wraparound artifacts (long-way spin from 170° to –170°), which is a pre-existing bug.

3. **Camera**: Fixed to `(0, 0)`, never pans or follows. The entire maze is always visible.

4. **Seat Colors** (exact hex from §4):
   - Seat 0: `#4cc9f0` (blue)
   - Seat 1: `#90be6d` (green)
   - Seat 2: `#f4a261` (orange)
   - Seat 3: `#b388ff` (purple)

5. **UI Colors** (exact hex from §9):
   - Lobby text: `#ffd166` (yellow)
   - Playing text: `#06d6a0` (teal, green-ish)
   - Finished text: `#ef476f` (pink/red)
   - Match-over overlay background: `rgba(8, 12, 20, 0.72)` (dark semi-transparent)

6. **Testing**: Use these journeys as acceptance criteria. Implement each journey step-by-step; if any step produces a different UI state or message than described, it's a bug or spec deviation.
