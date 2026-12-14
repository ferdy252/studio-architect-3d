# Studio Architect 3D

**Drop 4–6 photos of your room. Hand them to your AI coding agent. Get an interactive 3D twin of your exact studio + a live 9:16 & 16:9 lighting plan.**

![Studio Architect 3D Preview](assets/preview.png)

Built with **Three.js + Vite** and driven 100% by a single schema-validated [`room.config.json`](room.config.json), Studio Architect 3D lets you test furniture placement, eliminate eyeglass glare, dial in 3-light color contrast, and preview what your camera *actually* sees in **9:16 vertical Shorts/Reels** and **16:9 YouTube**—before moving a single piece of furniture or buying gear.

---

## 3-Step Plug-and-Play Quickstart

### 1. Clone & Start the 3D Planner
```bash
git clone https://github.com/ferdy252/studio-architect-3d.git
cd studio-architect-3d
npm install
npm run dev
```
Open **`http://127.0.0.1:4178/`** — it ships with a generic 10' × 12' sample studio so you can explore every view, stage, and live camera lens immediately.

### 2. Drop 4–6 Photos of Your Room into `photos/`
Snap 4–6 wide corner photos of your bedroom or office (see [`photos/README.md`](photos/README.md)) and drop them into `photos/`.

> **Privacy built in:** `.gitignore` automatically ignores all images in `photos/` and `mockups/`, so you will never accidentally commit personal room photos.

### 3. Paste One Prompt into Your AI Coding Agent
Open this repo in **Antigravity**, **Claude Code**, **Cursor**, **Codex**, or **Windsurf** and paste:

```text
Inspect all photos in photos/ and read AGENTS.md, docs/STUDIO-RULES.md, and room.schema.json. Rebuild room.config.json as an accurate 3D twin of my room with 4 progressive stages (Now -> Free $0 -> Under $100 -> Dream) optimized for zero glasses glare and both 9:16 vertical and 16:9 wide framing.
```

Save happens automatically—Vite hot-reloads your exact 3D room in real time! Want custom vibes, budget caps, or a glasses-glare-only audit? Grab all 3 starter prompts in [`prompts/SETUP-MY-ROOM.md`](prompts/SETUP-MY-ROOM.md).

---

## Works With Every Major AI Agent (or Standalone)

| Environment | Auto-Discovery | How to Use |
| :--- | :--- | :--- |
| **Antigravity / Codex / Cursor / Windsurf** | Reads [`AGENTS.md`](AGENTS.md) & [`.agents/skills/studio-architect/SKILL.md`](.agents/skills/studio-architect/SKILL.md) | Drop photos in `photos/` and paste a prompt from `prompts/SETUP-MY-ROOM.md` |
| **Claude Code** | Reads [`CLAUDE.md`](CLAUDE.md) → [`AGENTS.md`](AGENTS.md) | Drop photos in `photos/` and paste a prompt from `prompts/SETUP-MY-ROOM.md` |
| **Standalone (No AI Required)** | Visual 3D editor + JSON export | Run `npm run dev`, drag furniture & lights directly in 3D, edit `room.config.json`, or click **`Copy Config`** / **`Download JSON`** |

---

## Key Features

- **Live 9:16 & 16:9 Camera Viewfinder:** Picture-in-picture phone viewfinder with `.5×` (`13 mm`), `1×` (`24 mm`), and `2×` (`48 mm`) lenses, expandable preview, **9:16 safe guides**, and toggleable **Camera FOV Lines** + **Light Beam Cones**.
- **4-Stage Studio Progression:** Flip instantly between **`1. Now`** → **`2. Free ($0)`** → **`3. Under $100`** → **`4. Dream`** to see what improves with zero gear bought before spending a dollar.
- **Zero-Glasses-Glare & 3-Light Physics:** Simulates key softboxes (with specular eyeglass lenses on the seated avatar), Kelvin color temperature (`1800K–9000K`), RGB accent wands, warm `2700K` practical lamps, overhead ceiling lights, and per-window blackout curtains.
- **4 Interactive Views:** **3D Orbit**, **Walk 360°**, **Top-Down Map**, and full-viewport **Camera** mode—click any desk item, light, or piece of furniture to drag, rotate, adjust tilt/brightness, add props, or remove it.
- **Two-Way Human ↔ Agent Loop:** Drag anything in 3D until your framing looks perfect, then hit **`Copy Config`** (top bar) or **`Download JSON`** (in the **Plan** modal) to feed your exact inch coordinates straight back to your AI agent.
- **Before & After Comparison Modal:** View your `photos/` reference shots side-by-side, or drop AI renders into `mockups/` for an interactive wipe slider.

---

## What's Inside

```text
studio-architect-3d/
├── room.config.json                         # Single source of truth (edit this — Vite HMR reloads live!)
├── room.schema.json                         # Strict JSON Schema (22 procedural item kinds, stages, formats, plan)
├── AGENTS.md                                # Cross-agent instructions (Antigravity, Cursor, Codex, Windsurf)
├── CLAUDE.md                                # Claude Code entrypoint pointing to AGENTS.md
├── .agents/skills/studio-architect/SKILL.md # Plug-and-play Agent Skill for room modeling & lighting design
├── docs/STUDIO-RULES.md                     # 9:16 vs 16:9 FOV math, zero-glasses-glare rules & 3-light formula
├── prompts/SETUP-MY-ROOM.md                 # 3 ready-to-paste prompts (Auto-Design, Custom Vibe/Budget, Glare Fix)
├── photos/                                  # Drop 4-6 room photos here (gitignored for privacy)
├── mockups/                                 # Optional before/after renders for the wipe slider (gitignored)
├── assets/preview.png                       # Sample studio hero preview
└── src/                                     # Three.js procedural 3D room builder, HUD & viewfinder engine
```

---

## Customizing `room.config.json`

Every aspect of the studio—room dimensions in real inches, wall/floor colors, windows & doors, creator avatar (including glasses toggle), 22 procedural furniture/gear/light item kinds, the 4 upgrade stages, camera shot presets, and phased shopping checklists—lives in [`room.config.json`](room.config.json) and conforms to [`room.schema.json`](room.schema.json).

See [`AGENTS.md`](AGENTS.md) for the complete coordinate system (`X` west→east, `Z` north→south, `Y` floor→ceiling) and item-kind reference, and [`docs/STUDIO-RULES.md`](docs/STUDIO-RULES.md) for the creator lighting & framing playbook.

---

## License

[MIT](LICENSE) — free to clone, customize, share, and build on.
