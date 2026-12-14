# Creator Studio Lighting, Framing & Layout Rules

A practical, room-agnostic engineering guide for designing home YouTube, Shorts, Reels, TikTok, and podcast studios. Both human creators and AI coding agents should use these rules when converting a real room into a 3D studio plan.

---

## 1. Core Principle: Design for the Camera Frustum, Not the Doorway

Most rooms are arranged to look tidy when standing in the doorway. Cameras see a narrow wedge from a single seated or standing eye point. Always engineer a studio from the lens outward:

1. **Lock the camera axis first:** Choose the longest clean sightline in the room so you maximize distance between your chair and the back wall.
2. **Create subject-to-background separation:** Target **4 to 6+ feet** (`48"–72"`) between your chair and the back wall whenever space allows. Pulling the desk away from the wall prevents harsh shadows on the backdrop and lets the background fall softly out of focus.
3. **Never place clutter directly behind your head:** Keep the center vertical strip behind your head clean and slightly darker than your face so you separate cleanly from the wall.

---

## 2. 9:16 Vertical vs. 16:9 Horizontal Framing Math

Use exact optical math to check what actually fits inside the frame before placing shelves, lamps, or art.

### Full-Frame Equivalent Sensor Dimensions
| Aspect Ratio | Use Case | Sensor Width | Sensor Height |
| :--- | :--- | :---: | :---: |
| **16:9** | YouTube long-form, courses, podcasts | `36.00 mm` | `20.25 mm` |
| **9:16** | Native Shorts, Reels, TikTok | `20.25 mm` | `36.00 mm` |
| **4:5** | Portrait social / feeds | `24.00 mm` | `30.00 mm` |

### Visible Back-Wall Width Formula
Given camera-to-back-wall distance $D$ and 35mm-equivalent focal length $f$ (e.g., `24 mm` for a standard smartphone `1×` lens, `13 mm` for `0.5×`, `48 mm` for `2×`):

$$\text{Visible Width} = D \times \frac{\text{Sensor Width}}{f}, \qquad \text{Visible Height} = D \times \frac{\text{Sensor Height}}{f}$$

### Quick Reference at `24 mm` (`1×` Main Lens)
| Camera-to-Back-Wall Distance ($D$) | `16:9` Visible Width (`1.50 × D`) | `9:16` Visible Width (`0.844 × D`) |
| :---: | :---: | :---: |
| **7 ft** (`84"`) | `~10.5 ft` (`126"`) | `~5.9 ft` (`71"`) |
| **8.5 ft** (`102"`) | `~12.8 ft` (`153"`) | `~7.2 ft` (`86"`) |
| **10 ft** (`120"`) | `~15.0 ft` (`180"`) | `~8.4 ft` (`101"`) |
| **12 ft** (`144"`) | `~18.0 ft` (`216"`) | `~10.1 ft` (`121"`) |

### The Dual-Format "Golden Thirds" Layout (Works in BOTH 9:16 and 16:9)
Your torso, head, and chair occlude roughly the center **`2.5 to 3.0 ft` (`30"–36"`)** of the frame.

- **Common mistake:** Centering a bookshelf directly behind your chair hides most of it behind your body in `9:16`, while pushing side lamps completely outside the narrow vertical edges.
- **The fix — split the back wall into three zones relative to the camera centerline:**
  1. **Left Third (`~22"–38"` left of center):** Primary vertical anchor (bookshelf, open shelving, or tall greenery) — 100% unblocked over one shoulder in `9:16`.
  2. **Center Third (directly behind head):** Clean shadowed wall (negative space) — zero poles, lamps, or frames sticking out of your head, maximum face pop.
  3. **Right Third (`~22"–38"` right of center):** Compact side table + warm practical lamp + matte-framed art — 100% visible over the opposite shoulder in `9:16`.
  4. **Outer 16:9 Wings (`>40"` from center):** Secondary decor (tall plant, acoustic wood slats, extra art) that enriches wide YouTube framing without crowding `9:16`.

---

## 3. Zero-Glasses-Glare Lighting Geometry

Eyeglass lenses act as flat/curved mirrors obeying the law of reflection ($\theta_i = \theta_r$). Any bright light source placed close to the camera axis reflects directly back into the lens.

Follow these 5 physical rules to eliminate glare completely:

1. **High & Wide Key Light:** Place the key softbox **45° to 55° off-axis horizontally** and raise it so the **bottom edge sits above seated eye level**, angled **35° to 45° downward**. Specular reflections bounce downward toward the desk/chest, completely missing the camera lens.
2. **Single-Key Discipline (Turn Off the 2nd Front Softbox):** Two symmetrical front lights create *two* white glare rectangles in glasses and flatten facial depth. Use **one** diffused key light for soft wrap and natural shadow-side modeling.
3. **Kill Overhead Ceiling Fixtures:** Ceiling domes and recessed cans cast harsh eye-socket shadows, mix mismatched color temperatures, and wash flat light across the backdrop. Turn overhead lights **OFF** during filming.
4. **Dim Desk Monitors + Dark Mode:** Bright displays directly in front of your face reflect straight into eyeglass lenses. Dim monitors to **20%–30% brightness** and use **Dark Mode** for teleprompters and notes.
5. **The 2 mm Temple Tilt Trick:** If a tiny sliver of reflection remains (especially with curved or non-AR lenses), raise the temple arms 2–3 mm higher behind the ears to pitch the lenses subtly downward. Imperceptible on camera; immediately drops reflections out of lens view.

---

## 4. The 3-Light Small-Room Formula

Small bedrooms and offices (`8'×10'` to `13'×16'`) look cleaner and more cinematic with **3 purposeful lights**, each doing one distinct job, rather than 5 competing fixtures:

| Light | Role | Recommended Spec & Placement |
| :--- | :--- | :--- |
| **1. Main Key Light** | Shapes the face with soft contrast | Diffused softbox or COB LED (`5000K–5600K`, CRI 95+), positioned `45°–55°` to the side, high above eye level, tilted `35°–45°` down. |
| **2. Cool Back Accent** | Separates warm skin tones from plain walls | Slim RGB LED wand or small tube tucked behind the offset shelf/corner, aimed diagonally across the wall at **25%–40% brightness** in subtle slate-blue or teal. Opposite warm skin on the color wheel = instant depth. |
| **3. Warm Practical** | Adds cozy depth & warm-vs-cool balance | Visible `2700K` frosted globe or fabric-shade table lamp on the opposite third of the frame. Keep intensity modest so the shade glows warmly without clipping white. |

*Optional 4th light (only when needed):* A dedicated warm clamp lamp (`2700K–3200K`) aimed at a clear corner of the desk for hands-on/macro product B-roll, or a subtle hair/rim light from high behind on the shadow side.

### Window & Daylight Control
Uncontrolled window light shifts exposure and color temperature every time clouds pass and flattens sculpted studio shadows.
- **Controlled Studio Mode (most consistent):** Cover in-room windows with blackout curtains or no-drill tension-rod blackout panels so your 3-light recipe looks identical at 10 AM and 10 PM.
- **Natural Window Key Mode (zero-gear alternative):** If using a window as your sole key light, seat yourself **45° to the window** (never straight in front of it or with your back to it), diffuse direct sun with a sheer curtain, and turn off all overhead bulbs.

---

## 5. Camera, Lens & Framing Settings

- **Native Vertical vs. Horizontal:**
  - Dedicated vertical channels (Shorts / Reels / TikTok): film **native `9:16`** from the start. Cropping horizontal footage throws away ~75% of sensor pixels and breaks framing composition.
  - Long-form horizontal (YouTube / tutorials): film **native `16:9` in 4K**. If pulling bonus vertical clips from a 4K wide shot, keep modest shoulder breathing room so a `1215×2160` center crop remains above 1080p.
  - **1-Second Switch:** A magnetic mount or quick-release L-bracket rotates between `9:16` and `16:9` instantly with zero stand teardown.
- **Lens Height & Eye-Line:** Set the lens at **eye level** (or `1"–2"` above eye level—never looking up from below). Place eyes near the **upper-third line** with ~10%–15% headroom.
- **Smartphone Filming Checklist:**
  - Use the **rear main camera (`1×` / ~24 mm)** instead of the front selfie camera for dramatically sharper optics and cleaner low-light texture.
  - **4K 30fps** (or 24fps), **HDR Video OFF** (prevents jarring tone-mapping shifts across editing apps and social feeds), **Lock White Balance ON** (matched to key light, ~`5200K–5600K`), and **Lock Exposure**.
- **Vertical Safe Zones:** Keep face, hands, practical lamps, and key props inside the center safe zone—avoid putting important elements in the bottom 25% (captions/metadata), right 15% (engagement icons), or top 12% (header/status overlays).

---

## 6. Audio & Acoustic Quick Wins (Rental-Friendly)

- **Mic proximity beats wall foam:** Place a dynamic or shotgun mic `4"–8"` from your mouth on a boom arm, slightly off-axis to reduce plosives.
- **Break up flat parallel walls:** Blackout curtains, an area rug, a loaded open bookshelf, and wood-slat acoustic felt panels absorb mid/high-frequency flutter echo while doubling as set design.

---

## 7. The 4-Stage Studio Upgrade Blueprint

Every room plan should progress through four clear, practical stages so creators can see immediate wins before spending a dollar:

### Stage 1 · Now (Baseline)
- Faithful 3D twin of the current room: real dimensions, windows, desk, chair, furniture, current lighting flaws (overhead light on, open windows, flat front lighting, centered/blocked backdrop).
- Purpose: diagnose framing blind spots, glasses glare angles, and wasted space.

### Stage 2 · Free (`$0` Physics Upgrade)
- Zero new purchases—uses **only** gear and furniture already in the room.
- Turn overhead ceiling light OFF; close existing blinds/curtains.
- Raise and angle the main key light high & wide (`45°–55°` off-axis, `35°–45°` down); turn off competing secondary front lights.
- Shift background anchor furniture off-center into the Left or Right Third for `9:16` visibility.
- Pull desk/chair forward if possible to add `1–2 ft` of background depth; clear clutter directly behind the head.

### Stage 3 · Under `$100` (High-ROI Core Studio)
- Typically `$60–$100` total, solving the highest-leverage visual gaps:
  - **Window Blackout Panel + No-Drill Tension Rod (`~$20–$25`):** Eliminates uncontrolled daylight shifts.
  - **Compact RGB LED Light Wand (`~$20–$25`):** Hidden behind the offset shelf at ~35% cool blue/teal for skin-tone contrast.
  - **Warm `2700K` Frosted Globe Lamp (`~$12–$20`):** Placed on the opposite third for cozy warm-vs-cool balance.
  - **2 Matte-Black Frames (`~$14–$18`):** Adds crisp, intentional wall composition without visual clutter.
  - **Small Real or Faux Plant (`~$12–$20`):** Adds natural organic shape and soft shadow texture.

### Stage 4 · Dream (Zero-Teardown Pro, `~$150–$400+`)
- Permanent texture, sound, and one-tap workflow upgrades:
  - **Acoustic Wood-Slat Panels** (walnut/oak over black felt) for architectural backdrop texture + cleaner sound.
  - **Desk-Clamp Key Light Arm** to reclaim floor space around the desk.
  - **Dedicated Warm Macro / Overhead Desk Lamp + Smart Plugs** for instant switching between Talking Head and Hands-On Desk B-roll.
  - **Rear-Camera Monitoring Screen** (or mirrorless body + fast `24mm–35mm` lens) for crisp monitoring without sacrificing rear-camera quality.
