import { describe, expect, it } from 'vitest';
import { extractActions } from '../src/shared/actions';

describe('extractActions', () => {
  it('pre-selects items under an action heading only', () => {
    const md = [
      '**Data ki seema:** kuch notes.',
      '',
      '- Data ki seema: ye sirf ~30 posts ka sample hai',
      '',
      '**Is hafte se shuru kijiye**',
      '',
      '1. "2027 mein in 4 rashiyon ki shaadi ke yog" (year-end season)',
      '2. "28/36 mile? Phir bhi rishta ruka?" (myth-bust, MIR)',
      '3. Doodle grid: **12 rashiyon** ka dost',
    ].join('\n');
    const items = extractActions(md);
    expect(items.map((i) => [i.text.slice(0, 20), i.suggested])).toEqual([
      ['Data ki seema: ye si', false],
      ['"2027 mein in 4 rash', true],
      ['"28/36 mile? Phir bh', true],
      ['Doodle grid: 12 rash', true],
    ]);
  });

  it('turns table rows into todos with the other cells as a note', () => {
    const md = [
      '| # | Kaam | Time |',
      '|---|------|------|',
      '| 1 | Instreak ya flagship project production-grade banao | 8-10 hrs |',
      '| 2 | 1 target company ke repo mein OSS contribution | 4-5 hrs |',
      '| — | YouTube | pause |',
    ].join('\n');
    expect(extractActions(md)).toEqual([
      { text: 'Instreak ya flagship project production-grade banao', note: '8-10 hrs', depth: 0, suggested: true },
      { text: '1 target company ke repo mein OSS contribution', note: '4-5 hrs', depth: 0, suggested: true },
      { text: 'YouTube', note: 'pause', depth: 0, suggested: true },
    ]);
  });

  it('handles checkboxes, nesting, code blocks and duplicates', () => {
    const md = [
      '## Notes',
      '- [ ] Email bhejo',
      '- [x] Already done thing',
      '- Parent idea',
      '  - Child step',
      '```',
      '- not a todo inside code',
      '```',
      '- Parent idea',
    ].join('\n');
    expect(extractActions(md)).toEqual([
      { text: 'Email bhejo', note: undefined, depth: 0, suggested: true },
      { text: 'Already done thing', note: undefined, depth: 0, suggested: false },
      // No action-like heading ("## Notes"), so plain items are pre-selected.
      { text: 'Parent idea', note: undefined, depth: 0, suggested: true },
      { text: 'Child step', note: undefined, depth: 1, suggested: true },
    ]);
  });

  it('selects everything when no heading looks like actions, and finds nothing in prose', () => {
    expect(extractActions('- one thing\n- two things').every((i) => i.suggested)).toBe(true);
    expect(extractActions('Just a paragraph with no lists.')).toEqual([]);
  });
});
