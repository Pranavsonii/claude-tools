"""Typing in the reply box of a 200-answer chat: how much main-thread time the page spends."""
import asyncio, sys, tempfile
DIST = sys.argv[1]
sys.argv = [sys.argv[0], "C:/wamp64/www/claude-ext/dist", "out"]
import demo
demo.VIRTUAL = False  # indexes into every answer: draw them all
base = list(demo.TURNS)
demo.TURNS = [(q + f" (round {k})", a.replace("\n", f" (round {k})\n", 1)) for k in range(40) for q, a in base]
import record
from playwright.async_api import async_playwright

async def run(dist):
    async with async_playwright() as p:
        args = ["--headless=new"] + ([f"--disable-extensions-except={dist}", f"--load-extension={dist}"] if dist != "none" else [])
        ctx = await p.chromium.launch_persistent_context(tempfile.mkdtemp(), executable_path=r"C:\Users\prana\AppData\Local\ms-playwright\chromium-1254\chrome-win64\chrome.exe",
            headless=True, viewport={"width": 1280, "height": 800}, args=args)
        await ctx.route("https://claude.ai/**", record.route)
        await ctx.add_cookies([{"name": "lastActiveOrg", "value": demo.ORG, "url": "https://claude.ai"}])
        page = await ctx.new_page()
        await page.goto(record.CHAT_URL)
        if dist != "none":
            await page.wait_for_selector("[data-claude-pins-action]", timeout=30000)
        await asyncio.sleep(3)
        n = await page.locator(".msg-ai").count()
        cdp = await ctx.new_cdp_session(page)
        await cdp.send("Performance.enable")
        m0 = {m["name"]: m["value"] for m in (await cdp.send("Performance.getMetrics"))["metrics"]}
        # 20 small page changes outside the reply box (claude.ai's UI does this all the time:
        # hover states, tooltips, the send button), each followed by a pause > the 200 ms debounce.
        for i in range(20):
            await page.evaluate("(i) => { const d = document.createElement('span'); d.textContent = i; document.body.append(d); }", i)
            await asyncio.sleep(0.3)
        await asyncio.sleep(1)
        m1 = {m["name"]: m["value"] for m in (await cdp.send("Performance.getMetrics"))["metrics"]}
        d = {k: (m1[k] - m0[k]) * 1000 for k in ("ScriptDuration", "LayoutDuration", "RecalcStyleDuration", "TaskDuration")}
        print(f"{dist.split('/')[-1]:>10}: {n} answers | " + ", ".join(f"{k.replace('Duration','')} {v:.0f} ms" for k, v in d.items()))
        await ctx.close()

asyncio.run(run(DIST))
