"""Side panel scene: the extension's real panel page with seeded pins and todos."""
import asyncio
import json
import time

import demo

OTHER1 = "b0b0b0b0-1111-4222-8333-000000000001"
OTHER2 = "b0b0b0b0-1111-4222-8333-000000000002"


def seed():
    now = int(time.time() * 1000)
    day = 86_400_000

    def pin(chat, title, idx, excerpt, n, ago):
        return {"id": demo.uid(n), "chatId": chat, "chatTitle": "", "messageIndex": idx, "textHash": f"h{n}", "title": title,
                "excerpt": excerpt, "mode": "api", "createdAt": now - ago}

    def todo(chat, text, n, done=False, note=None, src="Three weeks is enough if you protect the basics first."):
        t = {"id": f"t{n}", "chatId": chat, "chatTitle": "", "text": text, "done": done, "createdAt": now - 1000 * (50 - n),
             "source": {"id": demo.uid(2), "mode": "api", "textHash": "h", "text": src, "title": src}}
        if note:
            t["note"] = note
        return t

    return {
        f"pins:{demo.CHAT}": [
            pin(demo.CHAT, "Pick two channels and do them well. For a hobby app…", 3,
                "Pick two channels and do them well. For a hobby app, communities beat ads. Channel · Why it fits Brewlog · Effort", 4, 3 * 3600_000),
            pin(demo.CHAT, "Here's what to tick off before launch day", 9,
                "Here's what to tick off before launch day: Pre-launch checklist 1. Test signup on a slow phone connection…", 10, 3600_000),
        ],
        f"pins:{OTHER1}": [
            pin(OTHER1, "Hero section: lead with one project, not a skills grid", 1, "Lead with your strongest project and a single sentence on what you do…", 21, 2 * day),
            pin(OTHER1, "Case study template", 5, "Problem, constraints, what you built, what changed. Keep each under 400 words…", 22, 2 * day),
        ],
        f"pins:{OTHER2}": [
            pin(OTHER2, "Composite index order for (user_id, created_at)", 3, "Put the equality column first, then the range column…", 31, 5 * day),
        ],
        f"todos:{demo.CHAT}": [
            todo(demo.CHAT, "Write a one-line pitch and test it on five coffee friends", 1),
            todo(demo.CHAT, "Put up a landing page with a waitlist form", 2, done=True),
            todo(demo.CHAT, "Record a 30-second demo of logging a brew", 3),
            todo(demo.CHAT, "Invite 20 testers from the waitlist", 4),
            todo(demo.CHAT, "r/Coffee and r/espresso", 5, note="People already share their brews there · Low",
                 src="Pick two channels and do them well."),
        ],
        f"todos:{OTHER1}": [
            todo(OTHER1, "Rewrite the hero around one flagship project", 11, src="Lead with your strongest project"),
            todo(OTHER1, "Add two case studies with real numbers", 12, src="Lead with your strongest project"),
        ],
        "chats": {
            demo.CHAT: {"chatId": demo.CHAT, "title": demo.TITLE, "updatedAt": now},
            OTHER1: {"chatId": OTHER1, "title": "Portfolio redesign ideas", "updatedAt": now - 2 * day},
            OTHER2: {"chatId": OTHER2, "title": "Postgres indexing questions", "updatedAt": now - 5 * day},
        },
    }


FAKE_TAB = """
(() => {
  if (!globalThis.chrome?.tabs) return;
  const url = %s;
  chrome.tabs.query = async () => [{ id: 424242, url, active: true }];
  const send = chrome.tabs.sendMessage.bind(chrome.tabs);
  chrome.tabs.sendMessage = async (id, msg) => (id === 424242 ? ({ type: 'pin-status', chatId: null, statuses: {} }) : send(id, msg));
})();
""" % json.dumps(f"https://claude.ai/chat/{demo.CHAT}")


async def scene_panel(ctx, ext_id, out, Recorder, click, glide, shadow_box):
    page = await ctx.new_page()
    await page.set_viewport_size({"width": 400, "height": 720})
    await page.add_init_script(FAKE_TAB)
    await page.goto(f"chrome-extension://{ext_id}/sidepanel/index.html")
    await page.evaluate("(d) => chrome.storage.local.clear().then(() => chrome.storage.local.set(d))", seed())
    await page.reload()
    await page.wait_for_selector("details.group")
    await asyncio.sleep(0.8)
    await page.mouse.move(300, 600)

    async def at(sel, nth=0, dx=0):
        b = await page.locator(sel).nth(nth).bounding_box()
        return (b["x"] + b["width"] / 2 + dx, b["y"] + b["height"] / 2)

    rec = Recorder(page)
    await rec.start()
    await asyncio.sleep(0.8)
    await click(page, await at("details.group:not(.current) > summary", 0, -60))  # open Portfolio redesign ideas
    await asyncio.sleep(1.4)
    await click(page, await at("#tab-todos"))
    await asyncio.sleep(1.2)
    await click(page, await at("li.todo input[type=checkbox]", 0))  # tick the first open todo
    await asyncio.sleep(1.6)
    await glide(page, await at("li.todo .tsrc", 0))
    await asyncio.sleep(1.0)
    await click(page, await at("#tab-settings"))
    await asyncio.sleep(1.8)
    await click(page, await at("#tab-pins"))
    await asyncio.sleep(1.2)
    await rec.stop("side-panel.gif", 400)
    await page.close()
