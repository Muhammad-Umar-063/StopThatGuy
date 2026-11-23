# T020 authored city presentation

Normal bootstrap uses LISBON_CITY_WORLD (`lisbon-city-1`) on both client/server.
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

T015 characters use server poses and speed-driven clips. T010 camera smooths only
the view. T022 prediction/entity interpolation is not implemented, so 15 Hz actor
position steps remain visible. Robber scooter locomotion currently retains its
character representation; mounted/rider animation remains T023. Parked T019
vehicles follow actual snapshot positions, use their published visual definitions,
and offer no boarding/driving actions until T021. They are visual references,
not authoritative dynamic obstacles. No local actor decides movement or results.

Scene loads use abortable registered-asset loaders. Whole scenes own all lights,
meshes, materials, instances and actors, and dispose on leave/rematch/retry. Input,
network subscriptions and UI listeners are owned separately by bootstrap/app.ts.

Live HUD cues are optional protocol-2 `ServerSnapshot.chaseCues` output, queried
synchronously with the enclosing snapshot. Server geometry LOS uses torso-height
segments and the same authored box/cylinder helper as capture, independently of
camera/frustum/facing/range. Existing HUD 'In sight' means that geometric LOS.
`canCapture` indicates readiness to start only, never wind-up progress.
