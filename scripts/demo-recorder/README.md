# Demo recorder

Records the real built extension on a local demo chat (no claude.ai account, nothing of yours)
and saves a GIF + animated WebP per scene. Used for pranavsoni.dev/claude-tools.

```
npm run build
python scripts/demo-recorder/record.py dist <out_dir> pin todos collapse panel
```

- Needs Python with `playwright` and `Pillow`, and a Playwright Chromium build. Branded Chrome
  no longer loads unpacked extensions from the command line. The path is set in `record.py`
  (`executable_path`); point it at your `ms-playwright/chromium-*/chrome-win64/chrome.exe`.
- `demo.py` holds the demo chat; `panel.py` seeds the side panel's pins and todos.
- To add a scene: write an `async def scene_x(ctx, ext)` in `record.py` and add it to `scenes`.
- Copy the outputs (and a `-still.webp` frame for reduced motion) into
  `portfolio/claude-tools/media/`.
