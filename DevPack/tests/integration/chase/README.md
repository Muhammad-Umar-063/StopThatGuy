# T020 online chase acceptance

`npm run check` executes the six `cues.test.ts` integration tests, including
same-tick server cue derivation, decoder rejection, exact snapshot binding,
departure/reset behavior, terminal input races, authored surfaces and geometry LOS. The explicit wall
in the LOS rule test is a **fixture**, not evidence of city interception.
The seventh test, `city-render.test.ts`, decodes real kit geometry and verifies that
each facade chunk's submitted GPU transforms match its own culling transforms.
It guards against cloned meshes sharing and overwriting instance attributes;
actual appearance and rendering speed still require Chrome and screenshots.

After building, run the real browser gate from this checkout:

```sh
bash /home/umar/Downloads/StopThatGuy/.worktrees/coordination/batch4/run-browser.sh npm run test:chase:browser
```

The standard `npm run test:browser` also runs it, in dev and built modes. Each
mode owns server port 2620 and Vite port 5220 (`strictPort`). The batch wrapper
holds the shared live browser lock; exit 75 means busy. The runner starts and
stops only its own processes. Chrome uses software WebGL; results do not establish
hardware or Android performance. Chrome keeps normal background-tab scheduling;
the active player uses 1280×720, observer/practice tabs use 640×360. All server
rooms continue independently of whether their tab is foregrounded.

The normal client uses real HTTP/WebSocket room transport. The acceptance server
injects seed 4 through a **trusted server composition option** solely to reproduce
the robber's route. Production still chooses a random seed. Both entries use
the authored `LISBON_CITY_WORLD`, unchanged spawns, default tuning and full server
simulation. There are no teleports, shortened match clocks, browser simulations,
client seed options or test action-injection hooks. CDP sends actual keyboard
events; the read-only app diagnostic exposes accepted state for assertions.

Two independent clients create/join/ready/start. The host follows published turn
cues through the bank, west market and arcade shortcut, then matches the robber's
pace and attempts capture only on genuine server readiness. Both clients must receive the exact terminal
capture. A third independent practice room naturally reaches escape under the
same rules. Each run takes several minutes. Countdown/menu focus, arrows/Enter/
Escape/Tab, host-only rematch, asset failure/retry, old protocol rejection, server
failure/restart/retry, leave and listener/scene cleanup are checked too.

JSON reports and actual screenshots are written to ignored `test-results/chase/`.
`--quick` omits terminal chase acceptance and is only a troubleshooting smoke;
it must never substitute for the registered full dev/built checks.
