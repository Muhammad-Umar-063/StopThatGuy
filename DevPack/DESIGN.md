---
version: alpha
name: "Stop That Guy!"
description: "Lisbon street-sign UI around a server-authoritative 3D chase."
colors:
  primary: "#185b83"
  ink: "#173a52"
  surface: "#f5f8fa"
  white: "#ffffff"
  accent: "#f2c44b"
  muted: "#496479"
  line: "#c3d3df"
  error: "#a02232"
typography:
  body:
    fontFamily: "Trebuchet MS, Arial, sans-serif"
  display:
    fontFamily: "Arial Narrow, Trebuchet MS, sans-serif"
  utility:
    fontFamily: "monospace"
rounded:
  control: "0.25rem"
  panel: "0.35rem"
omitted:
  - section: spacing
    reason: "Existing component CSS owns responsive spacing; no project-wide spacing migration in T020."
  - section: components
    reason: "Existing components and their states are mapped in Components below."
---

# Stop That Guy! design context

## Overview

Extend the accepted T012 lobby and T018 HUD: Lisbon blue enamel street signs,
legible room-code plaques and daylight surfaces. The live city is the visual
center of play. Menus use quiet native controls; a chase never needs a mouse.
Audience and scope follow docs/PRODUCT.md: English desktop browser flow now,
Android landscape touch in T024. No Japan-market or localization claim.

This mirrors existing runtime tokens (model B), not a rebrand or generated theme.
The canonical local contexts remain apps/client/src/ui/menu/DESIGN.md and
apps/client/src/ui/hud/DESIGN.md. T020 app.css extends their accepted palette to
canvas focus, loading and dialog containers; controls reuse lobby.css directly.
Avoid dashboard chrome, marketing cards, fake network labels and ornamental motion.

## Colors

Blue identifies actions and framed surfaces; ink is body text, muted is supporting
text, yellow marks focus. Error messages include text. Scope owners:
`ui/menu/lobby.css` for .stg-lobby; `ui/hud/hud.css` for .stg-hud;
`bootstrap/app.css` for document/canvas/global scrollbar and menu trigger.
No sibling token value changes are introduced by T020.

## Typography

System body and condensed display stacks preserve the existing lobby. Monospace
belongs to room codes, keyboard keys and timer. No font downloads or late swaps.

## Layout

Lobby and loading preserve natural document scrolling. Only the game canvas/HUD
use the viewport. Native dialog top-layer provides modal focus ownership; dialogs
have their own bounded scroller and never clip actions in short landscape screens.
The HUD leaves the central chase view available. All action buttons are at least
48 CSS px. Tested acceptance viewports: 1280×720 and 844×390.

## Elevation & Depth

Flat blue borders carry hierarchy. Modal backdrop dims the still-running game.
No blur, shadows or entrance animations on UI surfaces.

## Shapes

Small existing control/panel corners. No ornamental card grid or unlabeled icons.

## Components

### Canonical UI Map

| Capability | Canonical owner | Source of truth | Allowed variants | Verification |
|---|---|---|---|---|
| Form | ui/lobby/lobby.ts | Shared parseNickname/parseRoomCode, pending/error/retry, server ACK | Existing product scope | Existing lobby browser + chase browser |
| Menu arrows | ui/menu/navigation.ts | Supplemental arrows/Escape, native Tab preserved | Existing product scope | Chase browser trusted keys |
| Gameplay input | input/keyboard | Active only on gameplay surface; releases on blur/menu/leave | Existing product scope | Keyboard suite + chase browser |
| Touch input | input/touch + input/composite | Same intents/shared action IDs; device-specific ordinary releases; global cancellation | Landscape thumb controls, portrait guidance; ui/touch/DESIGN.md | Touch unit + real touch browser |
| HUD | ui/hud | Read-only server view; no focus or timing authority | Existing product scope | HUD suite + cue integration |
| Loading | bootstrap/app.ts | Text status; retry cancels old generation; assets dispose on failure | Existing product scope | Blocked GLB browser retry |
| Local menu | bootstrap/app.ts + native dialog | Escape resumes and restores canvas focus; world continues | Existing product scope | Chase browser |
| Results | bootstrap/app.ts + native dialog | Immutable server result; host-only lobby retry; explicit leave | Existing product scope | Matching independent clients |
| Scrollbar | bootstrap/app.css | Document baseline; bounded dialog only | Existing product scope | Narrow screenshot/keyboard |
| Feedback | HUD/network messages and capture status | TextContent, restrained live status; no invented wind-up progress | Existing product scope | Cue + browser checks |

Controls inherit hover, active, disabled and focus-visible states from lobby.css.
Loading does not start a server match. Lost sessions return to lobby recovery;
Escape never silently forfeits. Results require explicit return-to-lobby or leave.
The scope has no CRUD lists, searchable tables, date/select popup or sensitive input.

T024 adds a touch composition variant without changing palette/type tokens. Two thumb
groups reserve space beneath the HUD; duplicate keyboard action hints are replaced
by labeled buttons with authoritative availability. Safe areas apply to controls,
HUD and menu; lobby document scrolling remains unchanged. Portrait suspends input
and suggests rotation while retaining menu access. No forced fullscreen/orientation.

## Do's and Don'ts

- Reuse server permissions, current legal queries and the same versioned world.
- Keep match time authoritative while a local menu is open.
- Keep provisional full-city scenery documented in render/city/README.md.
- Do not advertise vehicle boarding, prediction, reconnect or final city art here.
