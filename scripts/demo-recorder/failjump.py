"""A jump to a pin that isn't in the chat: does the reader end up back where they were?"""
import asyncio, sys, tempfile
D = sys.argv[1]
sys.argv = [sys.argv[0], D, "out"]
import demo
demo.VIRTUAL = False  # indexes into every answer: draw them all
base = list(demo.TURNS)
demo.TURNS = [(q + f" (round {k})", a.replace("\n", f" (round {k})\n", 1)) for k in range(10) for q, a in base]
import record
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        ctx = await p.chromium.launch_persistent_context(tempfile.mkdtemp(), executable_path=r"C:\Users\prana\AppData\Local\ms-playwright\chromium-1254\chrome-win64\chrome.exe",
            headless=True, viewport={"width": 1280, "height": 800}, args=["--headless=new", f"--disable-extensions-except={D}", f"--load-extension={D}"])
        await ctx.route("https://claude.ai/**", record.route)
        await ctx.add_cookies([{"name": "lastActiveOrg", "value": demo.ORG, "url": "https://claude.ai"}])
        sw = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event("serviceworker")
        ext = await ctx.new_page(); await ext.goto(f"chrome-extension://{sw.url.split('/')[2]}/sidepanel/index.html")
        ghost = {"id": "dom:ghost", "chatId": demo.CHAT, "chatTitle": "x", "messageIndex": 0, "textHash": "nope",
                 "title": "A pin whose answer is gone", "excerpt": "zzz qqq this text is nowhere in the chat", "markdown": "zzz qqq this text is nowhere in the chat", "mode": "dom", "createdAt": 1}
        await ext.evaluate("(p) => chrome.storage.local.set({['pins:' + p.chatId]: [p]})", ghost)
        page = await ctx.new_page()
        await page.goto(record.CHAT_URL)
        await page.wait_for_selector("[data-claude-pins-action]", timeout=20000)
        await asyncio.sleep(1.5)
        sc = "document.querySelector('.thread') || document.scrollingElement"
        # read in the middle of the chat
        await page.locator(".msg-ai").nth(25).scroll_into_view_if_needed(); await asyncio.sleep(0.6)
        before = await page.evaluate("() => { const r = document.querySelectorAll('.msg-ai')[25].getBoundingClientRect(); return Math.round(r.top); }")
        x, y = await record.shadow_box(page, "bar-main")
        await page.mouse.click(x, y)
        await asyncio.sleep(13)
        after = await page.evaluate("() => { const r = document.querySelectorAll('.msg-ai')[25].getBoundingClientRect(); return Math.round(r.top); }")
        print(f"answer 26 was at y={before}, after the failed jump it's at y={after}")
        await ctx.close()
asyncio.run(main())
