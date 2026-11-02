# Decision Log

| Date | Decision | Rationale | Status |
|---|---|---|---|
| (Baseline) | Initialized state records | Required by CP-0.1 baseline verification | Accepted |
| 2026-11-02 | Record CR-2026-11-02 without editing frozen foundation v1.0 | The owner directly requested the expanded game scope; the frozen project policy requires changes to be explicit and traceable. | Approved for implementation in this work session |
| 2026-11-02 | Expand the active world from 12×12 to 17×17 and migrate schema-v5 coordinates by two tiles | Provides the requested additional construction area while centering the existing Town Hall and retaining saved progress. | Implementing |
| 2026-11-02 | Keep Patch scripted and keep Jenkins/Docker game workflows simulated | The current game does not require runtime LLM credentials or real infrastructure execution. | Accepted |
| 2026-11-02 | Persist three repeatable daily missions against UTC dates and award each mission once | Keeps refresh and cloud-session behavior deterministic while rewarding actual farm, order, and construction actions. | Implemented; automated coverage added |
