import type { Conversation } from './conversation';
import type { Pin } from './types';

/**
 * ok           – on the branch being shown
 * other-branch – the message exists, but on a regenerated / edited branch not shown now
 * missing      – the message is no longer in the conversation
 * unknown      – no API data (DOM-only pin, or the conversation hasn't loaded)
 */
export type PinStatus = 'ok' | 'other-branch' | 'missing' | 'unknown';

export function pinStatus(pin: Pin, conv: Conversation | null, branchPos: Map<string, number>): PinStatus {
  if (pin.mode !== 'api' || !conv) return 'unknown';
  if (!conv.byUuid.has(pin.id)) return 'missing';
  return branchPos.has(pin.id) ? 'ok' : 'other-branch';
}

export const STATUS_TEXT: Record<Exclude<PinStatus, 'ok' | 'unknown'>, string> = {
  'other-branch': 'On another branch',
  missing: 'Edited or deleted',
};
