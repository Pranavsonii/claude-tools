import asyncio, sys, tempfile
sys.argv = [sys.argv[0], "C:/wamp64/www/claude-ext/dist", "out"]
import record, demo
demo.VIRTUAL = False  # indexes into every answer: draw them all
from playwright.async_api import async_playwright
# Put a code block (header with its own Copy button + <pre>) at the top of every response.
# variant 1: action row Copy keeps data-testid; variant 2: no testid anywhere (aria-label only).
INJECT = """
document.addEventListener('DOMContentLoaded', () => {
  const noTestId = location.hash === '#plain';
  document.querySelectorAll('.msg-ai .body').forEach(b => {
    const w = document.createElement('div');
    w.className = 'codewrap';
    w.innerHTML = '<div class="code-hdr"><span>python</span><button aria-label="Copy">c</button></div><pre><code>print(1)</code></pre>';
    b.prepend(w);
  });
  if (noTestId) document.querySelectorAll('[data-testid=action-bar-copy]').forEach(c => c.removeAttribute('data-testid'));
});
"""
CHECK = """() => [...document.querySelectorAll('.msg-ai')].map(m => ({
  inCode: m.querySelectorAll('.codewrap [data-claude-pins-action]').length,
  inRow: m.querySelectorAll('.actions [data-claude-pins-action]').length,
}))"""
async def main():
    async with async_playwright() as p:
        ctx = await p.chromium.launch_persistent_context(tempfile.mkdtemp(), executable_path=r"C:\\Users\\prana\\AppData\\Local\\ms-playwright\\chromium-1254\\chrome-win64\\chrome.exe",
            headless=True, viewport={"width": 1280, "height": 800},
            args=["--headless=new", "--disable-extensions-except=C:/wamp64/www/claude-ext/dist", "--load-extension=C:/wamp64/www/claude-ext/dist"])
        await ctx.route("https://claude.ai/**", record.route)
        await ctx.add_init_script(INJECT)
        await ctx.add_cookies([{"name": "lastActiveOrg", "value": demo.ORG, "url": "https://claude.ai"}])
        for variant in ("", "#plain"):
            page = await ctx.new_page()
            await page.goto(record.CHAT_URL + variant)
            await page.wait_for_selector("[data-claude-pins-action]", timeout=15000)
            await asyncio.sleep(1.5)
            print(variant or "testid", await page.evaluate(CHECK))
            if not variant: await page.screenshot(path="out/codetest.png")
            await page.close()
        await ctx.close()
asyncio.run(main())
