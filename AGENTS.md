# AGENTS.md — Studio Architect 3D

Instructions for AI coding agents (**Antigravity**, **Claude Code**, **Cursor**, **Codex**, **Windsurf**, etc.) working in this repository.

## Mission

Turn a user's real room photos (`photos/`) into an accurate, interactive **3D Studio Twin + 4-Stage Lighting & Framing Plan** powered by Three.js and Vite.

**Single Source of Truth:** Edit **`room.config.json`** (strictly validated against [`room.schema.json`](room.schema.json)). Do **not** modify `src/` unless the user explicitly asks for new 3D geometry or UI features. Saving `room.config.json` hot-reloads the live 3D app immediately via Vite HMR.

---

## Quick Commands

```bash
npm install        # Install dependencies (Three.js + Vite)
npm run dev        # Start live 3D studio planner at http://127.0.0.1:4178/
npm run build      # Verify clean production build
npm run preview    # Preview production bundle at http://127.0.0.1:4178/
```

---

## Workflow: Rebuilding a User's Room from Photos

1. **Inspect `photos/`:** Read every image dropped into `photos/` (ignoring `photos/README.md`). Identify:
   - Approximate room dimensions (`widthIn`, `lengthIn`, `heightIn` in inches) — use standard references (doors are `~32"–36" × 80"`, standard desks `~29"–30"` tall, ceilings `~96"` / 8 ft) or exact user measurements if given.
   - Wall, floor, ceiling, trim, and curtain colors (approximate hex values).
   - Every window (`wall`, `centerIn`, `widthIn`, `heightIn`, `sillIn`, `openStyle`), doorway (`door` or `null`), and ceiling fixture (`ceilingLight`).
   - Existing furniture, monitors, laptop, mic, lights, shelves, chairs, and decor visible in the room.
2. **Apply Studio Engineering Rules:** Read [`docs/STUDIO-RULES.md`](docs/STUDIO-RULES.md) before designing the upgraded stages:
   - Compute `9:16` vs `16:9` visible back-wall width from the camera-to-back-wall distance.
   - Keep the center strip directly behind the creator's head clean and darker for maximum subject separation.
   - Offset hero background props (e.g., bookshelf) into the Left Third and place the warm practical lamp + art in the Right Third so both appear unblocked inside `9:16` vertical framing.
   - Apply **zero-glasses-glare geometry** (key softbox `45°–55°` off-axis, bottom above eye level, tilted `-35°` to `-45°` down; turn off competing second front softbox and ceiling dome).
   - Use the **3-Light Formula** (Key Light + Cool Back Accent + Warm `2700K` Practical Lamp) for small rooms.
3. **Update `room.config.json`:** Keep `room.config.json` 100% valid against [`room.schema.json`](room.schema.json) (`additionalProperties: false` is enforced across objects — **never invent unknown keys**).
4. **Update `formats[]` and `plan[]`:**
   - Align `formats[]` camera positions (`camPos`, `camTarget`) with the room's `camera` item and seated/standing eye height.
   - Tailor `plan[]` cards (`Step 1 · $0 Fixes`, `Phase 1 · Under-$100`, `Phase 2 · Pro`) specifically to what the user already owns vs. what will deliver the highest visual ROI in their room.
5. **Verify:**
   - Ensure zero wall clipping and zero overlapping bounding boxes.
   - Confirm `room.config.json` parses cleanly and matches `room.schema.json`.
   - Run `npm run dev` (or verify HMR reload if already running) or `npm run build` to guarantee zero errors.
6. **Human ↔ Agent Iteration Loop:** Tell the user they can drag furniture/lights live in 3D, adjust light sliders, and click **`Copy Config`** (top-right bar) or **`Download JSON`** (inside the **Plan** modal) to paste their tweaked coordinates straight back to you.

---

## Coordinate System & Spatial Rules

All spatial measurements are in **real inches**:

| Axis | Meaning | Bounds |
| :---: | :--- | :--- |
| **`X`** | West wall (`0`) → East wall (`room.widthIn`) | `60`–`480` |
| **`Z`** | North wall (`0`) → South wall (`room.lengthIn`) | `60`–`480` |
| **`Y`** | Floor (`0`) → Ceiling (`room.heightIn`, default `96`) | `72`–`192` |

- **`rotDeg` (yaw around Y):** `0` faces `+Z` (south), `90` faces `+X` (east), `-90` faces `-X` (west), `180` faces `-Z` (north).
- **Window & Door `centerIn`:** Measured along `X` for `north`/`south` walls, and along `Z` for `west`/`east` walls.
- **Elevation (`y`) conventions:**
  - Floor furniture & floor plants: `y: 0`
  - Desk items (`monitor_main`, `monitor_secondary`, `laptop`, `boom_mic`): `y` = desk height (e.g., `30`)
  - `desk_mat`: `y` = desk height + `0.2` (e.g., `30.2`)
  - `practical_lamp` on a `side_table`: `y` = table height + `4` (e.g., `28` on a `24"` table)
  - `camera`: eye level (`~47"` seated, `~60"` standing)
  - `softbox`: head center height (`66"–72"` high for glasses-safe downward tilt)
  - `wall_frames`: center height (`~44"–52"`), inset `~1.4"` from the wall face
  - `wood_slats`: bottom elevation (`~8"`), inset `~1.2"` from the wall face
- **Collision safety:** Keep furniture centers inset from walls by at least half their rotated footprint depth (`+1"–2"` margin) so nothing clips through walls or windows.

---

## `room.config.json` Reference

### Top-Level Structure
- `"$schema"`: `"./room.schema.json"`
- `"meta"` *(required)*: `{ title, subtitle, cameraName, planSubtitle }`
- `"room"` *(required)*: `{ widthIn, lengthIn, heightIn, colors, ceilingLight, windows[], door }`
  - `windows[]` items: `{ id, label, wall ("north" | "south" | "west" | "east"), centerIn, widthIn, heightIn, sillIn, openStyle ("curtains_open" | "blinds" | "bare") }`
  - `door`: `null` or `{ wall ("north" | "south" | "west" | "east"), centerIn, widthIn, heightIn, open }`
- `"avatar"` *(optional)*: `{ visible, glasses, shirtColor, skinColor, hairColor, standingPos: { x, z, rotDeg } }`
- `"items"` *(required, min 1)*: Base inventory array (`studioItem[]`) representing the room's items (existing + upgrade items with `visible: false` and `isNew: true` until enabled in later stages).
- `"stages"` *(required, min 1)*: Stage progression pills (`current`, `phase1_free`, `phase1_100`, `phase2_pro`), each defining `{ id, label, caption, env: { ceilingOn, curtainsClosed }, overrides }`.
- `"formats"` *(required, min 1)*: Live camera viewfinder presets (`aspect`: `"9:16" | "16:9"`, `lensMm`, `camPos`, `camTarget`, `mannequinMode`: `"seated" | "standing"`, `recommendedScene`: `"talking_head" | "warm_macro"`).
- `"plan"` *(optional)*: Array of phased checklist/shopping cards (`{ title, budget, highlight, items[] }`) shown in the **Plan** modal.
- `"catalog"` *(optional)*: Array of custom swappable items (`{ catalogId, tab, slot, name, subtitle, price, priceNote, shopLabel, shopUrl, badge, previewStyle, template }`) merged at the top of the **Catalog** modal. Use this whenever a user asks to personalize their background with specific sports jerseys (`framed_jersey`), channel neon signs (`neon_sign`), lamps, plants, shelves, or real shopping links!
- `"addableProps"` *(optional, legacy)*: Still accepted by schema; prefer `"catalog"` for rich visual swappable cards.

### All 37 Built-In Procedural Item Kinds (`items[].kind`)

| `category` | Allowed `kind` values | Notable Optional Fields |
| :--- | :--- | :--- |
| `furniture` | `wood_desk`, `l_desk`, `exec_chair`, `bookshelf`, `side_chair`, `side_table`, `side_table_white`, `custom_box` | `w`, `d`, `h`, `isNew`, `slot`, `price`, `shopUrl` |
| `desk_item` | `monitor_main`, `monitor_secondary`, `laptop`, `boom_mic` | `screenLabel` (displays & laptop) |
| `decor` | `wall_frames`, `framed_jersey`, `wood_slats`, `acoustic_hex`, `pegboard_skadis`, `floating_shelves`, `plant`, `plant_monstera`, `plant_fiddle`, `plant_pothos`, `pixel_clock`, `headphone_stand`, `display_box`, `desk_mat` | `artStyle`: `"geometric"` \| `"botanical"` \| `"minimal"` (`wall_frames`); `jersey`: `{ team, number, primaryColor, accentColor, textColor, style: "pinstripe" \| "basketball" \| "football" \| "solid" }` (`framed_jersey`) |
| `light` | `softbox`, `led_panel`, `led_wand`, `practical_lamp`, `orb_lamp_fado`, `edison_cage`, `corner_bar_lamp`, `neon_sign`, `macro_lamp`, `uplight` | `mountStyle`: `"stand"` \| `"clamp"`, `signText` & `signSubtext` (`neon_sign`), `light: { on, intensity, kelvin, customHex, spread, tiltDeg, shadows }` |
| `camera` | `camera` | `mountStyle`: `"auto"` \| `"stand"` \| `"clamp"`, `camPitchDeg` |

### Agent-Driven Personalization (`catalog[]`)
When a user asks to customize their backdrop or build an inventory of ideas to try:
1. Ask (or use) their favorite aesthetics, hobbies, sports teams, channel name, and target budget.
2. Gather real product links & realistic prices (e.g., jersey shadowboxes, LED light wands, frosted orb lamps, plants, pegboards, floating shelves).
3. Populate `catalog[]` in `room.config.json` with `slot` values (`wall_right`, `wall_sign`, `back_accent`, `table_lamp`, `side_table`, `floor_plant`, `corner_light`, `shelf_plant`, `prop_extra`) so clicking **Swap in Room** cleanly replaces the matching slot with zero overlaps, auto-updates the live budget tally, and shows real **Shop ↗** links!

### `stages[].overrides` Rules
- Keys in `overrides` must match existing `id` values in `items[]`.
- Allowed override fields: `x`, `y`, `z`, `rotDeg`, `w`, `d`, `h`, `visible`, `mountStyle`, `camPitchDeg`, `light`.
- Keys in `env.curtainsClosed` must match `id` values in `room.windows[]` (`true` = blackout curtain closed).
- Always keep `stages[0]` (`current` / `1. Now`) faithful to the user's current room (`overrides: {}` if `items[]` already reflects the current baseline).

---

## Privacy & Git Hygiene

- User room photos in `photos/` and renders in `mockups/` are automatically excluded by `.gitignore` (only `README.md` and `.gitkeep` are tracked).
- Never copy personal room photos into tracked folders (`src/`, `assets/`, or repo root) unless the user explicitly asks.
