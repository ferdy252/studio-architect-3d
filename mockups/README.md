# Before & After Mockups Drop Folder (Optional)

Drop photorealistic **Before & After** renders into this folder to unlock the interactive **Before & After** wipe slider inside the 3D Studio Planner.

> **Privacy built in:** `.gitignore` automatically ignores all image files inside `mockups/` (while keeping this `README.md`), so personal renders never get committed to git by mistake.

## How Auto-Discovery Works (Zero Config Needed)

The Vite dev and preview servers automatically scan `mockups/` for `.jpg`, `.jpeg`, `.png`, and `.webp` files—you do **not** need to edit `room.config.json`:

1. **Before photo:** Include `before` in the filename of your baseline camera-angle shot (for example, `00-before.jpg`). If omitted, the slider falls back to the first image in `photos/`.
2. **After renders:** Drop one or more upgraded studio renders alongside it (for example, `01-after.jpg`, `04-vertical.jpg`, `05-wide.jpg`). Each image automatically appears as a tab above the interactive wipe slider.
3. **Empty by default:** The app works 100% out of the box with nothing in `mockups/`—when empty, the **Before & After** modal shows a friendly guide alongside any reference photos placed in `photos/`.
