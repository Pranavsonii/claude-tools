// A pin button inside each response's own action row (next to Copy / 👍 / 👎), styled like its
// neighbours. React owns that row and may re-render it, so buttons are re-added whenever the
// page changes (sync runs from the content script's mutation handler).

import { DOM } from '../selectors';
import { ACCENT } from './overlay';

const ATTR = 'data-claude-pins-action';
/** Which response each injected button pins (rows can be reused by React). */
const ownerOf = new WeakMap<Element, Element>();

const ICON = (filled: boolean) => `
<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" style="display:block">
  <path d="M15 3l6 6-3 1-4 4 1 5-2 2-4-4-5 5-1-1 5-5-4-4 2-2 5 1 4-4z"
    fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
</svg>`;

/**
 * The Copy button that belongs to this response: inside it, or in a container just around it
 * that holds no other response (claude.ai sometimes renders the row as a sibling).
 */
function copyButtonFor(el: Element, responseSelector: string): HTMLElement | null {
  const sel = DOM.actionCopyButton.join(',');
  let scope: Element | null = el;
  for (let depth = 0; scope && depth < 4; depth++, scope = scope.parentElement) {
    if (depth > 0 && scope.querySelectorAll(responseSelector).length > 1) break;
    for (const c of scope.querySelectorAll<HTMLElement>(sel)) {
      const owner = c.closest(responseSelector);
      if (owner === el || (!owner && el.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING)) return c;
    }
  }
  return null;
}

export interface ActionTarget {
  el: Element;
  pinned: boolean;
}

/** Add / update / remove pin buttons. Returns the responses that got one. */
export function syncActionButtons(
  targets: ActionTarget[] | null,
  responseSelector: string,
  onToggle: (el: Element) => void,
): Set<Element> {
  const placed = new Set<Element>();
  if (!targets) {
    document.querySelectorAll(`[${ATTR}]`).forEach((b) => b.remove());
    return placed;
  }
  for (const { el, pinned } of targets) {
    const copy = copyButtonFor(el, responseSelector);
    if (!copy) continue;
    // If each action is wrapped (e.g. for a tooltip), the row is further up.
    let item: Element = copy;
    for (let i = 0; i < 3 && item.parentElement && item.parentElement.children.length < 2; i++) item = item.parentElement;
    const row = item.parentElement;
    if (!row) continue;

    let btn = row.querySelector<HTMLButtonElement>(`:scope > [${ATTR}]`);
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute(ATTR, '');
      // Borrow the Copy button's classes so size, hover and colours match the row.
      btn.className = copy.className;
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const owner = ownerOf.get(e.currentTarget as Element);
        if (owner) onToggle(owner);
      });
      // After the last action in the row (before the timestamp text).
      const actions = Array.from(row.children).filter((c) => c.matches('button') || c.querySelector('button'));
      (actions[actions.length - 1] ?? item).after(btn);
    }
    ownerOf.set(btn, el);

    const state = pinned ? 'on' : 'off';
    if (btn.dataset.state !== state) {
      btn.dataset.state = state;
      btn.innerHTML = ICON(pinned);
      btn.style.color = pinned ? ACCENT : '';
      const label = pinned ? 'Unpin response (Alt+P)' : 'Pin response (Alt+P)';
      btn.title = label;
      btn.setAttribute('aria-label', label);
      btn.setAttribute('aria-pressed', String(pinned));
    }
    placed.add(el);
  }
  return placed;
}
