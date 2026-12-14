import { describe, expect, it } from 'vitest';
import { emptyFold, expand, isFolded, toggleAll, toggleOne } from '../src/content/fold';

describe('fold state', () => {
  it('collapses one response and back', () => {
    const a = toggleOne(emptyFold(), 'x', false);
    expect(isFolded(a, 'x', false)).toBe(true);
    expect(isFolded(a, 'y', false)).toBe(false);
    expect(toggleOne(a, 'x', false)).toEqual(emptyFold());
  });

  it('collapse all keeps the newest open, and single toggles override it', () => {
    const all = toggleAll(emptyFold());
    expect(isFolded(all, 'old', false)).toBe(true);
    expect(isFolded(all, 'new', true)).toBe(false);
    const opened = expand(all, 'old', false);
    expect(isFolded(opened, 'old', false)).toBe(false);
    expect(isFolded(opened, 'other', false)).toBe(true);
    const newestClosed = toggleOne(all, 'new', true);
    expect(isFolded(newestClosed, 'new', true)).toBe(true);
  });

  it('toggling all clears single overrides', () => {
    const s = toggleOne(emptyFold(), 'x', false);
    expect(toggleAll(toggleAll(s))).toEqual(emptyFold());
  });
});
