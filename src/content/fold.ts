// Collapse responses to a one-line summary, one at a time or all at once ("questions only").
// Collapsing is an attribute + a page stylesheet — no nodes are added inside claude.ai's
// messages, so React re-renders can't break it; the attribute is re-applied after each one.

import { ACCENT } from './overlay';

export const FOLD_PREFIX = 'fold:';
const ATTR = 'data-claude-pins-fold';
const TITLE_ATTR = 'data-claude-pins-fold-title';

/** Per chat. `open` / `closed` override the "all" default for single responses. */
export interface FoldState {
  all: boolean;
  open: string[];
  closed: string[];
}

export const emptyFold = (): FoldState => ({ all: false, open: [], closed: [] });

/** Is this response collapsed? The newest response stays open in "collapse all" mode. */
export function isFolded(s: FoldState, id: string, latest: boolean): boolean {
  if (s.closed.includes(id)) return true;
  if (s.open.includes(id)) return false;
  return s.all && !latest;
}

export function toggleOne(s: FoldState, id: string, latest: boolean): FoldState {
  const folded = isFolded(s, id, latest);
  const open = s.open.filter((x) => x !== id);
  const closed = s.closed.filter((x) => x !== id);
  // Only record an override when it differs from what "all" alone would give.
  const byDefault = s.all && !latest;
  if (folded && byDefault) open.push(id);
  if (!folded && !byDefault) closed.push(id);
  return { all: s.all, open, closed };
}

export const toggleAll = (s: FoldState): FoldState => ({ all: !s.all, open: [], closed: [] });

export function expand(s: FoldState, id: string, latest: boolean): FoldState {
  return isFolded(s, id, latest) ? toggleOne(s, id, latest) : s;
}

const PAGE_CSS = `
[${ATTR}] { cursor: pointer; }
[${ATTR}] > * { display: none !important; }
[${ATTR}]::before {
  content: "▸\\00a0\\00a0" attr(${TITLE_ATTR});
  display: block; padding: 8px 12px; margin: 2px 0;
  border: 1px dashed rgba(127,127,127,.4); border-radius: 10px;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  font-size: 15px; line-height: 1.4; opacity: .75;
}
[${ATTR}="pinned"]::before { border-left: 3px solid ${ACCENT}; }
[${ATTR}]:hover::before, [${ATTR}]:focus-visible::before { opacity: 1; border-color: ${ACCENT}; }
[${ATTR}]:focus-visible { outline: none; }
`;

let styleEl: HTMLStyleElement | null = null;
function ensureStyle(): void {
  if (styleEl?.isConnected) return;
  styleEl = document.createElement('style');
  styleEl.id = 'claude-pins-fold-style';
  styleEl.textContent = PAGE_CSS;
  (document.head ?? document.documentElement).append(styleEl);
}

export interface FoldTarget {
  el: Element;
  folded: boolean;
  title: string;
  pinned: boolean;
}

/** Apply collapsed state to the page. Returns true if anything changed (layout moved). */
export function applyFolds(targets: FoldTarget[]): boolean {
  ensureStyle();
  let changed = false;
  const keep = new Set<Element>();
  for (const t of targets) {
    if (!t.folded) continue;
    keep.add(t.el);
    const v = t.pinned ? 'pinned' : '';
    if (t.el.getAttribute(ATTR) !== v) {
      t.el.setAttribute(ATTR, v);
      changed = true;
    }
    if (t.el.getAttribute(TITLE_ATTR) !== t.title) t.el.setAttribute(TITLE_ATTR, t.title);
    if (t.el.getAttribute('role') !== 'button') {
      t.el.setAttribute('role', 'button');
      t.el.setAttribute('tabindex', '0');
      t.el.setAttribute('aria-expanded', 'false');
      t.el.setAttribute('aria-label', `Collapsed response: ${t.title}. Press Enter to expand.`);
    }
  }
  for (const el of document.querySelectorAll(`[${ATTR}]`)) {
    if (keep.has(el)) continue;
    for (const a of [ATTR, TITLE_ATTR, 'role', 'tabindex', 'aria-expanded', 'aria-label']) el.removeAttribute(a);
    changed = true;
  }
  return changed;
}

/** Clicking (or Enter / Space on) a collapsed response expands it. */
export function onFoldedActivate(handler: (el: Element) => void): void {
  const hit = (e: Event) => (e.target instanceof Element ? e.target.closest(`[${ATTR}]`) : null);
  document.addEventListener(
    'click',
    (e) => {
      const el = hit(e);
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      handler(el);
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const el = hit(e);
      if (!el || el !== e.target) return;
      e.preventDefault();
      handler(el);
    },
    true,
  );
}

export async function loadFold(chatId: string): Promise<FoldState> {
  const key = FOLD_PREFIX + chatId;
  const raw = (await chrome.storage.local.get(key))[key] as Partial<FoldState> | undefined;
  return {
    all: raw?.all === true,
    open: Array.isArray(raw?.open) ? raw.open : [],
    closed: Array.isArray(raw?.closed) ? raw.closed : [],
  };
}

export async function saveFold(chatId: string, s: FoldState): Promise<void> {
  const key = FOLD_PREFIX + chatId;
  if (!s.all && !s.open.length && !s.closed.length) await chrome.storage.local.remove(key);
  else await chrome.storage.local.set({ [key]: s });
}
