import { describe, expect, it } from 'vitest';
import { DEFAULT_MESSAGE_HEIGHT, estimateY, scrollTopFor } from '../src/content/jumpmath';

describe('estimateY', () => {
  it('needs at least one anchor', () => {
    expect(estimateY([], 3)).toBeNull();
  });

  it('extrapolates upward with the average height per message', () => {
    // messages 100..110 rendered, 200px apart
    const anchors = [{ pos: 100, y: 0 }, { pos: 110, y: 2000 }];
    expect(estimateY(anchors, 50)).toBe(-10000);
  });

  it('interpolates between anchors (virtualized gap)', () => {
    const anchors = [{ pos: 10, y: 1000 }, { pos: 30, y: 5000 }];
    expect(estimateY(anchors, 20)).toBe(3000);
  });

  it('uses the default height with a single anchor', () => {
    expect(estimateY([{ pos: 5, y: 1000 }], 3)).toBe(1000 - 2 * DEFAULT_MESSAGE_HEIGHT);
  });

  it('ignores anchor order and returns exact anchors', () => {
    const anchors = [{ pos: 8, y: 800 }, { pos: 2, y: 200 }, { pos: 5, y: 650 }];
    expect(estimateY(anchors, 5)).toBe(650);
  });
});

describe('scrollTopFor', () => {
  it('places the target a third down the viewport, clamped', () => {
    expect(scrollTopFor(1000, 900, 5000)).toBe(700);
    expect(scrollTopFor(-500, 900, 5000)).toBe(0);
    expect(scrollTopFor(9000, 900, 5000)).toBe(5000);
  });
});
