// Pull action items out of a response's Markdown — no AI, just structure:
// list items, checkboxes and table rows. Items under an "action-like" heading
// ("Next steps", "Is hafte se shuru kijiye:", "Action items" …) are pre-selected;
// if no heading looks like that, everything is pre-selected. The user reviews before saving.

import { markdownToPlain } from './util';

export interface ActionItem {
  text: string;
  /** Extra cells from a table row, e.g. "8-10 hrs". */
  note?: string;
  /** Nesting level of the list item (0 = top level). */
  depth: number;
  /** Pre-ticked in the review card. */
  suggested: boolean;
}

/** Headings that introduce things to do (English + common Hinglish). */
export const ACTION_HEADING =
  /\b(next steps?|action items?|actions?|to-?dos?|checklist|steps?|plan|tasks?|start(?:ing)?|this week|today|shuru|karna|karni|karne|kijiye|karo|karein|is hafte|aaj|kal)\b/i;

const MAX_ITEMS = 60;
const MAX_LEN = 280;

const LIST_ITEM = /^(\s*)(?:[-*+•]|\d+[.)])\s+(?:\[( |x|X)\]\s+)?(.+)$/;
const HEADING = /^\s*#{1,6}\s+(.+?)\s*#*\s*$/;
const BOLD_LINE = /^\s*(\*\*|__)(.+?)\1\s*:?\s*$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
/** Cells that are just a row number / dash, not the task itself. */
const INDEX_CELL = /^[\d\s.#—–\-*]*$/;

function clean(text: string): string {
  const t = markdownToPlain(text).replace(/\s+/g, ' ').trim();
  return t.length > MAX_LEN ? t.slice(0, MAX_LEN - 1).trimEnd() + '…' : t;
}

const cells = (row: string) =>
  row
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());

export function extractActions(markdown: string): ActionItem[] {
  const lines = markdown.split(/\r?\n/);
  const raw: (Omit<ActionItem, 'suggested'> & { inAction: boolean; forced?: boolean; skip?: boolean })[] = [];
  let inCode = false;
  let inAction = false;
  let sawActionHeading = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*(```|~~~)/.test(line)) {
      inCode = !inCode;
      continue;
    }
    if (inCode || !line.trim()) continue;

    // Section headings: "## Next steps", "**Is hafte se shuru kijiye**", "Ise chalate waqt:"
    const heading = line.match(HEADING)?.[1] ?? line.match(BOLD_LINE)?.[2];
    const colonLine = !heading && !LIST_ITEM.test(line) && !TABLE_ROW.test(line) && /:\s*$/.test(line) && line.length < 120;
    if (heading || colonLine) {
      inAction = ACTION_HEADING.test(markdownToPlain(heading ?? line));
      if (inAction) sawActionHeading = true;
      continue;
    }

    const item = line.match(LIST_ITEM);
    if (item) {
      const depth = Math.min(3, Math.floor(item[1].replace(/\t/g, '  ').length / 2));
      const text = clean(item[3]);
      if (text.length >= 3) {
        const box = item[2];
        raw.push({ text, depth, inAction, forced: box === ' ', skip: box === 'x' || box === 'X' });
      }
      continue;
    }

    if (TABLE_ROW.test(line)) {
      // Skip the header row (the one right above the |---| separator) and the separator.
      if (TABLE_SEP.test(line) || (lines[i + 1] && TABLE_SEP.test(lines[i + 1]))) continue;
      const cs = cells(line).filter((c) => c);
      const mainIdx = cs.findIndex((c) => !INDEX_CELL.test(markdownToPlain(c)));
      if (mainIdx < 0) continue;
      const text = clean(cs[mainIdx]);
      const rest = cs
        .slice(mainIdx + 1)
        .map((c) => clean(c))
        .filter((c) => c && !INDEX_CELL.test(c));
      if (text.length >= 3) raw.push({ text, note: rest.join(' · ') || undefined, depth: 0, inAction });
      continue;
    }

    // Any other paragraph line ends an action section only if it's a new heading (handled above).
  }

  const seen = new Set<string>();
  const out: ActionItem[] = [];
  for (const r of raw) {
    const key = r.text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const suggested = r.skip ? false : r.forced ? true : sawActionHeading ? r.inAction : true;
    out.push({ text: r.text, note: r.note, depth: r.depth, suggested });
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
}
