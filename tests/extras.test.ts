import { describe, expect, it } from 'vitest';
import { parseConversation, branchPath } from '../src/shared/conversation';
import { pinStatus } from '../src/shared/status';
import { contextWindowFor, estimateTokens, formatReset, formatTokens, level, parseUsage } from '../src/shared/usage';
import type { Pin } from '../src/shared/types';

const u = (n: number) => `00000000-0000-4000-8000-${String(n + 1).padStart(12, '0')}`;
const ROOT = '00000000-0000-4000-8000-000000000000';

const conv = parseConversation(
  {
    current_leaf_message_uuid: u(2),
    model: 'claude-opus-5-5',
    chat_messages: [
      { uuid: u(0), parent_message_uuid: ROOT, index: 0, sender: 'human', text: 'q' },
      { uuid: u(1), parent_message_uuid: u(0), index: 1, sender: 'assistant', text: 'old' },
      { uuid: u(2), parent_message_uuid: u(0), index: 2, sender: 'assistant', text: 'new' },
    ],
  },
  'c',
)!;
const branchPos = new Map(branchPath(conv).map((m, i) => [m.uuid, i]));
const pin = (id: string, mode: Pin['mode'] = 'api'): Pin =>
  ({ id, chatId: 'c', chatTitle: '', messageIndex: 0, textHash: '', title: '', excerpt: '', mode, createdAt: 0 }) as Pin;

describe('pinStatus', () => {
  it('classifies pins against the shown branch', () => {
    expect(pinStatus(pin(u(2)), conv, branchPos)).toBe('ok');
    expect(pinStatus(pin(u(1)), conv, branchPos)).toBe('other-branch');
    expect(pinStatus(pin(u(9)), conv, branchPos)).toBe('missing');
  });
  it('is unknown without API data or for DOM-only pins', () => {
    expect(pinStatus(pin(u(2)), null, branchPos)).toBe('unknown');
    expect(pinStatus(pin('dom:abc', 'dom'), conv, branchPos)).toBe('unknown');
  });
  it('reads the model from the conversation', () => {
    expect(conv.model).toBe('claude-opus-5-5');
  });
});

describe('parseUsage', () => {
  it('reads every window with a utilization, in a stable order', () => {
    const w = parseUsage({
      seven_day: { utilization: 18, resets_at: '2026-12-18T09:00:00Z' },
      five_hour: { utilization: 42.5, resets_at: '2026-12-14T15:00:00Z' },
      seven_day_opus: null,
      extra_thing: { utilization: 120 },
      not_a_window: 'x',
    });
    expect(w.map((x) => x.key)).toEqual(['five_hour', 'seven_day', 'extra_thing']);
    expect(w[0]).toMatchObject({ label: '5-hour', pct: 42.5 });
    expect(w[0].resetsAt).toBe(Date.parse('2026-12-14T15:00:00Z'));
    expect(w[2]).toMatchObject({ label: 'Extra thing', pct: 100 });
  });
  it('returns [] for unexpected shapes', () => {
    expect(parseUsage(null)).toEqual([]);
    expect(parseUsage([1, 2])).toEqual([]);
  });
});

describe('context + formatting', () => {
  it('estimates tokens at ~4 chars each plus overhead', () => {
    expect(estimateTokens(conv.messages)).toBe(Math.ceil(7 / 4) + 3 * 8);
  });
  it('picks a context window by model', () => {
    expect(contextWindowFor('claude-sonnet-5-5[1m]')).toBe(1_000_000);
    expect(contextWindowFor('claude-opus-5-5')).toBe(200_000);
    expect(contextWindowFor(undefined)).toBe(200_000);
  });
  it('formats tokens and resets compactly', () => {
    expect(formatTokens(950)).toBe('950');
    expect(formatTokens(38_400)).toBe('38k');
    expect(formatTokens(1_000_000)).toBe('1.0M');
    const now = Date.parse('2026-12-14T12:00:00Z');
    expect(formatReset(now + 45 * 60_000, now)).toBe('resets in 45m');
    expect(formatReset(now + 130 * 60_000, now)).toBe('resets in 2h 10m');
  });
  it('levels', () => {
    expect([level(10), level(75), level(95)]).toEqual(['ok', 'warn', 'high']);
  });
});

import { DEFAULT_SETTINGS, normalizeSettings } from '../src/shared/settings';
describe('normalizeSettings', () => {
  it('fills defaults and ignores junk', () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ gauge: false, badge: 'no', extra: 1 })).toEqual({ ...DEFAULT_SETTINGS, gauge: false });
  });
});

describe('answer text', () => {
  it('leaves out the placeholder claude.ai puts in place of tool steps', () => {
    const c = parseConversation(
      {
        chat_messages: [
          {
            uuid: u(0),
            index: 0,
            sender: 'assistant',
            content: [
              { type: 'thinking', thinking: '…' },
              { type: 'text', text: '```\nThis block is not supported on your current device yet.\n```' },
              { type: 'text', text: 'Quick clarification first.' },
            ],
          },
        ],
      },
      'c',
    )!;
    expect(c.messages[0].text).toBe('Quick clarification first.');
  });
});
