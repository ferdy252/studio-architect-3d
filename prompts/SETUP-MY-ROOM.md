# Ready-to-Paste AI Agent Prompts

Clone this repo, drop **4–6 photos** of your room into [`photos/`](../photos/README.md), open the repo in your AI coding agent (**Antigravity**, **Claude Code**, **Cursor**, **Codex**, or **Windsurf**), and paste one of the starter prompts below.

---

## Prompt 1 · Auto-Design My Room (Creator Best Practices)

> Best if you want the agent to apply proven YouTube / Shorts lighting, zero-glasses-glare geometry, and 9:16 + 16:9 framing rules automatically.

```text
Inspect all photos in `photos/` and read `AGENTS.md`, `docs/STUDIO-RULES.md`, and `room.schema.json`.
Rebuild `room.config.json` as an accurate 3D twin of my room and design a complete 4-stage upgrade plan (`Now` -> `Free ($0)` -> `Under $100` -> `Dream`):

1. Estimate my room dimensions (width, length, height in inches), wall/floor colors, windows, doors, and every piece of furniture/gear visible in my photos.
2. Optimize the camera position and layout for BOTH native 9:16 vertical Shorts/Reels AND 16:9 horizontal YouTube using the 3-light formula and zero-glasses-glare geometry from `docs/STUDIO-RULES.md`.
3. Keep all furniture and props strictly grounded and non-overlapping inside the room bounds.
4. Update the phased shopping/plan cards in `room.config.json` with a realistic `$0` fix list, an Under-$100 upgrade list, and a Pro/Dream list tailored to my exact room.
5. Start the dev server (or hot-reload it) and summarize what you changed, any assumptions about room dimensions, and the top 3 free improvements I can make today.
```

---

## Prompt 2 · Match My Vibe, Inspo & Budget

> Best if you have a specific aesthetic (minimalist, warm moody, cozy wood, clean tech, podcast lounge), inspiration references, or a custom budget cap.

```text
Inspect all photos in `photos/` and read `AGENTS.md`, `docs/STUDIO-RULES.md`, and `room.schema.json`.
Rebuild `room.config.json` to model my exact room, then design my studio around these preferences:

- **Room dimensions (optional — delete if unknown):** [e.g., 10 ft wide × 12 ft long × 8 ft ceiling]
- **Primary formats:** [e.g., 9:16 vertical Shorts + 16:9 talking-head YouTube / podcast / coding tutorials]
- **Camera & glasses:** [e.g., iPhone rear 1x camera on desk mount; I wear glasses]
- **Aesthetic / vibe:** [e.g., warm minimalist walnut & linen / dark moody tech / bright editorial]
- **Gear I already own:** [e.g., 1 softbox, USB boom mic, 2 monitors, standing desk]
- **Target budget:** [e.g., $75 max / $200 max]
- **Constraints:** [e.g., renter-friendly no-drill only, must keep bed/closet accessible]

Build all 4 stages (`Now`, `Free ($0)`, `Under $100` or my budget tier, and `Dream`), verify there are zero object collisions, and explain how each stage looks inside both the 9:16 and 16:9 live camera previews.
```

---

## Prompt 3 · Fix Glasses Glare & 9:16 Framing Only

> Best if your room is already modeled (or you already like your setup) and you want surgical fixes for eyeglass reflections, flat lighting, or awkward vertical cropping.

```text
Inspect my current `room.config.json` (and any photos in `photos/`) alongside `docs/STUDIO-RULES.md`.
Audit my studio specifically for:
1. **Zero Glasses Glare:** Check my key light horizontal angle (target 45°–55° off camera axis), height (above eye level), downward tilt (35°–45°), competing secondary front lights, and monitor brightness/placement.
2. **9:16 Vertical Framing Math:** Calculate my visible back-wall width at my camera-to-wall distance and check whether my body/chair blocks my hero background props in 9:16.
3. **Background Depth & Color Separation:** Check subject-to-wall distance and ensure clean cool-vs-warm contrast with negative space directly behind my head.

Update `room.config.json` with the cleanest `$0` rearrangement first (and minimal budget fixes if needed), then list the exact physical measurements (distances, heights, angles) so I can adjust my real room in 15 minutes.
```

---

## Prompt 4 · Build My Custom Swappable Room Catalog (Interests, Vibe & Real Links)

> Best when your room is modeled and you want your AI agent to interview you (favorite sports teams, channel brand, aesthetic, budget), gather real links & prices, and stock your live **Catalog** so you can swap items in 3D before buying anything.

```text
Read `AGENTS.md`, `room.schema.json`, and my current `room.config.json`.
Before adding items, ask me 3 quick questions about my personal style (my favorite sports teams or hobbies for wall art/jerseys, my channel name or motto for a neon sign, and my target budget).
Once I answer, research real shopping links and prices, then populate `catalog[]` in `room.config.json` with custom swappable items (using `framed_jersey`, `neon_sign`, lamps, plants, shelves, and props with proper `slot` keys) so I can click "Catalog" in the 3D planner to swap everything live in my room and check my live 9:16 & 16:9 camera views!
```

---

## Bonus · Sync Manual 3D Tweaks Back to Your Agent

Once the 3D planner is running, drag furniture, rotate lights, or toggle switches until the live camera preview looks right—then click **`Copy Config`** (top-right bar) or **`Download JSON`** (inside the **Plan** modal) and paste it back to your agent with:

```text
Here is my updated `room.config.json` after dragging items in the 3D planner. Save this as my new baseline in `room.config.json`, double-check the framing and glare angles, and update my phased setup instructions to match these exact positions.
```
