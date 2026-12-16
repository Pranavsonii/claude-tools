import asyncio, sys, tempfile
sys.argv = [sys.argv[0], "C:/wamp64/www/claude-ext/dist", "out"]
import record, demo
demo.VIRTUAL = False  # indexes into every answer: draw them all
from playwright.async_api import async_playwright
D = "C:/wamp64/www/claude-ext/dist"
async def main():
    async with async_playwright() as p:
        ctx = await p.chromium.launch_persistent_context(tempfile.mkdtemp(), executable_path=r"C:\Users\prana\AppData\Local\ms-playwright\chromium-1254\chrome-win64\chrome.exe",
            headless=True, viewport={"width": 1280, "height": 800}, args=["--headless=new", f"--disable-extensions-except={D}", f"--load-extension={D}"])
        await ctx.route("https://claude.ai/**", record.route)
        await ctx.add_cookies([{"name": "lastActiveOrg", "value": demo.ORG, "url": "https://claude.ai"}])
        page = await ctx.new_page()
        await page.goto(record.CHAT_URL)
        await page.wait_for_selector("[data-claude-pins-action]", timeout=15000)
        await asyncio.sleep(1)
        for i in (0, 2):
            await page.locator('[data-claude-pins-action="pin"]').nth(i).click(); await asyncio.sleep(0.6)
        x, y = await record.shadow_box(page, "bar-list"); await page.mouse.click(x, y); await asyncio.sleep(0.4)
        print("rows before:", len([1 for k in range(5) if await record.shadow_box(page, "row", k)]))
        rx, ry = await record.shadow_box(page, "row", 0); await page.mouse.move(rx, ry); await asyncio.sleep(0.3)
        await page.screenshot(path="out/unpin-before.png", clip={"x": 300, "y": 0, "width": 980, "height": 260})
        ux, uy = await record.shadow_box(page, "unpin", 0); await page.mouse.click(ux, uy); await asyncio.sleep(0.8)
        print("rows after:", len([1 for k in range(5) if await record.shadow_box(page, "row", k)]))
        print("pinned on page:", await page.locator('[data-claude-pins="pinned"]').count())
        await page.screenshot(path="out/unpin-after.png", clip={"x": 300, "y": 0, "width": 980, "height": 260})
        await ctx.close()
asyncio.run(main())
