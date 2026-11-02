# Decision Log

| Date | Decision | Rationale | Status |
|---|---|---|---|
| (Baseline) | Initialized state records | Required by CP-0.1 baseline verification | Accepted |
| 2026-11-02 | Record CR-2026-11-02 without editing frozen foundation v1.0 | The owner directly requested the expanded game scope; the frozen project policy requires changes to be explicit and traceable. | Approved for implementation in this work session |
| 2026-11-02 | Expand the active world from 12×12 to 17×17 and migrate schema-v5 coordinates by two tiles | Provides the requested additional construction area while centering the existing Town Hall and retaining saved progress. | Implemented; schema-6 map coordinates are preserved in schema 7 |
| 2026-11-02 | Keep Patch scripted and keep Jenkins/Docker game workflows simulated | The current game does not require runtime LLM credentials or real infrastructure execution. | Accepted |
| 2026-11-02 | Persist six repeatable daily missions against UTC dates and award each mission once | Keeps refresh and cloud-session behavior deterministic while rewarding actual farm, order, construction, upgrade, repository fork, and Docker Yard actions. | Implemented; automated coverage added |
| 2026-11-02 | Represent repository forks as timed educational simulations with transactional one-time rewards | Teaches clone, branch, upstream, and synchronization concepts without making external GitHub requests. | Implemented; automated coverage added |
| 2026-11-02 | Route construction and upgrades through a two-builder FIFO queue and keep Builder AI deterministic | Makes builder capacity visible, preserves timers, and allows decisions to be explained and tested without random outcomes. | Implemented; automated coverage added |
| 2026-11-02 | Add Docker Yard as a deterministic image-build and container lifecycle simulation | Teaches image stages and container controls without requiring or contacting a Docker daemon; progress remains in local/cloud game saves. | Implemented; automated coverage added |
| 2026-11-02 | Tie Data to Git chapter and repository actions, and Containers credits to image builds and simulated runs | Gives each restored DevOps resource a deterministic source, a building-based capacity, a visible cost, and an in-game use. Schema 7 initializes balances without shifting schema-6 map coordinates again. | Implemented; automated coverage added |
| 2026-11-02 | Restore ID Hunters as a local-only NPC clan demo | Integrates saved member roles, simulated NPC invitations, real resource donations, local reputation, activity, and fork history while making it clear that cloud multiplayer and global rankings do not exist. Schema 8 persists this private demo state. | Implemented; automated coverage added |
