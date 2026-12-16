"""Record the real Supertools for Claude extension on a local demo chat and save GIFs.

usage: python record.py <dist_dir> <out_dir> [scene ...]   (no scene = smoke screenshot)
"""

import asyncio
import base64
import io
import json
import shutil
import sys
import tempfile
from pathlib import Path

from PIL import Image
from playwright.async_api import async_playwright

import demo

DIST, OUT = Path(sys.argv[1]), Path(sys.argv[2])
SCENES = sys.argv[3:]
OUT.mkdir(parents=True, exist_ok=True)
W, H = 1280, 800
CHAT_URL = f"https://claude.ai/chat/{demo.CHAT}"

CURSOR_JS = r"""
(() => {
  if (window.__cursor) return;
  window.__cursor = true;
  const add = () => {
    const c = document.createElement('div');
    c.id = '__demo_cursor';
    c.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 2l15 9-6.5 1.5L9 19z" fill="#1d1d1f" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: 'fixed', left: '-50px', top: '-50px', zIndex: 2147483647, pointerEvents: 'none', transform: 'translate(-3px,-2px)' });
    const ring = document.createElement('div');
    Object.assign(ring.style, { position: 'fixed', width: '34px', height: '34px', borderRadius: '50%', border: '2px solid rgba(80,120,255,.8)', zIndex: 2147483646, pointerEvents: 'none', opacity: 0, transform: 'translate(-50%,-50%) scale(.4)', transition: 'transform .35s ease, opacity .35s ease' });
    document.documentElement.append(ring, c);
    addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', (e) => {
      Object.assign(ring.style, { left: e.clientX + 'px', top: e.clientY + 'px', transition: 'none', opacity: 1, transform: 'translate(-50%,-50%) scale(.4)' });
      requestAnimationFrame(() => requestAnimationFrame(() => Object.assign(ring.style, { transition: 'transform .45s ease, opacity .45s ease', opacity: 0, transform: 'translate(-50%,-50%) scale(1.3)' })));
    }, true);
    // keep the cursor above anything appended later (e.g. the extension's overlay host)
    setInterval(() => { if (document.documentElement.lastElementChild !== c) document.documentElement.append(ring, c); }, 300);
  };
  if (document.documentElement) add(); else addEventListener('DOMContentLoaded', add);
})();
"""


async def route(r):
    url = r.request.url
    path = url.split("claude.ai", 1)[1]
    if path.startswith(f"/api/organizations/{demo.ORG}/chat_conversations/"):
        return await r.fulfill(status=200, content_type="application/json", body=json.dumps(demo.conversation()))
    if path.startswith(f"/api/organizations/{demo.ORG}/usage"):
        return await r.fulfill(status=200, content_type="application/json", body=json.dumps(demo.USAGE))
    if path.startswith("/api/organizations"):
        return await r.fulfill(status=200, content_type="application/json", body=json.dumps([{"uuid": demo.ORG}]))
    if path.startswith("/chat/"):
        return await r.fulfill(status=200, content_type="text/html", body=demo.page_html())
    return await r.fulfill(status=404, body="")


class Recorder:
    """Captures the page with back-to-back screenshots (honours the full viewport)."""

    def __init__(self, page):
        self.page = page
        self.frames: list[tuple[float, bytes]] = []
        self.running = False
        self.task = None

    async def _loop(self):
        loop = asyncio.get_running_loop()
        while self.running:
            t = loop.time()
            try:
                buf = await self.page.screenshot(type="jpeg", quality=92, animations="allow", caret="initial")
            except Exception:
                break
            self.frames.append((t, buf))
            await asyncio.sleep(max(0, 1 / 15 - (loop.time() - t)))

    async def start(self):
        self.frames = []
        self.running = True
        self.task = asyncio.create_task(self._loop())
        await asyncio.sleep(0.3)

    async def stop(self, name: str, width: int, hold_end: float = 1.6):
        await asyncio.sleep(0.3)
        self.running = False
        await self.task
        save_gif(self.frames, OUT / name, width, hold_end)


def save_gif(frames, path: Path, width: int, hold_end: float):
    if not frames:
        print("no frames for", path)
        return
    fps = 12
    step = 1 / fps
    t0, t_end = frames[0][0], frames[-1][0]
    # resample to a fixed frame rate, keep only frames that change, merge durations
    out_imgs, durations, j = [], [], 0
    t = t0
    last_key = None
    while t <= t_end + 1e-6:
        while j + 1 < len(frames) and frames[j + 1][0] <= t:
            j += 1
        key = j
        if key == last_key and durations:
            durations[-1] += int(step * 1000)
        else:
            img = Image.open(io.BytesIO(frames[j][1])).convert("RGB")
            h = round(img.height * width / img.width)
            out_imgs.append(img.resize((width, h), Image.LANCZOS))
            durations.append(int(step * 1000))
            last_key = key
        t += step
    durations[-1] += int(hold_end * 1000)
    # one shared palette from a sample of frames keeps colours steady across frames
    sample = Image.new("RGB", (width, out_imgs[0].height * min(4, len(out_imgs))))
    picks = [out_imgs[k * (len(out_imgs) - 1) // max(1, min(4, len(out_imgs)) - 1)] for k in range(min(4, len(out_imgs)))]
    for k, im in enumerate(picks):
        sample.paste(im, (0, k * im.height))
    pal = sample.quantize(colors=255, method=Image.MEDIANCUT)
    q = [im.quantize(palette=pal, dither=Image.Dither.NONE) for im in out_imgs]
    q[0].save(path, save_all=True, append_images=q[1:], duration=durations, loop=0, optimize=True, disposal=1)
    # animated WebP too: far smaller, sharper
    out_imgs[0].save(path.with_suffix(".webp"), save_all=True, append_images=out_imgs[1:], duration=durations, loop=0, quality=80, method=4)
    print(f"{path.name}: {len(q)} frames, {path.stat().st_size // 1024} KB gif, {path.with_suffix('.webp').stat().st_size // 1024} KB webp")


async def shadow_box(page, cls: str, nth: int = 0, text: str | None = None, full: bool = False):
    """Centre of an element inside the extension's closed shadow root (CDP sees through it)."""
    cdp = await page.context.new_cdp_session(page)
    doc = await cdp.send("DOM.getDocument", {"depth": -1, "pierce": True})
    hits = []

    def walk(n):
        attrs = n.get("attributes", [])
        d = dict(zip(attrs[::2], attrs[1::2]))
        if cls in d.get("class", "").split():
            hits.append(n)
        for k in ("children", "shadowRoots"):
            for c in n.get(k, []):
                walk(c)
        if "contentDocument" in n:
            walk(n["contentDocument"])

    walk(doc["root"])
    boxes = []
    for n in hits:
        try:
            bm = await cdp.send("DOM.getBoxModel", {"backendNodeId": n["backendNodeId"]})
        except Exception:
            continue
        q = bm["model"]["border"]
        x, y = (q[0] + q[2]) / 2, (q[1] + q[5]) / 2
        if bm["model"]["width"] > 0:
            boxes.append((x, y, bm["model"]["width"], n))
    await cdp.detach()
    if text is not None:
        boxes = [b for b in boxes if text in json.dumps(b[3])]
    if len(boxes) <= nth:
        return None
    return boxes[nth][:3] if full else boxes[nth][:2]


async def light_box(page, selector: str, nth: int = 0):
    b = await page.locator(selector).nth(nth).bounding_box()
    return (b["x"] + b["width"] / 2, b["y"] + b["height"] / 2) if b else None


async def glide(page, xy, steps=28, pause=0.25):
    await page.mouse.move(xy[0], xy[1], steps=steps)
    await asyncio.sleep(pause)


async def click(page, xy, steps=28):
    await glide(page, xy, steps)
    await page.mouse.down()
    await asyncio.sleep(0.08)
    await page.mouse.up()


async def scroll_to(page, js_target: str, block="center"):
    await page.evaluate(f"(() => {{ const el = {js_target}; el.scrollIntoView({{block: '{block}', behavior: 'smooth'}}); }})()")
    await asyncio.sleep(1.0)


async def wheel(page, dy, steps=12):
    for _ in range(steps):
        await page.mouse.wheel(0, dy / steps)
        await asyncio.sleep(0.04)
    await asyncio.sleep(0.5)


def answer(i: int, inner: str = "") -> str:
    """Selector for answer i (0-based), or something inside it."""
    return f'[data-of="{demo.answer_id(i)}"] {inner}'.strip()


async def action(page, i: int, kind: str):
    """Centre of the extension's pin / todo / fold button on answer i, once claude.ai's row is drawn."""
    sel = answer(i, f'[data-claude-pins-action="{kind}"]')
    await page.wait_for_selector(sel, timeout=8000)
    return await light_box(page, sel)


async def open_chat(ctx, reset_storage=True, ext_page=None):
    if reset_storage and ext_page:
        await ext_page.evaluate("chrome.storage.local.clear()")
    page = await ctx.new_page()
    await page.goto(CHAT_URL)
    await page.wait_for_selector("[data-claude-pins-action]", timeout=15000)
    await asyncio.sleep(1.0)
    await page.mouse.move(W - 200, H - 250)
    return page


# ---------------- scenes ----------------

async def scene_pin(ctx, ext):
    page = await open_chat(ctx, ext_page=ext)
    await scroll_to(page, f"document.querySelector('{answer(1)}')", "start")
    await page.evaluate("document.querySelector('.scroll').scrollBy(0, -70)")
    await asyncio.sleep(0.5)
    rec = Recorder(page)
    await rec.start()
    await asyncio.sleep(0.6)
    await click(page, await action(page, 1, "pin"))
    await asyncio.sleep(1.4)
    # read on: scroll down past a couple of answers
    await glide(page, (760, 520), 20)
    await wheel(page, 1500, 18)
    await asyncio.sleep(0.6)
    bar = await shadow_box(page, "bar")
    await click(page, (bar[0] - 120, bar[1]))
    await asyncio.sleep(2.4)
    await rec.stop("pin-and-jump.gif", 960)
    await page.close()


async def scene_todos(ctx, ext):
    page = await open_chat(ctx, ext_page=ext)
    await page.evaluate("document.querySelector('.scroll').scrollTo(0, 0)")
    await asyncio.sleep(0.4)
    rec = Recorder(page)
    await rec.start()
    await asyncio.sleep(0.5)
    await click(page, await action(page, 0, "todo"))
    await asyncio.sleep(1.4)
    # "Next week" items start unticked: tick "Invite 20 testers" (5th row). Its checkbox sits left of the text.
    x, y, w = await shadow_box(page, "txt", 4, full=True)
    await click(page, (x - w / 2 - 16, y), 24)
    await asyncio.sleep(0.9)
    await click(page, await shadow_box(page, "save"), 30)
    await asyncio.sleep(2.6)
    await rec.stop("make-todos.gif", 960)
    await page.close()


async def scene_collapse(ctx, ext):
    page = await open_chat(ctx, ext_page=ext)
    await page.evaluate("document.querySelector('.scroll').scrollTo(0, 1e6)")
    await asyncio.sleep(0.6)
    rec = Recorder(page)
    await rec.start()
    await asyncio.sleep(0.5)
    segs = await shadow_box(page, "gsegs")
    await glide(page, segs)
    await asyncio.sleep(1.8)
    fold = await shadow_box(page, "gfold")
    await click(page, fold, 14)
    await asyncio.sleep(1.6)
    await page.evaluate("document.querySelector('.scroll').scrollTo({top: 0, behavior: 'smooth'})")
    await asyncio.sleep(1.0)
    # open the channels answer (2nd summary line), then fold it again from its ▾ handle
    line = await light_box(page, "[data-claude-pins-fold]", 1)
    await click(page, (line[0] - 180, line[1]))
    await asyncio.sleep(1.8)
    handle = await shadow_box(page, "fhandle")
    if handle:
        await click(page, handle)
        await asyncio.sleep(1.4)
    await click(page, await shadow_box(page, "gfold"), 30)
    await asyncio.sleep(1.6)
    await rec.stop("collapse.gif", 960)
    await page.close()


async def smoke(ctx, ext):
    page = await open_chat(ctx, ext_page=ext)
    await asyncio.sleep(2.5)
    await page.screenshot(path=str(OUT / "smoke.png"))
    print("pins actions:", await page.locator("[data-claude-pins-action]").count())
    print("gauge:", await shadow_box(page, "gsegs"))
    await page.close()


async def main():
    tmp = Path(tempfile.mkdtemp(prefix="pins-rec-"))
    async with async_playwright() as p:
        ctx = await p.chromium.launch_persistent_context(
            str(tmp), executable_path=r"C:\Users\prana\AppData\Local\ms-playwright\chromium-1254\chrome-win64\chrome.exe", headless=True, viewport={"width": W, "height": H},
            args=["--headless=new", f"--window-size={W},{H}", f"--disable-extensions-except={DIST}", f"--load-extension={DIST}"],
        )
        await ctx.route("https://claude.ai/**", route)
        await ctx.add_init_script(CURSOR_JS)
        await ctx.add_cookies([{"name": "lastActiveOrg", "value": demo.ORG, "url": "https://claude.ai"}])
        sw = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event("serviceworker")
        ext_id = sw.url.split("/")[2]
        ext = await ctx.new_page()
        await ext.goto(f"chrome-extension://{ext_id}/sidepanel/index.html")
        scenes = {"pin": scene_pin, "todos": scene_todos, "collapse": scene_collapse}
        if not SCENES:
            await smoke(ctx, ext)
        for s in SCENES:
            if s == "panel":
                from panel import scene_panel
                await scene_panel(ctx, ext_id, OUT, Recorder, click, glide, shadow_box)
            else:
                await scenes[s](ctx, ext)
        await ctx.close()
    shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    asyncio.run(main())
