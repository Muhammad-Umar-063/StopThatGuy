# T027 props and obstacle presentation

The normal city scene lazy-loads `props.lisbon-street` through the existing catalog
and official GLB loader. Its public scene/actor API is unchanged; `inspect().props`
is additive. The asset is in `manifest-props.json`, included in individual/combined
validation and catalog-to-runtime-file coverage. Existing architectural, character
and vehicle sources/GLBs remain untouched.

`loadCityProps(scene, world, {signal?, timeoutMs?, baseUrl?})` returns an owned
`update(camera, quality)`, `inspect()`, `dispose()` component. The wrapper releases
its kit if construction fails or cancellation wins at completion. A resolved owner
must be disposed; scene disposal also releases it. It installs one scene-dispose
observer, no timer/render loop/input/network listener. The enclosing city aborts
on missing/invalid props and uses the existing clear load failure/retry path.

`propPlan(world)` reads committed edges/colliders only. Reversible furniture uses
broad sidewalk setbacks, checks every route corridor/building/junction, and keeps
all nodes and simulation data unchanged. Static adult silhouettes have neutral
clothes/no satchel/action marker, remain on pavements, and never simulate players,
borrow sources, police or moving blockers. Furniture/supports follow the rendered
local grade; signs remain upright and grounded on the existing visual surface.
Visual grounding is explicitly not a gameplay walkability or collision query.

All eight existing building blockers retain their opaque shells and added stone
base treatments at both qualities. All four signs for the two foot-only shortcuts
remain at both qualities; A PÉ, walking/footstep shapes and directional arrows
provide information beyond color. They describe static foot permissions, not
current legal actions or authoritative turn prompts. No moving-blocker records
exist in this city baseline, and no new gameplay obstacle is invented here.

One shared material, two LODs, zero prop image textures. Spatial thin-instance
batches preserve the loader conversion and independent GPU matrix buffers.
Low uses LOD1, 48 m furniture visibility and at most two nearby cosmetic adults;
medium uses LOD0, 75 m and at most six. Essential blocker/sign batches are never
removed by these density/distance rules. Normal camera frustum/fog still applies.
Instance buffers update on quality changes or one metre of camera movement.

Run from assigned T027 DevPack:

```sh
node assets-source/props/export.mjs --check
./node_modules/.bin/tsx --conditions=stopthatguy-source --test tests/batch6-props.test.ts
bash /home/umar/Downloads/StopThatGuy/.worktrees/coordination/batch6/run-browser.sh node tests/integration/batch6/props/browser.mjs --dev
bash /home/umar/Downloads/StopThatGuy/.worktrees/coordination/batch6/run-browser.sh node tests/integration/batch6/props/browser.mjs
```

The owned preview uses strict port 5227, the accepted city renderer and automatic
camera with explicitly labeled fixture poses. Eight viewpoints cover bank,
market turn, arcade, stairs in both directions and hill. It is neither a fake
online match nor physical-device performance evidence. Whole-city real-server
chase acceptance runs separately using the unchanged legacy command. Browser
results/screenshots are ignored artifacts under `test-results/props/`; see EVIDENCE.
D owns registration of the new dev/built commands in the central browser gate.
