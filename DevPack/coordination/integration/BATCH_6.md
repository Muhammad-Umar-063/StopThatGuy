# Batch 6 integration — 26 November 2026

Accepted combined code: `640083b2d7f9e29d5490942c7b52adcf3c7edba7`.

The user authorized local commits and integration of T025–T028. Main was
fast-forwarded only after combined verification. Feature commits: T025 `35ab9dd`, T026 `42560da`, T027 `6168a8e`, T028 `3ce82df`.
The pre-existing main camera acceptance edit stayed uncommitted and unchanged.
There was no push.

## Combined behavior

- Sabotage uses server eligibility, direction, line of sight, cooldown, stun, and
  recovery protection. Touch and keyboard use the same authoritative cue.
- Transport feedback follows ownership and seat records. During reconnect the
  city keeps rendering, the other client retains the disconnected actor, input
  pauses, and a verified resume restores focus and the same transport assignment.
  Expiry or explicit leave forfeits and releases transport.
- Original Lisbon props preserve committed route and collision authority. The
  scene interface remains compatible. Config is `provisional-6`; protocol 2 and
  the world version are unchanged.

## Verification

- `npm run check`: 574 tests, zero failures or skips. Typecheck, build, data
  validation, and Chrome smoke passed (6.27 FPS, minimum 5).
- Strict live transport socket suite: five passes against source and five
  against compiled server. Covers same-identity bicycle and lift resume,
  preserved seats and action floors, and release.
- Strict reconnect browser: dev and built each passed four checks, including
  scene continuity, status, actor visibility, focus, and disposal. Recovery and
  expiry screenshots were inspected.
- Legacy browser prefix passed through dev and built chase. The aggregate
  stopped in the touch gate because its pre-sabotage assertion expected Shove
  to be disabled. The fix verifies the authoritative ready cue, then exercises
  a real touch request and cooldown. Corrected touch passed 11 checks in both
  modes. Vehicle authority, prediction, riding, sabotage, transport feedback and
  props passed in the resumed suite. Its final reconnect run exposed a test
  race: the host could observe a new member before the guest received its own
  authoritative snapshot. The gate now waits for both local identities.
  Corrected strict reconnect passed in both modes. Results span the original
  and targeted reruns; both failed aggregate exits are retained.
- `git diff --check` passed. Browser tests were serialized with the batch-6
  wrapper. Logs are preserved under T028's ignored
  `test-results/batch6-integration/`.

Chrome SwiftShader and touch emulation are covered. Physical-device performance
and final art acceptance remain outside this integration.
