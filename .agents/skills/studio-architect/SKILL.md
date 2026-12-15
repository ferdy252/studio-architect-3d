---
name: studio-architect
description: Convert 4-6 photos of any room into an interactive 3D studio layout and 4-stage lighting plan in studio-architect-3d by updating room.config.json according to room.schema.json and creator studio physics rules.
---

# Studio Architect Skill

Use this skill whenever a user asks you to model their room in 3D, redesign their creator/YouTube/Shorts studio, fix glasses glare or 9:16 framing, or integrate exported coordinates back into `room.config.json`.

## Required Reading

Before editing `room.config.json`, read:
1. `room.schema.json` — exact schema, enums, ranges, and `additionalProperties: false` constraints.
2. `docs/STUDIO-RULES.md` — FOV framing math, zero-glasses-glare angles, 3-light small-room recipe, and 4-stage blueprint.
3. `room.config.json` — working example config demonstrating grounded coordinates and clean stage overrides.

## Step-by-Step Procedure

### 1. Gather Room Evidence
- Inspect all image files in `photos/` (skip `photos/README.md`).
- Note any user-supplied dimensions, gear owned, budget cap, aesthetic preferences, or constraints (e.g., glasses wearer, renter/no-drill, primary `9:16` vs `16:9` format).
- Estimate missing dimensions in **inches** using physical anchors (standard interior doors `~32"–36" × 80"`, desks `~29"–30"` high, standard ceilings `96"` / 8 ft). Clearly state any estimated measurements in your final summary so the user can refine them.

### 2. Model the Room Shell (`room` + `avatar`)
- Set `room.widthIn` (`X`: west `0` → east `widthIn`), `room.lengthIn` (`Z`: north `0` → south `lengthIn`), and `room.heightIn` (`Y`: floor `0` → ceiling `heightIn`).
- Match approximate `room.colors` (`wall`, `floor`, `ceiling`, `trim`, `curtain`) in `#rrggbb`.
- Place every visible window in `room.windows[]` with unique `id` (`"w1"`, `"w2"`, ...), `wall` (`"north" | "south" | "west" | "east"`), `centerIn` (`X` on north/south walls, `Z` on west/east walls), `widthIn`, `heightIn`, `sillIn`, and `openStyle` (`"curtains_open" | "blinds" | "bare"`).
- Set `room.door` (`wall`, `centerIn`, `widthIn`, `heightIn`, `open`) or `null` if not visible/relevant, and configure `room.ceilingLight`.
- Configure `avatar` (`glasses: true` if the user wears glasses so specular reflections are visible in 3D).

### 3. Build Grounded Base Inventory (`items[]`)
Choose exclusively from the 37 valid `kind` values in `room.schema.json`:
- `furniture`: `wood_desk`, `l_desk`, `exec_chair`, `bookshelf`, `side_chair`, `side_table`, `side_table_white`, `custom_box`
- `desk_item`: `monitor_main`, `monitor_secondary`, `laptop`, `boom_mic`
- `decor`: `wall_frames` (`artStyle`: `"geometric" | "botanical" | "minimal"`), `framed_jersey` (`jersey`: `{ team, number, primaryColor, accentColor, textColor, style }`), `wood_slats`, `acoustic_hex`, `pegboard_skadis`, `floating_shelves`, `plant`, `plant_monstera`, `plant_fiddle`, `plant_pothos`, `pixel_clock`, `headphone_stand`, `display_box`, `desk_mat`
- `light`: `softbox` (`mountStyle`: `"stand" | "clamp"`), `led_panel`, `led_wand` (`light.customHex`), `practical_lamp`, `orb_lamp_fado`, `edison_cage`, `corner_bar_lamp`, `neon_sign` (`signText`, `signSubtext`), `macro_lamp`, `uplight`
- `camera`: `camera` (`mountStyle`: `"auto" | "stand" | "clamp"`, `camPitchDeg`)

Grounding & orientation checklist:
- `rotDeg`: `0` = `+Z` (south), `90` = `+X` (east), `-90` = `-X` (west), `180` = `-Z` (north).
- Floor items use `y: 0`; desk items use `y: main_desk.h` (`desk_mat` uses `main_desk.h + 0.2`); table lamps sit on top of their table (`y: table.h + 4`).
- Inset furniture from walls by at least half its rotated depth (`+1"–2"`) and ensure zero overlapping bounding boxes.
- Mark new upgrade items not currently owned with `"visible": false` and `"isNew": true` in base `items[]`, then turn them on inside later stage `overrides`.

### 4. Engineer All 4 Stages (`stages[]`)
1. **`current` (`1. Now`):** Faithful baseline of the user's current room, lighting, open curtains/blinds, ceiling light on, and current furniture placement.
2. **`phase1_free` (`2. Free ($0)`):** Zero purchases. Turn `ceilingOn: false`, close existing blinds/curtains, raise key `softbox` high (`y: 68–72`) & wide (`45°–55°` off camera axis, `tiltDeg: -35` to `-42`), turn off any second front softbox, shift hero backdrop furniture off-center into the Left or Right Third for `9:16` visibility, and maximize chair-to-back-wall depth.
3. **`phase1_100` (`3. Under $100` or user's budget tier):** Apply the 3-light formula:
   - Light 1: High & wide key light (`5000K–5600K`)
   - Light 2: Cool accent (`led_wand` with `customHex: "#3b82f6"` or teal, hidden behind offset shelf aimed diagonally across wall)
   - Light 3: Warm `2650K–2700K` `practical_lamp` on the opposite third (`side_table`) + `wall_frames` + `plant` + blackout curtains (`curtainsClosed: true`).
4. **`phase2_pro` (`4. Dream`):** Add architectural texture (`wood_slats`), space-saving `mountStyle: "clamp"` key light, `desk_mat`, and dedicated `macro_lamp` for 1-switch B-roll.

### 5. Sync Camera Presets (`formats[]`), Custom Swappable Catalog (`catalog[]`) & Phased Plan (`plan[]`)
- Align `formats[]` (`vertical_short`, `youtube_wide`, `standing_talk`, `warm_macro`, `screen_demo`) with the room's actual desk, seated eye height (`~46"–48"`), standing position (`avatar.standingPos`), and `camera_main` coordinates.
- When the user wants to browse and swap personalized decor (favorite sports jerseys, custom neon brand sign, plants, lamps, shelves, or real shopping links), ask about their interests/vibe/budget if not provided, research real prices & store links, and populate `catalog[]` in `room.config.json`. Use `framed_jersey` (with custom `jersey` colors/number/style) and `neon_sign` (with custom `signText` / `signSubtext`) plus matching `slot` keys (`wall_right`, `wall_sign`, `back_accent`, `table_lamp`, `side_table`, `floor_plant`, `corner_light`, `shelf_plant`, `prop_extra`) so items auto-swap cleanly in 1 click without overlapping.
- Write concrete, room-specific checklists in `plan[]` (`Step 1 · $0 Fixes`, `Phase 1 · Under-$100`, `Phase 2 · Pro`) with realistic estimated costs.

### 6. Validate & Verify
- Verify `room.config.json` is valid JSON and strictly satisfies `room.schema.json` (no extra properties, valid enums, all `curtainsClosed` keys exist in `room.windows[]`, all `overrides` keys exist in `items[]`).
- Run `npm run build` (or confirm `npm run dev` serves cleanly at `http://127.0.0.1:4178/` with Vite HMR).
- Summarize: (a) room dimensions & assumptions, (b) top 3 `$0` fixes the user can apply immediately, and (c) remind them they can drag any item in 3D and click **`Copy Config`** or **`Download JSON`** to send tweaked coordinates back.
