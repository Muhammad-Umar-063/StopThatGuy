# Normal online chase entry

Build from `DevPack` with `npm run build`. For T020's assigned local ports, run in
two terminals from that directory:

```sh
PORT=2620 npm run start:server
```

```sh
npm run preview --workspace @stopthatguy/client -- --host 127.0.0.1 --port 5220 --strictPort
```

Open `http://localhost:5220/`. Enter a nickname, choose Practice or Create Room,
ready up, then start. For multiplayer, open another independent browser tab,
choose Join Room, enter the room code and ready up before the host starts.
This normal entry uses the real server and its randomly seeded authored city.
The accepted first-street regression entries remain separate.

Use ↑ to move, ↓ to brake, ←/→ for the server's contextual lane/turn actions,
Shift to sprint, F to attempt capture, and Escape for the menu. Standard Tab,
arrows and Enter operate menus; the online match continues while a menu is open.
The host can return the room to the lobby after a result. Anyone can leave.

On touch-capable devices, landscape adds directional and action buttons. Hold
Forward with Sprint using two fingers; dimmed actions are unavailable according to
the server. Ordinary finger release preserves any keyboard hold. Cancellation,
backgrounding, rotation, menus, results and disconnection clear input; use a fresh
press to resume. Portrait suggests rotation and keeps the menu accessible.
Assistive activation toggles held buttons; activate again to release. Physical
Android and screen-reader behavior remain unverified until tested on real devices.

T024 interactive launchers are in `.worktrees/coordination/batch5/T024/` (outside
this DevPack): `dev-server.sh` and `dev-client.sh`, using 2624/5224. They configure
the dev endpoint without changing normal build or acceptance settings.

The client defaults to the current hostname on server port 2620. Set
`VITE_SERVER_URL` when running Vite or **building** for another server endpoint;
changing it only when serving an existing production build does not rewrite that
build. Public deployment configuration is outside T020.

City scenery is provisional; see `../render/city/README.md` for rendering and
future-task limits. `window.chaseApp.inspect()` exposes read-only acceptance
diagnostics; it cannot inject poses, controls or results. `shutdown()` releases
the owned scene, listeners, input controller and network session.

T026 transport feedback uses the same E/touch action-ID sequence and existing
server cues. Requests remain pending until accepted snapshots confirm ownership
or a seat. Cumulative ACKs only settle local intent: unchanged state says “No
transport change confirmed.” Borrowing consent/progress comes from the server's
borrow point. Clearing local intent does not cancel an already-sent exchange.
Menu, blur, disconnect and rematch clear local holds. A recovering city retains
rendering only; a complete connected local record restores controls and focus.
Disconnected riders keep their identity slot while authoritative bindings remain.

`startChaseApp({world,tuning,endpoint,acceptanceLabel})` supports an explicit,
labelled acceptance arena in `tests/integration/batch6/interactions/entry.mjs`.
Production main passes no options. The fixture uses a real server and normal
controls, but nearby transport and shortened timing are not authored-city proof.
Run its browser script with `--dev`, `--touch` and/or `--lift`, always through the
batch6 `run-browser.sh` lock. Root's existing vehicle-authority browser gate covers
the unchanged authored city separately. Combined T028 recovery still requires
reviewed integration; this checkout does not contain sibling uncommitted code.
