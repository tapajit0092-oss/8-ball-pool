# Royal 8 Pool 3D

A browser-based, original 3D eight-ball pool game. It uses Three.js for the table, balls, cue and lighting, plus a deterministic fixed-step 2D table physics simulation rendered in 3D.

## Requirements
Node.js 18 or newer.

## Run locally
```bash
npm install
npm run dev
```

## Run physics tests
```bash
npm test
```

## Production build
```bash
npm run build
npm run preview
```

## Deploy to Vercel
1. Extract this ZIP.
2. Push the project folder to a GitHub repository.
3. Import the repository at https://vercel.com/new
4. Framework preset: Vite
5. Build command: `npm run build`
6. Output directory: `dist`
7. Deploy.

## Controls
- Move the mouse over the table to aim.
- Hold left mouse and drag backwards from the cue ball to set power.
- Release to shoot.
- Use the cue-ball spin control to set top/back/side spin.
- When ball-in-hand is shown, drag the cue ball to a legal position and release.
- `R`: restart rack. `P` or `Escape`: pause.
- The game supports local two-player pass-and-play.

## Included gameplay
- 15-ball triangle rack and cue ball.
- Solids and stripes assignment after the first legal group pot.
- Turn switching and turn retention after a legal pot.
- Scratch, wrong-first-contact and no-rail/no-pot fouls.
- Ball-in-hand after a foul.
- Eight-ball win/loss condition.
- Ball-ball collisions, cushion rebounds, rolling friction, pocket capture and cue-ball spin.
- Aiming guide, power meter, cue animation and ball spin rotation.

## Scope and originality
This is an original browser pool game inspired by common eight-ball controls and rules. It does not use Miniclip source code, logos, licensed cues, branded tables, artwork or proprietary assets. The physics is an arcade simulation tuned for responsive browser play, not a certified tournament-grade billiards solver. The project should be tested on target browsers before public release.


## Online multiplayer
The project includes room-code online play using PeerJS/WebRTC data channels. One player creates a room and shares the displayed 5-character code; the other player joins with that code. The host runs authoritative physics and sends game-state snapshots to the guest. Both players must use the same deployed site version. PeerJS public signalling is used by default; network/firewall restrictions can prevent some peer-to-peer connections, so online play should be tested on the actual networks before relying on it.


## Arcade polish and cue controls
- Blue-teal woven felt, glossy physical-material balls, refined cushion and pocket materials.
- Reduced visible pocket openings and shortened the projected aim guide.
- Cue sensitivity slider adjusts power gained per unit of backward drag.
- Aim direction is captured when the pull begins; subsequent drag movement changes power only, not direction.


## Full-table interface revision
- Reduced the header height and expanded the table viewport to fill the available game area.
- Moved the player indicators into a centred Player 1 vs Player 2 HUD.
- Moved spin and cue sensitivity into a compact corner button that opens a control panel.
- Added a hollow pocket well and a short visual sink animation when a ball is pocketed.
- Smoothed idle aim direction changes while preserving the locked direction throughout a cue pull.


## Combined final revision
This package preserves the original Three.js table and gameplay systems while using a compact top bar, centred Player 1 vs Player 2 HUD, corner spin popup, cue sensitivity, smoothed aiming, cue pull animation, hollow pocket wells, and ball-drop animation. The compact controls remain mounted so the startup UI update does not stop the render loop.


## Latest targeted update
- Hollow tapered pockets with visible recessed interiors rather than a flat disc at the cloth surface.
- Rounded table cabinet and cushion rails.
- Left-side break kitchen with a baulk line and restricted cue-ball placement before the opening break.
- Aim direction now follows the cursor in front of the cue ball; backward dragging continues to control shot power without changing the locked direction.


## Follow-up correction: shot power and pocket openings
- Restored the break-shot aiming path: clicking in front of the cue ball now starts aiming rather than being swallowed by the cue-ball placement handler.
- Cue-ball placement during the break still works when dragging directly from the cue ball itself.
- Backward dragging from the front-side aim point once again increases shot power, while keeping the chosen direction locked.
- Replaced the bright gold pocket rings with clear black pocket mouths and dark recessed throats.
