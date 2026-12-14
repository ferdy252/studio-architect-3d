# CLAUDE.md

Read and follow [`AGENTS.md`](AGENTS.md) as the complete specification for this repository.

## Quick Pointer for Claude Code

- **Primary file to edit:** [`room.config.json`](room.config.json) (strictly conforms to [`room.schema.json`](room.schema.json) — `additionalProperties: false` on all objects).
- **Lighting & framing rules:** [`docs/STUDIO-RULES.md`](docs/STUDIO-RULES.md) (9:16 vs 16:9 FOV math, zero-glasses-glare geometry, 3-light color contrast, 4-stage `$0` → `Under $100` → `Dream` progression).
- **User inputs:** Inspect any room photos placed in `photos/` (ignored by `.gitignore` for privacy).
- **Commands:** `npm install`, `npm run dev` (`http://127.0.0.1:4178/` with instant Vite HMR on `room.config.json`), `npm run build`.
- **Interactive feedback loop:** Users can drag items/lights in 3D and click **`Copy Config`** (top-right) or **`Download JSON`** (in the **Plan** modal) to hand updated coordinates back to you.
- **Standard Agent Skill:** See [`.agents/skills/studio-architect/SKILL.md`](.agents/skills/studio-architect/SKILL.md) for the step-by-step execution checklist.
