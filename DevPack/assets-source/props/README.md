# Original Lisbon street props

`node assets-source/props/export.mjs` regenerates only the prop GLB, prop manifest
and export report. `--check` compares bytes without writing. The ordinary root
`tests/batch6-props.test.ts` runs this reproducibility check and geometry/lifecycle
regressions, so stale exports cannot silently pass `npm run check`.

Original procedural bench, litter bin, bollard, terracotta planter, café table and
chairs, static adult bystander, foot-only sign and stone plinth. Sources reuse the
accepted original surface functions in `assets-source/vehicles/geometry.mjs`
read-only. No external model, image, font, purchase or generated-media service.
Scoped project permission: `assets/licenses/props/ORIGINAL.txt`. The sign's A PÉ
lettering and walking/footstep/arrow symbols are original geometric shapes.

Metres; Y up; +Z front. Export reflects X and reverses triangle winding for glTF;
Babylon's existing lazy official loader restores project coordinates. Origins lie
on support planes. Furniture has two actual mesh resolutions, a shared vertex
palette/material and no image textures. Both LODs include sign information and
blocker surfaces. `export-report.json` records hashes, per-part bounds, geometry
and native buffer bytes. The complete kit is under 0.7 MB; Git LFS/compression
and dependency changes are unnecessary at this size.

Furniture is final-direction original art awaiting user review. Bystanders are
static cosmetic silhouettes, not finished animated crowds or interactive NPCs.
The kit supplies no collision, path, ownership, prompt, police or traffic behavior.
Current committed city data has eight building colliders and no moving-blocker
records. Their existing shells remain; plinths reinforce their exact footprint.
This task does not fabricate missing traffic/blocker authority or finish T039 city art.
