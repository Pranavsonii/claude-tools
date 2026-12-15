import asyncio, tempfile
from playwright.async_api import async_playwright
import panel
EXE = r"C:\Users\prana\AppData\Local\ms-playwright\chromium-1254\chrome-win64\chrome.exe"
D = "C:/wamp64/www/claude-ext/dist"
COUNT = "() => chrome.storage.local.get(null).then(a => Object.entries(a).reduce((c,[k,v]) => (k.startsWith('pins:') ? c.p += v.length : k.startsWith('todos:') ? c.t += v.length : 0, c), {p:0,t:0}))"
async def main():
    async with async_playwright() as p:
        ctx = await p.chromium.launch_persistent_context(tempfile.mkdtemp(), executable_path=EXE, headless=True, accept_downloads=True,
            viewport={"width": 400, "height": 720}, args=["--headless=new", f"--disable-extensions-except={D}", f"--load-extension={D}"])
        sw = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event("serviceworker")
        page = await ctx.new_page()
        await page.add_init_script(panel.FAKE_TAB)
        await page.goto(f"chrome-extension://{sw.url.split('/')[2]}/sidepanel/index.html")
        await page.evaluate("(d) => chrome.storage.local.clear().then(() => chrome.storage.local.set(d))", panel.seed())
        await page.reload(); await page.wait_for_selector("details.group")
        print("seeded:", await page.evaluate(COUNT))
        await page.click("#tab-settings")
        async with page.expect_download() as dl:
            await page.click("text=Export")
        d = await dl.value
        path = f"out/{d.suggested_filename}"; await d.save_as(path)
        print("file:", d.suggested_filename, "|", await page.text_content("#status"))
        await page.screenshot(path="out/backup-settings.png")
        # wipe one chat's pins and all todos, tick a todo locally... then import
        await page.evaluate("() => chrome.storage.local.get(null).then(a => chrome.storage.local.remove(Object.keys(a).filter(k => k.startsWith('todos:') || k === Object.keys(a).find(x => x.startsWith('pins:')))))")
        print("after wipe:", await page.evaluate(COUNT))
        await page.set_input_files("input[type=file]", path); await asyncio.sleep(0.6)
        print("import 1:", await page.text_content("#status"), await page.evaluate(COUNT))
        await page.set_input_files("input[type=file]", path); await asyncio.sleep(0.6)
        print("import 2:", await page.text_content("#status"))
        open("out/bad.json","w").write('{"hello":1}')
        await page.set_input_files("input[type=file]", "out/bad.json"); await asyncio.sleep(0.4)
        print("bad file:", await page.text_content("#status"))
        await page.click("#tab-settings"); await page.wait_for_selector("details.group")
        print("groups in Pins tab:", await page.locator("details.group").count())
        await ctx.close()
asyncio.run(main())
