"""Hover button: count how often it hides/shows while the mouse rests on a response, then on the button."""
import asyncio, sys, tempfile
D = sys.argv[1]
sys.argv = [sys.argv[0], D, "out"]
import record, demo
demo.VIRTUAL = False  # indexes into every answer: draw them all
from playwright.async_api import async_playwright
SAMPLE = """async (ms) => { const host = document.getElementById('claude-pins-overlay'); const out = [];
  const t0 = performance.now(); while (performance.now() - t0 < ms) { out.push(window.__btnState?.() ?? '?'); await new Promise(r => requestAnimationFrame(r)); }
  let flips = 0; for (let i = 1; i < out.length; i++) if (out[i] !== out[i-1]) flips++; return [out.length, flips, out[0], out[out.length-1]]; }"""
async def main():
    async with async_playwright() as p:
        ctx = await p.chromium.launch_persistent_context(tempfile.mkdtemp(), executable_path=r"C:\Users\prana\AppData\Local\ms-playwright\chromium-1254\chrome-win64\chrome.exe",
            headless=True, viewport={"width": 1280, "height": 800}, args=["--headless=new", f"--disable-extensions-except={D}", f"--load-extension={D}"])
        await ctx.route("https://claude.ai/**", record.route)
        await ctx.add_cookies([{"name": "lastActiveOrg", "value": demo.ORG, "url": "https://claude.ai"}])
        sw = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event("serviceworker")
        ext = await ctx.new_page(); await ext.goto(f"chrome-extension://{sw.url.split('/')[2]}/sidepanel/index.html")
        await ext.evaluate("chrome.storage.local.set({settings: {hoverButton: true}})")
        page = await ctx.new_page()
        logs = []
        page.on("console", lambda m: logs.append(m.text) if "[dbg]" in m.text else None)
        await page.goto(record.CHAT_URL)
        await page.wait_for_selector("[data-claude-pins-action]", timeout=15000)
        await asyncio.sleep(1.5)
        await page.locator(".msg-ai").nth(1).scroll_into_view_if_needed(); await asyncio.sleep(0.5)
        box = await page.locator(".msg-ai").nth(1).bounding_box()
        await page.mouse.move(box["x"] + box["width"] * 0.5, box["y"] + 40); await asyncio.sleep(0.5)
        b = await record.shadow_box(page, "btn", full=True)
        print("button:", b and b[:2])
        cdp = await ctx.new_cdp_session(page)
        async def sample(label):
            # read the button's display through CDP each ~50ms for 2s
            flips, last, n = 0, None, 0
            for _ in range(40):
                v = await record.shadow_box(page, "btn")
                cur = v is not None
                if last is not None and cur != last: flips += 1
                last, n = cur, n + 1
                await asyncio.sleep(0.05)
            print(f"{label}: visible at end={last}, flips={flips} in {n} samples")
        await sample("resting on response")
        if b:
            logs.clear()
            await page.mouse.move(b[0], b[1], steps=8); await asyncio.sleep(0.2)
            await sample("resting on button")
            print("\n".join(logs[:12]), len(logs))
            await page.mouse.move(b[0] + 3, b[1] + 2, steps=3)
            await sample("small moves on button")
        await ctx.close()
asyncio.run(main())
