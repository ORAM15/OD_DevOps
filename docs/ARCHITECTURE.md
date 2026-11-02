# Architecture

## Active runtime

- `src/main.tsx` mounts `src/game/GameApp.tsx`.
- `GameApp` handles Firebase Authentication and the local demo path.
- `GameCanvas` renders the original stylized village with React Three Fiber and Three.js.
- `GameUI` renders the village HUD, learning chapters, building catalog, economy, farm orders, Patch, and expedition overlays.
- `src/game/state/slice.ts` is the Zustand store and save boundary. Authenticated documents are stored at `slice1_players/{uid}`; local demo data is stored in browser local storage.
- `definitions.ts` contains buildings, learning content, resource rules, recipes, and orders. `activities.ts` contains production and expedition calculations.
- `server.ts` serves Vite middleware during development and `dist/` in production. Its pipeline endpoint is a time-based in-memory simulation.

## Save schema and map

The playable grid is 17 by 17 with a world tile size of 4. Save schema 8 migrates earlier saves from the former 12 by 12 grid: schema 5 and earlier non-headquarters coordinates receive a two-tile offset, and the headquarters is centered at coordinate (8, 8). Schema 6 already uses expanded coordinates; schema 7 adds Data and Containers balances, and schema 8 adds private local-demo clan state without shifting those coordinates again. Clan NPCs, invitations, roles, contributions, reputation, and activity are stored only in the player's save. There is no shared clan collection or cloud multiplayer service; cloud-mode controls keep the local demo disabled. Local migrations are written immediately; authenticated migrations are written to the owner document.

## Trust boundaries

- All cloud game saves are private to the authenticated document owner. Client state is not an anti-cheat authority.
- The Firebase web configuration is public client configuration. Private service credentials do not belong in Vite defines, browser bundles, or checked-in environment files.
- The pipeline and expedition mechanics are deterministic game simulations. The Express pipeline API retains at most 25 in-memory runs and loses them when the process restarts.
- The game does not perform real cyber operations or execute arbitrary browser-submitted commands.

## Frozen foundation

`Foundation-DevOps-COT/` remains the approved v1.0 baseline. Scope added by the current request is tracked in `docs/change-requests/CR-2026-11-02-game-expansion.md` rather than written into those frozen files.
