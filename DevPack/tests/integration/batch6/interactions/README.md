# T026 transport acceptance

The production `startChaseApp` is called with explicit test world/tuning/endpoint
options by `entry.mjs`. The normal entry and default endpoint are unchanged.
This arena uses the committed batch5 vehicle world, real Colyseus rooms, real
simulation rules and trusted keyboard/touch events. Nearby transport, immediate
chase start, a 60-second chase, 3-second browser borrowing exchange and 8-second
lift dwell are fixture conditions. The real two-client race test retains the
default 750 ms exchange.
It is separate from the authored-city vehicle-authority gate.

From the assigned DevPack, prefix **every browser command and npm run check** with:

```
bash /home/umar/Downloads/StopThatGuy/.worktrees/coordination/batch6/run-browser.sh
```

Runner: `node tests/integration/batch6/interactions/browser.mjs`.
Flags: `--dev` serves source; default builds/serves production; `--touch` uses
844×390 touch emulation; `--lift` selects lift boarding/travel/exit instead of
borrowing. Server/Vite bind only 127.0.0.1:2626/5226 with strict Vite port selection.
Reports and full screenshots are generated in `test-results/interactions/`.
The runner stops only the processes it launched.

`tests/batch6-interactions.test.ts` is in the existing ordinary root test glob.
It includes pure authority/recovery cases, real-rig grace/contact tests and a
real two-client server race/rejection/rematch test. These tests never give a
client ownership, manufacture a server success event, or copy sibling work.

The independent review identified stale competing copy and inaccessible Menu
when reconnect temporarily has no phase. Both are fixed. Competing facts are
rechecked against the saved target every snapshot, even outside interaction
range. Local Menu eligibility follows the retained scene phase while input
continues to require the complete authoritative local record.

`evidence/` contains inspected desktop borrowing, touch exchange and moving-lift
screenshots. Those three are labelled fixture arenas; authored-city-bicycle.png
is separately captured from the normal app/default-world gate. See the task handoff for exact
completed gates and final limitations. Physical Android, screen readers, and the
combined T028 live reconnect/visible-vulnerable grace gate are not established
by these fixtures; that gate follows authorized reviewed integration.

Acceptance fixes recorded during this task: the 640×360 capture exposed overlap
with road cues, fixed by removing redundant short-screen eyebrow/touch hint space
while retaining full status copy and the labelled action button. A built screenshot
could outlast the default 750 ms borrow and turn the following E into a valid
exit; the browser fixture now checks the duplicate first and uses a labelled
3-second exchange. Earlier default-timing runs and the real server race test
remain separate evidence. One final check refresh received SIGTERM (exit143,
no assertion failure); `check-interrupted.log` is retained and the subsequent
complete `check-final.log` exited0.
