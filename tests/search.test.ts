import { describe, expect, it } from 'vitest';
import { highlight, matchesAll, searchTerms, snippetFor } from '../src/shared/search';

const joined = (parts: { text: string; hit: boolean }[]) => parts.map((p) => (p.hit ? `[${p.text}]` : p.text)).join('');

describe('search', () => {
  it('needs every word, anywhere, any case', () => {
    const t = searchTerms('  Redis  cache ');
    expect(t).toEqual(['redis', 'cache']);
    expect(matchesAll(['Cache plan', undefined, 'Use Redis for the hot path'], t)).toBe(true);
    expect(matchesAll(['Cache plan'], t)).toBe(false);
    expect(matchesAll(['anything'], [])).toBe(true);
  });

  it('highlights every occurrence, merging overlaps', () => {
    expect(joined(highlight('Redis and redis-cli', ['redis']))).toBe('[Redis] and [redis]-cli');
    expect(joined(highlight('database', ['data', 'tab']))).toBe('[datab]ase');
    expect(joined(highlight('nothing here', ['zzz']))).toBe('nothing here');
  });

  it('shows a snippet only for words the card does not already show', () => {
    const full = 'Intro text. '.repeat(20) + 'Set the TTL to 300 seconds for the session cache. ' + 'More words. '.repeat(20);
    const s = snippetFor(full, 'Caching plan · Intro text', searchTerms('intro ttl'))!;
    expect(joined(s)).toContain('[TTL] to 300 seconds');
    expect(joined(s).startsWith('…')).toBe(true);
    expect(joined(s).endsWith('…')).toBe(true);
    expect(snippetFor(full, 'Intro text', searchTerms('intro'))).toBeNull();
  });
});
