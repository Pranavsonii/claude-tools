# Chrome Web Store listing: Supertools for Claude

Everything to paste into the [Chrome Web Store developer dashboard](https://chrome.google.com/webstore/devconsole), field by field.
The upload zip is made with `npm run package` (see the end of this file).

---

## Package

Upload `release/supertools-for-claude-1.0.0.zip`.

## Store listing tab

**Name** (from the manifest): Supertools for Claude

**Summary** (from the manifest, 132 characters at most):

> Pin answers, turn them into todos, fold long chats and search everything you saved on claude.ai. Not made by Anthropic.

**Category:** Productivity → Tools

**Language:** English

**Description:**

```
Long Claude chats, easy to come back to.

Supertools for Claude adds the tools claude.ai is missing for long chats. It works inside claude.ai, keeps everything in your browser and needs no account.

PIN THE ANSWERS YOU'LL NEED AGAIN
• Pin any answer from its own toolbar, next to Copy, or press Alt+P (Mac: Ctrl+Shift+P).
• A pinned bar under the chat title takes you back in one click. Click again for the next pin.
• Markers on the scrollbar show where every pin is.
• Add your own note to a pin: "use this for the launch post".

TURN A PLAN INTO A TODO LIST
• One click turns an answer's lists, checklists and tables into todos.
• Review them first, then tick them off in the side panel. Each todo links back to the answer it came from.

FOLD A LONG CHAT DOWN TO YOUR QUESTIONS
• Fold every answer to a single line with Alt+C (Mac: Ctrl+Shift+C), and open only the one you want.
• Folding is remembered for each chat.

EVERYTHING IN ONE SIDE PANEL
• All your pins and todos, grouped by chat, with the chat you have open at the top.
• Search everything: pin titles, your notes, the whole text of every pinned answer, and chat names.
• Click a pin from another chat and it opens there, scrolled to the answer.
• Copy an answer as Markdown, rename pins, and clear finished todos.
• Back up every pin and todo to a file, and import it in another browser.
• See your usage limits at a glance (optional).

YOUR CHATS STAY WITH YOU
• Everything you save stays in your browser's own storage on this device.
• It only runs on claude.ai and only talks to claude.ai, with your own login.
• No analytics, no server, no account, and it loads no code from the internet.
• Switch any on-page piece off in settings.

Privacy policy: https://pranavsoni.dev/supertools/privacy/

Supertools for Claude is an independent extension by Pranav Soni. It isn't made, endorsed or supported by Anthropic. Claude is a trademark of Anthropic.
```

**Graphic assets** (made by `scripts/store-assets.py`, saved in `release/store/`):

| Field | File |
| --- | --- |
| Store icon, 128×128 | `public/icons/icon-128.png` |
| Screenshots, 1280×800 | `release/store/screenshot-1-pin.png` … `screenshot-4-panel.png` |
| Small promo tile, 440×280 | `release/store/promo-small.png` |

**Official URL:** none (it needs a site verified in Search Console; leave it empty).

**Homepage URL:** https://pranavsoni.dev/supertools

**Support URL:** https://pranavsoni.dev/supertools (or the GitHub issues page, if the repo is public)

**Mature content:** No

---

## Privacy tab

**Single purpose:**

> Supertools for Claude helps people keep track of long claude.ai chats: pin answers and jump back to them, turn answers into todos, fold a chat down to its questions, and find everything saved in a side panel. All of it works on claude.ai only.

**Permission justifications:**

| Permission | Justification |
| --- | --- |
| `storage` | Saves the user's pins, todos, notes, folded answers and settings in chrome.storage.local, on their device only. |
| `unlimitedStorage` | Pins keep the full text of an answer so it can be searched and copied. Long answers and many pins can pass the default 10 MB limit; this keeps saving from failing. |
| `sidePanel` | Shows all pins and todos, search, backup and settings in Chrome's side panel, next to the chat. |
| Host permission `https://claude.ai/*` | The extension only works on claude.ai. It adds pin, todo and fold buttons to the chat page, reads the chat the user has open to show and jump to pinned answers, and reads usage limits for the optional usage pill. It makes requests only to claude.ai, with the user's existing login. |

**Remote code:** No, I am not using remote code. (All JavaScript ships in the package; there are no remote scripts, eval or Wasm downloads.)

**Data usage.** Tick:

- [x] **Website content**: the text of claude.ai answers the user pins or turns into todos, and chat titles. Stored only in the user's own browser; never sent anywhere.

Leave every other category unticked (no personally identifiable info, health, financial, authentication, personal communications, location, web history or user activity is collected).

Tick all three certifications:

- [x] I do not sell or transfer user data to third parties, outside of the approved use cases
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** https://pranavsoni.dev/supertools/privacy/

---

## Distribution tab

- **Visibility:** Public (or Unlisted for a quiet first week: only people with the link can install it).
- **Regions:** All regions.

## Test instructions (if the dashboard asks)

> The extension works on https://claude.ai and needs a claude.ai account; a free account is enough. Open any chat with a few answers, then: hover an answer and click the pin icon next to Copy; click the pinned bar under the chat title to jump back; click the checklist icon on an answer with a list to make todos; click the fold button in the pill above the reply box (or press Alt+C); open the side panel from the toolbar icon.

Do not put a real login in this field.

---

## Before you submit

1. Run `npm run package`. It type-checks, runs the tests, builds, and writes the zip to `release/`.
2. Load `dist/` unpacked once more and click through pin, jump, todos, fold, notes, search, export and import on real claude.ai.
3. Publish the showcase and privacy pages (`portfolio/supertools/`) so the privacy URL works before review.
4. After approval, put the store link on the showcase page's "Ask for early access" button and change "In testing" to "Available".

## Releasing an update later

1. Raise `version` in `public/manifest.json` and `package.json` (for example 1.0.1).
2. Run `npm run package`.
3. In the dashboard: Package → Upload new package → Submit for review.
