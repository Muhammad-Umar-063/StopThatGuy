# Landscape chase controls

Extend the existing blue enamel-sign vocabulary from root DESIGN.md. Runtime colors
and typography remain owned by bootstrap/app.css. No new assets, fonts or palette.
Directional buttons form a familiar thumb pad; four labeled action buttons sit at
the opposite edge. Every initial target is at least 48 CSS px, with separated hits.
The middle stays available for the actual chase. Safe-area padding belongs to the
touch overlay and its HUD/menu composition variant, never to scrolling lobby forms.

Canonical behavior: input/touch owns pointer capture/cancel and keyboard activation
of these buttons; input/composite merges device intents; T007 keyboard remains the
desktop owner. Available actions come only from accepted UiViewModel actions. Muted
disabled controls retain their space. Portrait shows guidance with menu access;
rotation never requests fullscreen or changes server rules. Menus retain native
dialog focus and standard Tab behavior. Verification: apps/client/src/input/touch/state.test.ts and
tests/integration/batch5/touch/browser.mjs; emulation is not physical Android evidence.
