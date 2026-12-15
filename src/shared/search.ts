// Side panel search: every word must appear somewhere in the item (title, note, the whole
// answer, the chat's name), in any order and any case. When a word is only found deep in the
// answer, a short snippet around it is shown, so you can see why the pin matched.

export interface Part {
  text: string;
  hit: boolean;
}

export function searchTerms(q: string): string[] {
  return q.toLowerCase().split(/\s+/).filter(Boolean);
}

/** Every term appears somewhere in `fields` (joined). */
export function matchesAll(fields: (string | undefined)[], terms: string[]): boolean {
  if (!terms.length) return true;
  const hay = fields.filter(Boolean).join('\n').toLowerCase();
  return terms.every((t) => hay.includes(t));
}

/** Split `text` into plain and highlighted runs, one per occurrence of any term. */
export function highlight(text: string, terms: string[]): Part[] {
  if (!terms.length || !text) return [{ text, hit: false }];
  const lower = text.toLowerCase();
  const ranges: [number, number][] = [];
  for (const t of terms) {
    for (let i = lower.indexOf(t); i !== -1; i = lower.indexOf(t, i + t.length)) ranges.push([i, i + t.length]);
  }
  if (!ranges.length) return [{ text, hit: false }];
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  const parts: Part[] = [];
  let at = 0;
  for (const [s, e] of merged) {
    if (s > at) parts.push({ text: text.slice(at, s), hit: false });
    parts.push({ text: text.slice(s, e), hit: true });
    at = e;
  }
  if (at < text.length) parts.push({ text: text.slice(at), hit: false });
  return parts;
}

/**
 * A short piece of `full` around the first term that `shown` (what the card already shows)
 * doesn't contain. Null when everything that matched is already on the card.
 */
export function snippetFor(full: string, shown: string, terms: string[], before = 50, after = 110): Part[] | null {
  const seen = shown.toLowerCase();
  const lower = full.toLowerCase();
  let at = -1;
  for (const t of terms) {
    if (seen.includes(t)) continue;
    const i = lower.indexOf(t);
    if (i !== -1 && (at === -1 || i < at)) at = i;
  }
  if (at === -1) return null;
  let start = Math.max(0, at - before);
  let end = Math.min(full.length, at + after);
  // Don't cut words in half.
  if (start > 0) start = Math.max(full.lastIndexOf(' ', start) + 1, 0);
  if (end < full.length) {
    const sp = full.indexOf(' ', end);
    end = sp === -1 ? full.length : sp;
  }
  const text = `${start > 0 ? '…' : ''}${full.slice(start, end).replace(/\s+/g, ' ').trim()}${end < full.length ? '…' : ''}`;
  return highlight(text, terms);
}
