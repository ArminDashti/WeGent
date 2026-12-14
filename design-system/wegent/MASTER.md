# Wegent Design System

## Direction

- **Mode:** Operate (task tool, not marketing)
- **Theme:** Dark+ and light (armin-webui-curations Cursor Dark / Cursor Light tokens) — sidebar toggle (System / Dark+ / Light), persisted to `localStorage`, defaults to the OS preference; overrides ui-ux-pro-max sky/glass defaults
- **Typography:** Inter only (English labels in every region; no FA/RTL dual copy)
- **Map:** OSM tiles + CSS invert under `.dark` only (no API key), compact temp markers, Iran-bounded Leaflet view

## Tokens

Use CSS variables only: `--bg`, `--bg-chrome`, `--fg`, `--fg-muted`, `--border`, `--primary`, `--link`, `--success`, `--danger`, `--warning`.

## Surfaces

- Sidebar: `--bg-chrome`, active/hover = `--bg` + `--fg` (never accent-colored nav)
- Cards/tables: `--bg-chrome` + `1px solid --border` + `8px` radius
- Footer: compact, GitHub + “Created by Armin Dashti”

## Motion

- Critically damped enter on city page (`bounce: 0`, ~0.4s)
- Button press scale 0.97 / 100ms
- Honor `prefers-reduced-motion`

## Anti-patterns

- No purple gradients, no emoji icons, no auth chrome
- No wide forecast table without `overflow-x-auto`