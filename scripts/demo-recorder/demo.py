"""Demo chat content + a page that looks like a plain chat UI, laid out the way claude.ai is
(Dec 2026), with the hooks the extension reads:

- one row per message in a list (`[data-rocksteady-sizer]`), each drawn row carrying its
  position (`data-index`) and its message id (`data-of`);
- only rows near the screen are drawn; the rest are blank spacers of the same height;
- the newest answer has its action row (Copy, 👍, 👎); older answers only a stand-in
  (`[data-testid=message-actions][data-deferred]`) until the pointer comes over it.

Set VIRTUAL = False to draw every row (the check scripts that index into all answers do).
"""

import html
import json
import re

ORG = "11111111-2222-4333-8444-555555555555"
CHAT = "c0ffee00-1111-4222-8333-444455556666"
ROOT = "00000000-0000-4000-8000-000000000000"
TITLE = "Launch plan for Brewlog"
VIRTUAL = True

TURNS = [
    (
        "I'm launching my side project Brewlog, a coffee journal app, in three weeks. Where do I start?",
        """Three weeks is enough if you protect the basics first. Start with the things that are slow to fix later: your landing page, your waitlist and your feedback loop.

## This week

1. Write a one-line pitch and test it on five coffee friends
2. Put up a landing page with a waitlist form
3. Record a 30-second demo of logging a brew
4. Set up an email for early testers

## Next week

- Invite 20 testers from the waitlist
- Fix the three most common complaints
- Draft the launch post""",
    ),
    (
        "Which launch channels should I focus on?",
        """Pick two channels and do them well. For a hobby app, communities beat ads.

| Channel | Why it fits Brewlog | Effort |
|---|---|---|
| r/Coffee and r/espresso | People already share their brews there | Low |
| Product Hunt | One day of attention, good for early users | Medium |
| Instagram reels | Latte art and pour-overs travel well | Medium |
| Local cafés | Posters and QR codes near the grinder | Low |

Start with Reddit and Product Hunt. Instagram can wait until you have real user brews to show.""",
    ),
    (
        "Draft a few Product Hunt tagline options.",
        """Here are five, from plain to playful:

- Brewlog: a coffee journal that remembers your best cup
- Log every brew, repeat the great ones
- Your grind size, ratio and notes, in one tap
- The notebook your pour-over deserves
- Stop guessing why yesterday's coffee was better

The second one is the clearest. Use the last one as your first comment.""",
    ),
    (
        "What should I watch in the first week after launch?",
        """Keep it to a handful of numbers you can act on:

- **Signups per day**, to see which channel actually works
- **Brews logged in the first 48 hours**, the best sign someone gets it
- **Day-7 return rate**, which tells you if the habit sticks
- **Top three feature requests**, straight from your feedback email

Check them once a day, not every hour. Write down one change you'll make each evening.""",
    ),
    (
        "Give me a short pre-launch checklist.",
        """Here's what to tick off before launch day:

## Pre-launch checklist

1. Test signup on a slow phone connection
2. Prepare five screenshots and the demo video
3. Schedule the Product Hunt post for 12:01 am PT
4. Write replies for the ten most likely questions
5. Ask three testers to post honest first comments

Sleep the night before. Launch day is long.""",
    ),
]


def inline(text: str) -> str:
    t = html.escape(text)
    return re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)


def md_to_html(md: str) -> str:
    out, lines, i = [], md.split("\n"), 0
    while i < len(lines):
        line = lines[i]
        if not line.strip():
            i += 1
            continue
        if line.startswith("## "):
            out.append(f"<h2>{inline(line[3:])}</h2>")
            i += 1
        elif line.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].startswith("|"):
                rows.append(lines[i])
                i += 1
            cells = lambda r: [c.strip() for c in r.strip().strip("|").split("|")]
            head, body = cells(rows[0]), [cells(r) for r in rows[2:]]
            out.append(
                "<table><thead><tr>" + "".join(f"<th>{inline(c)}</th>" for c in head) + "</tr></thead><tbody>"
                + "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>" for r in body)
                + "</tbody></table>"
            )
        elif re.match(r"^\d+\. ", line) or line.startswith("- "):
            tag = "ol" if line[0].isdigit() else "ul"
            items = []
            while i < len(lines) and (re.match(r"^\d+\. ", lines[i]) or lines[i].startswith("- ")):
                items.append(re.sub(r"^(\d+\. |- )", "", lines[i]))
                i += 1
            out.append(f"<{tag}>" + "".join(f"<li>{inline(x)}</li>" for x in items) + f"</{tag}>")
        else:
            out.append(f"<p>{inline(line)}</p>")
            i += 1
    return "\n".join(out)


def uid(n: int) -> str:
    return f"aaaaaaaa-0000-4000-8000-{n:012d}"


def answer_id(i: int) -> str:
    """Message id of answer i (0-based); messages alternate question, answer."""
    return uid(2 * i + 2)


def conversation() -> dict:
    msgs, parent, n = [], ROOT, 0
    for q, a in TURNS:
        for sender, text in (("human", q), ("assistant", a)):
            u = uid(n + 1)
            msgs.append({
                "uuid": u, "parent_message_uuid": parent, "index": n, "sender": sender,
                "text": "", "content": [{"type": "text", "text": text}],
                "created_at": "2026-12-14T10:00:00Z",
            })
            parent, n = u, n + 1
    return {
        "uuid": CHAT, "name": TITLE, "model": "claude-opus-5-5",
        "current_leaf_message_uuid": parent, "chat_messages": msgs,
    }


USAGE = {
    "five_hour": {"utilization": 34, "resets_at": "2026-12-14T15:00:00Z"},
    "seven_day": {"utilization": 58, "resets_at": "2026-12-18T09:00:00Z"},
}

ICON = {
    "copy": '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
    "up": '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 11v9H4v-9zM7 11l4-7a2 2 0 0 1 3 2l-1 4h6a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 1H7"/></svg>',
    "down": '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" style="transform:scaleY(-1)"><path d="M7 11v9H4v-9zM7 11l4-7a2 2 0 0 1 3 2l-1 4h6a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 1H7"/></svg>',
}


def page_html() -> str:
    actions = (
        '<div class="actions" data-testid="message-actions">'
        + f'<button class="act" data-testid="action-bar-copy" aria-label="Copy">{ICON["copy"]}</button>'
        + f'<button class="act" aria-label="Good response">{ICON["up"]}</button>'
        + f'<button class="act" aria-label="Bad response">{ICON["down"]}</button>'
        + "</div>"
    )
    stand_in = (
        '<div class="actions" data-testid="message-actions" data-deferred="">'
        '<button class="standin" aria-label="Show message actions"></button></div>'
    )
    rows, n = [], len(TURNS) * 2
    for t, (q, a) in enumerate(TURNS):
        for k, sender in ((2 * t, "human"), (2 * t + 1, "assistant")):
            head = (
                f'<div class="shell-turn" data-testid="transcript-row" data-index="{k}">'
                f'<article data-transcript-row="true" data-of="{uid(k + 1)}" data-message-position="{k + 1}" data-message-count="{n}">'
            )
            if sender == "human":
                inner = f'<div class="msg-user" data-testid="user-message"><div class="bubble">{html.escape(q)}</div></div>'
            else:
                newest = t == len(TURNS) - 1
                inner = (
                    '<div class="msg-ai" data-testid="assistant-message" data-is-streaming="false">'
                    f'<div class="body">{md_to_html(a)}</div>{actions if newest else stand_in}</div>'
                )
            rows.append(head + inner + "</article></div>")
    conv_url = f"/api/organizations/{ORG}/chat_conversations/{CHAT}?tree=True&rendering_mode=messages&render_all_tools=true"
    return f"""<!doctype html><html><head><meta charset="utf-8"><title>{TITLE}</title>
<style>
* {{ box-sizing: border-box; }}
html, body {{ margin: 0; height: 100%; }}
body {{ font: 16px/1.6 "Segoe UI", system-ui, sans-serif; color: #2b2a27; background: #f7f6f2; display: grid; grid-template-columns: 220px 1fr; }}
aside {{ background: #efede6; border-right: 1px solid #e2dfd6; padding: 18px 14px; font-size: 14px; color: #55534c; }}
aside .logo {{ font-weight: 700; font-size: 17px; color: #2b2a27; margin-bottom: 22px; }}
aside .item {{ padding: 7px 10px; border-radius: 8px; margin: 2px 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }}
aside .item.on {{ background: #e3e0d6; color: #2b2a27; }}
aside .muted {{ font-size: 12px; color: #8b887e; margin: 18px 10px 6px; }}
.col {{ position: relative; display: flex; flex-direction: column; height: 100vh; min-width: 0; }}
header {{ position: sticky; top: 0; z-index: 5; height: 56px; display: flex; align-items: center; padding: 0 24px; background: rgba(247,246,242,.92); backdrop-filter: blur(8px); border-bottom: 1px solid #e7e4db; font-weight: 600; }}
.scroll {{ flex: 1; overflow-y: auto; }}
.thread {{ max-width: 720px; margin: 0 auto; padding: 24px 24px 170px; }}
[data-rocksteady-sizer] {{ position: relative; }}
.shell-turn {{ display: flow-root; }}
.msg-user {{ display: flex; justify-content: flex-end; margin: 26px 0 14px; }}
.bubble {{ background: #e9e6dc; padding: 10px 16px; border-radius: 16px; max-width: 78%; }}
.msg-ai {{ margin: 0 0 8px; }}
.msg-ai h2 {{ font-size: 17px; margin: 18px 0 6px; }}
.msg-ai p {{ margin: 8px 0; }}
.msg-ai ol, .msg-ai ul {{ margin: 6px 0; padding-left: 24px; }}
.msg-ai li {{ margin: 3px 0; }}
table {{ border-collapse: collapse; margin: 10px 0; font-size: 14.5px; width: 100%; }}
th, td {{ text-align: left; padding: 7px 10px; border-bottom: 1px solid #e2dfd6; }}
th {{ font-weight: 600; }}
.actions {{ display: flex; gap: 2px; margin-top: 6px; min-height: 30px; color: #77746b; }}
.standin {{ width: 1px; height: 30px; margin: 0; padding: 0; border: 0; background: transparent; pointer-events: none; }}
.act {{ width: 30px; height: 30px; display: flex; align-items: center; justify-content: center; border: 0; border-radius: 7px; background: none; color: inherit; cursor: pointer; }}
.act:hover {{ background: #ebe8df; }}
.composer-wrap {{ position: absolute; left: 0; right: 0; bottom: 0; padding: 28px 24px 18px; display: flex; justify-content: center; pointer-events: none; background: linear-gradient(rgba(247,246,242,0), #f7f6f2 40%); }}
.composer {{ pointer-events: auto; width: 100%; max-width: 720px; background: #fff; border: 1px solid #dcd9cf; border-radius: 18px; padding: 14px 16px 44px; box-shadow: 0 4px 18px rgba(0,0,0,.05); }}
.ProseMirror {{ outline: none; color: #9a978d; min-height: 24px; }}
</style></head><body>
<aside><div class="logo">Chat</div>
<div class="item">New chat</div><div class="muted">Recents</div>
<div class="item on">{TITLE}</div><div class="item">Portfolio redesign ideas</div><div class="item">Postgres indexing questions</div><div class="item">Weekend trip to Udaipur</div></aside>
<div class="col"><header>{TITLE}</header>
<div class="scroll"><div class="thread" data-testid="transcript-list" data-turns="true"><div data-rocksteady-sizer=""></div></div></div>
<div class="composer-wrap"><div class="composer"><div class="ProseMirror" contenteditable="true">Reply…</div></div></div></div>
<script>
(() => {{
  const ROWS = {json.dumps(rows)};
  const ACTIONS = {json.dumps(actions)};
  const VIRTUAL = {json.dumps(VIRTUAL)};
  const BUFFER = 120;  // px drawn above and below the screen (small, so short demos still have undrawn rows)
  const sizer = document.querySelector('[data-rocksteady-sizer]');
  const scroller = document.querySelector('.scroll');
  const make = (h) => {{ const t = document.createElement('template'); t.innerHTML = h; return t.content.firstElementChild; }};
  const spacer = (h) => {{ const d = document.createElement('div'); d.style.height = h + 'px'; return d; }};

  // Draw everything once to learn each row's height, like the real list measures rows.
  sizer.innerHTML = ROWS.join('');
  const heights = [...sizer.children].map((c) => c.offsetHeight);
  const drawn = ROWS.map(() => true);

  function update() {{
    if (!VIRTUAL) return;
    const origin = sizer.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    const top = scroller.scrollTop - BUFFER, bottom = scroller.scrollTop + scroller.clientHeight + BUFFER;
    let y = origin;
    for (let i = 0; i < ROWS.length; i++) {{
      const child = sizer.children[i];
      if (drawn[i]) heights[i] = child.offsetHeight;  // folding changes heights: keep them current
      const near = (y + heights[i] > top && y < bottom) || i === ROWS.length - 1;  // the tail stays drawn
      if (near && !drawn[i]) {{ child.replaceWith(make(ROWS[i])); drawn[i] = true; }}
      else if (!near && drawn[i]) {{ child.replaceWith(spacer(heights[i])); drawn[i] = false; }}
      y += heights[i];
    }}
  }}
  let raf = 0;
  scroller.addEventListener('scroll', () => {{ cancelAnimationFrame(raf); raf = requestAnimationFrame(update); }}, {{ passive: true }});
  addEventListener('resize', update);
  update();

  // The pointer coming over a stand-in draws the real action row (claude.ai does the same).
  document.addEventListener('pointerover', (e) => {{
    const standIn = e.target instanceof Element && e.target.closest('[data-testid="message-actions"][data-deferred]');
    if (standIn) standIn.replaceWith(make(ACTIONS));
  }});
}})();
fetch({json.dumps(conv_url)}).catch(()=>{{}});
</script>
</body></html>"""
