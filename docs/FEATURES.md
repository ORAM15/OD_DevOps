# Feature Status

Status reflects the active application code, not the full requested roadmap. Verification is recorded in `docs/project-state/VALIDATION_RECORD.md`.

| Feature | Current status | Notes |
|---|---|---|
| Original 3D village, selection, camera, construction placement | Implemented; automated checks pass, visual walkthrough pending | Three.js scene with a 17 by 17 grid, expanded terrain boundary, and building collision checks. |
| 12 by 12 save migration | Implemented; automated tests pass | Schema 5 and earlier coordinates are offset into schema 6; schema 6 saves keep their expanded coordinates, schema 7 adds Data and Containers, and schema 8 adds private local-demo clan state. |
| Town Hall and technology gating | Implemented | Git, CI/CD, and Docker chapters require buildings and progression. |
| Patch contextual mentor | Implemented | Scripted state-based guidance; does not require a model API key. |
| Lessons, practical challenges, quizzes, and one-time rewards | Implemented | Three-question chapter quizzes and gated chapter rewards. |
| Production, crops, processing, and repeatable village orders | Implemented | Gold and Elixir production plus crop/processed-good economy. |
| Scout training and expedition | Implemented as a deterministic fictional simulation | No external systems are contacted. |
| BuildPower, Data, and Containers resource economy | Implemented as a single-player game economy; automated checks pass | Data is awarded by the completed Git chapter and timed repository forks, then spent on later forks; active Git Base levels set Data capacity. Image builds create capped Containers deployment credits; starting a simulated run spends one, and Docker Yard levels set capacity. BuildPower, Gold, and Elixir retain their existing building, village, and training uses. |
| Builder count, construction/upgrade queue, and Builder AI | Implemented; automated checks pass | Two saved builders, FIFO job assignment, timed upgrades, and deterministic Resource/Level/Balanced priorities with visible decision reasons and 3D workers. |
| Daily missions and UTC reset | Implemented; automated checks pass | Harvest, order, construction, upgrade, completed fork, and running a container progress UTC missions; rewards are claimed once and stored in local/cloud saves. |
| ID Hunters clan panel | Implemented as a saved local NPC demo; live clans are not configured | Local players can join/leave, manage NPC member roles, simulate NPC invitations, donate real saved resources for local reputation, view local activity, and open saved repository forks. Every sample member is marked NPC/demo. Cloud saves cannot use these actions; there is no shared membership collection, player-to-player communication, or global ranking. |
| Repository fork operation | Implemented as a deterministic game simulation | Educational repo network, staged terminal output, Town Hall gates, Data costs and rewards, persistent completion, daily mission progress, and one-time local/cloud rewards; no real GitHub request is made. |
| Jenkins pipeline | Implemented as deterministic server-side game simulation with a Pipeline Workshop UI; automated and HTTP checks pass | Runs are in-memory and explicitly labelled `simulation`; no Jenkins server is contacted. |
| Docker image/container lifecycle | Implemented as a deterministic game simulation; automated checks pass | Docker Yard offers two gated training images, timed build stages, deployment credits with Yard-based capacity, run/stop controls, saved image/container state, and a daily mission; no Docker socket or external runtime is contacted. |
| Firebase owner rules | Implemented; emulator verification pending | Rules restrict active save reads/writes to the authenticated owner. |
| Project Docker image and Jenkins validation pipeline | Implemented; environment execution pending | `npm audit` is clean. Docker CLI exists but its daemon is unavailable; no Jenkins agent run is configured. |
