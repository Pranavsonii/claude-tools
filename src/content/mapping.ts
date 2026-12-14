// Pure logic: line up rendered assistant responses (DOM) with assistant messages from the API.

import { DOM } from '../selectors';
import { markdownToPlain, normalize } from '../shared/util';

const words = (text: string, n: number): string[] =>
  normalize(text)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(' ')
    .filter((w) => w.length > 1)
    .slice(0, n);

const bigrams = (ws: string[]): string[] => ws.slice(1).map((w, i) => `${ws[i]} ${w}`);

/** Remove screen-reader-only prefixes claude.ai adds to a response's rendered text. */
export function cleanDomText(text: string): string {
  let t = text;
  for (const re of DOM.hiddenPrefixes) t = t.replace(re, '');
  return t;
}

/**
 * Loose check that rendered text (DOM) and Markdown (API) are the same response.
 *
 * The rendered text can carry extra text *before* the answer — a thinking summary, tool-use
 * notes, hidden labels — so instead of comparing the two starts, look for the answer's
 * opening word pairs anywhere in the first ~250 rendered words.
 */
export function textsMatch(domText: string, markdown: string): boolean {
  const head = words(markdownToPlain(markdown), 14);
  if (!head.length) return false;
  const dom = words(cleanDomText(domText), 250);
  if (head.length < 3) {
    // Very short answer: require it to appear as a phrase.
    return ` ${dom.join(' ')} `.includes(` ${head.join(' ')} `);
  }
  const domPairs = new Set(bigrams(dom));
  const pairs = bigrams(head);
  const hits = pairs.filter((p) => domPairs.has(p)).length;
  return hits / pairs.length >= 0.6;
}

/**
 * For each DOM response, the index of its API message, or null when it can't be matched.
 * - Same count → line up by position (the common case: whole chat rendered).
 * - Otherwise (older messages not loaded, or data is stale) → greedy in-order text match.
 */
export function mapDomToApi(domTexts: string[], apiTexts: string[]): (number | null)[] {
  if (domTexts.length === apiTexts.length) return domTexts.map((_, i) => i);

  const out: (number | null)[] = [];
  let ptr = 0;
  for (const dom of domTexts) {
    let found: number | null = null;
    for (let j = ptr; j < apiTexts.length; j++) {
      if (textsMatch(dom, apiTexts[j])) {
        found = j;
        break;
      }
    }
    out.push(found);
    if (found !== null) ptr = found + 1;
  }
  return out;
}
