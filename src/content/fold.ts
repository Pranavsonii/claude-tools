// Collapse responses to a one-line summary, one at a time or all at once ("questions only").
// Collapsing is an attribute + a page stylesheet — no nodes are added inside claude.ai's
// messages, so React re-renders can't break it; the attribute is re-applied after each one.

import { ACCENT, type Overlay } from './overlay';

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
/* The pin highlight already marks open responses; collapsed ones use the summary's own edge. */
[${ATTR}][data-claude-pins="pinned"] { box-shadow: none !important; }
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

const HANDLE_CSS = `
.fhandle {
  position: fixed; width: 24px; height: 24px; display: none; align-items: center; justify-content: center;
  padding: 0; border: 1px solid transparent; border-radius: 7px; background: var(--bg); color: var(--muted);
  cursor: pointer; pointer-events: auto; opacity: .55; transition: opacity .12s ease;
}
.fhandle.show { display: flex; }
.fhandle:hover, .fhandle:focus-visible { opacity: 1; color: ${ACCENT}; border-color: var(--border); outline: none; }
`;

const HANDLE_ICON = `<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor"
  stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>`;

/**
 * A ▾ handle at the top-left of each open response, in the left gutter. It sticks to the top
 * of the visible area while a long response scrolls past, so you can collapse from anywhere.
 */
export class FoldHandles {
  private pool: HTMLButtonElement[] = [];
  private els: Element[] = [];
  private onClick: (el: Element) => void = () => undefined;
  private topLimit: () => number = () => 0;

  constructor(private overlay: Overlay) {
    overlay.mount(HANDLE_CSS);
    overlay.onLayout(() => this.layout());
  }

  /** `els`: open responses that can be collapsed. `topLimit`: y below the header / pinned bar. */
  set(els: Element[], onClick: (el: Element) => void, topLimit: () => number): void {
    this.els = els;
    this.onClick = onClick;
    this.topLimit = topLimit;
    this.overlay.requestLayout();
  }

  private button(i: number): HTMLButtonElement {
    let b = this.pool[i];
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'fhandle';
      b.innerHTML = HANDLE_ICON;
      b.title = 'Collapse response';
      b.setAttribute('aria-label', 'Collapse response');
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const owner = this.owner.get(b!);
        if (owner) this.onClick(owner);
      });
      this.overlay.mount('', b);
      this.pool[i] = b;
    }
    return b;
  }

  private owner = new WeakMap<Element, Element>();

  private layout(): void {
    const minTop = this.topLimit();
    let n = 0;
    for (const el of this.els) {
      const r = el.getBoundingClientRect();
      if (!r.height || r.bottom < minTop + 32 || r.top > innerHeight - 40) continue;
      const left = r.left - 32;
      if (left < 0) continue;
      const b = this.button(n++);
      this.owner.set(b, el);
      // Sticky: follows the top of the response, but stays on screen until its end scrolls by.
      const top = Math.min(Math.max(r.top + 2, minTop + 4), r.bottom - 28);
      b.style.top = `${top}px`;
      b.style.left = `${left}px`;
      b.classList.add('show');
      if (n >= 12) break;
    }
    for (let i = n; i < this.pool.length; i++) this.pool[i].classList.remove('show');
  }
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
