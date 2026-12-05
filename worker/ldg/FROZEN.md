# LDGRETRY1 — frozen (2026-12-05)

Not deployed. Production Worker stays `v46.66-nh2b`.

- What it is: when the per-account usage record (KV) refuses a write because another write to the same record landed within one second, wait and write again instead of leaving an unposted row that stops all paid generation.
- Candidate here: `worker/w_v4667_ldgretry1.js` (`ledgerRetry: 'r4'`), built by `worker/ldg/build_ldg.py` from `worker/w_v4666_nh2b.js`. Test: `worker/ldg/w_ldgretry.mjs` (16 cases, L01–L16).
- Why frozen: after a refused write the retry has to be sure it is reading the record that already contains the other writer's amount. r1–r4 decide that from the record's `lastUsed` time. Reviewer counterexamples (r1: late read; r3: an older record 1.3 s back still passes a 1.5 s window → L16) show that closeness in time is not proof. r4 narrows the window to 1.1 s and passes L16, but it still rests on an unverified assumption about how the store counts "one write per second" (for a fixed one-second bucket, two accepted writes can be 0.1 s apart and the older one passes any window). A late read then drops one writer's amount without any error.
- Nothing is lost today without it: a refused write leaves a row in `cg1_ledger_pending` and recovery adds it once. The cost is the stop until recovery.
- Root fix: the D1 ledger (atomic per request, already built, mode `shadow`). Its switch to `on` is a separate lane under its own review.
- Until then: no intentional parallel paid calls on one account; real-model comparisons run one at a time, few, and stop at the first ledger anomaly.
