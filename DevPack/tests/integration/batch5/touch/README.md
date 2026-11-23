# T024 touch acceptance

Use the existing batch-5 browser lock for every Chrome gate:

```sh
bash /home/umar/Downloads/StopThatGuy/.worktrees/coordination/batch5/run-browser.sh npm run test:touch:browser
```

The runner tests the normal client, in dev and built modes, with trusted Chrome
CDP multitouch/keyboard events. It uses Vite 5224 and the existing fixed-port 2620
city acceptance server (seed 4, unchanged spawns/tuning/time). Do not persist a
VITE_SERVER_URL override. The normal `npm run test:browser` includes this gate.
`npm run check` executes the five touch state/composite/availability tests under
`apps/client/src/input/touch/state.test.ts`, as well as all prior tests.

Coverage: touch lobby/start; forward+sprint+edge action; cross-device releases and
monotonic server ACKs; target size/HUD separation; drag-out pointer capture; cancel
and native lost capture; actual background visibility; portrait/menu/focus; natural
server result while holding input; rematch/disconnect and repeated cleanup. A
separate explicitly labeled native `.click()` check exercises assistive activation
hold toggles; it is not trusted touch evidence. Unit availability cases are fixtures.

Reports/screenshots: ignored `test-results/touch/`. Device emulation does not prove
physical Android performance, browser chrome/keyboard behavior, or screen-reader
compatibility. No gameplay, vehicle or prediction rule is simulated in this client.

Manual Android landscape pass: use the T024 launchers (2624/5224), connect via a
reachable host configured in the launcher, enter practice, ready/start, hold Forward
with Sprint, tap an available direction/action, then release each finger separately.
Drag outside a held button, switch apps, rotate, open/resume menu and disconnect.
Each suspension must stop input until a fresh press. Confirm safe-area/notch spacing,
readable 48px-or-larger targets and ordinary lobby scrolling/soft-keyboard editing.
Do not call this physical-device checklist passed until actually run on hardware.
