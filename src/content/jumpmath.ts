// Pure maths for the jump: estimate where an unrendered message sits in the scroll area,
// from messages that are rendered and whose position in the chat we know.

export interface Anchor {
  /** Position of the message on the current branch (0 = first message, human or assistant). */
  pos: number;
  /** Its top edge, in the scroll area's content coordinates (px from the top of the content). */
  y: number;
}

/** Fallback height of one message when there's only one anchor to learn from. */
export const DEFAULT_MESSAGE_HEIGHT = 300;

/**
 * Estimated top edge (content px) of the message at position `target`.
 * - Between two anchors → linear interpolation.
 * - Above / below every anchor → extrapolate with the average height per message.
 * Returns null without anchors.
 */
export function estimateY(anchors: Anchor[], target: number): number | null {
  if (!anchors.length) return null;
  const a = [...anchors].sort((p, q) => p.pos - q.pos);
  const first = a[0];
  const last = a[a.length - 1];
  const span = last.pos - first.pos;
  const perMsg = span > 0 ? Math.max(40, (last.y - first.y) / span) : DEFAULT_MESSAGE_HEIGHT;

  if (target <= first.pos) return first.y - (first.pos - target) * perMsg;
  if (target >= last.pos) return last.y + (target - last.pos) * perMsg;

  for (let i = 1; i < a.length; i++) {
    const lo = a[i - 1];
    const hi = a[i];
    if (target <= hi.pos) {
      const t = (target - lo.pos) / (hi.pos - lo.pos || 1);
      return lo.y + t * (hi.y - lo.y);
    }
  }
  return last.y;
}

/** scrollTop that puts content y about a third of the way down the viewport, clamped to range. */
export function scrollTopFor(y: number, viewport: number, maxScroll: number): number {
  return Math.min(Math.max(0, y - viewport / 3), Math.max(0, maxScroll));
}
