# T020 authored city presentation

Normal bootstrap uses LISBON_CITY_WORLD (`lisbon-city-2`) on both client/server.
All physical road polylines, flat junction landings and lane widths come from the
world data. Each building shell follows an authored collider. Decorative surfaces
never register gameplay collision. T011 first-street preview remains unchanged.

This is **provisional full-city scenery**, assembled from T011's registered Lisbon
kit; it does not complete T039 art. Repeated windows/portals/balconies use spatially
culled thin-instance chunks, street/shell meshes batch by material. A decorative
foundation below the lowest route closes sky gaps; it is never walkable collision.
No new external art/font asset. Architecture remains sparse beyond the route
corridors; ground at building grades and detailed street dressing need the later
full-map pass. No device FPS claim.

T022 supplies bounded on-foot prediction and remote interpolation; the automatic
camera follows the local displayed pose. HUD, modes, seats, captures and results
remain authoritative. T021 vehicle records drive the T023 rider anchors; each
vehicle updates once before its riders. Robber scooter removal waits for dismount
completion, and player render slots retain identity across departures. No mounted
prediction is enabled. T026 still owns detailed interaction feedback.

Opaque authored building boxes conservatively cull decorative chunks only when all
eight bounding corners are occluded by one box. Distant shutters retain two colored
panels while omitting fine slats (medium65/55m hysteresis, low30/20m). Actual roads,
building shells, collision and gameplay obstacles are unaffected. The far plane
matches the300m opaque fog endpoint. Software WebGL automatically selects low
quality and disables multisample AA; hardware retains AA. Low rendering resolution
is60% with capped pixel ratio; medium75%. Manual quality still overrides auto LOD.
These are software-renderer reliability improvements, not accepted device targets.

Scene loads use abortable registered-asset loaders. Whole scenes own all lights,
meshes, materials, instances and actors, and dispose on leave/rematch/retry. Input,
network subscriptions and UI listeners are owned separately by bootstrap/app.ts.

Live HUD cues are optional protocol-2 `ServerSnapshot.chaseCues` output, queried
synchronously with the enclosing snapshot. Server geometry LOS uses torso-height
segments and the same authored box/cylinder helper as capture, independently of
camera/frustum/facing/range. Existing HUD 'In sight' means that geometric LOS.
`canCapture` indicates readiness to start only, never wind-up progress.

## T027 street props

The scene additionally loads the registered original `props.lisbon-street` kit.
Furniture and sparse static cosmetic adults stay outside route/camera corridors;
foot-only signs and all authored building boundary treatments remain at low quality.
The world, actor API and automatic camera are unchanged. Props own their instances
and load/disposal lifecycle; `inspect().props` exposes budgets and world references.
See `../props/README.md` and its evidence for quality limits, source/provenance,
real rendered contact checks and remaining final-city/crowd scope.
