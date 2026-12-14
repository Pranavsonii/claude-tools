// Pure logic: line up rendered assistant responses (DOM) with assistant messages from the API.

import { normalize } from '../shared/util';

const words = (text: string, n: number): string[] =>
  normalize(text)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(' ')
    .filter((w) => w.length > 1)
    .slice(0, n);

/** Loose check that rendered text (DOM) and Markdown (API) are the same response. */
export function textsMatch(domText: string, markdown: string): boolean {
  const dom = words(domText, 12);
  if (!dom.length) return false;
  const api = new Set(words(markdown, 60));
  if (!api.size) return false;
  const hits = dom.filter((w) => api.has(w)).length;
  return hits / dom.length >= 0.6;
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
