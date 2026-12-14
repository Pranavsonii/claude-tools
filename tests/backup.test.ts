import { describe, expect, it } from 'vitest';
import { buildBackup, describeMerge, mergeBackup, parseBackup } from '../src/shared/backup';
import type { Pin, Todo } from '../src/shared/types';

const pin = (id: string, chatId: string, extra: Partial<Pin> = {}): Pin => ({
  id, chatId, chatTitle: 'Chat ' + chatId, messageIndex: 1, textHash: 'h', title: 'Pin ' + id, excerpt: 'x', mode: 'api', createdAt: 1, ...extra,
});
const todo = (id: string, chatId: string, text: string, extra: Partial<Todo> = {}): Todo => ({
  id, chatId, chatTitle: 'Chat ' + chatId, text, done: false, createdAt: 1,
  source: { id: 'm1', mode: 'api', textHash: 'h', text: '', title: 'Src' }, ...extra,
});

describe('backup', () => {
  it('round-trips pins, todos and chats through JSON', () => {
    const store = {
      'pins:a': [pin('p1', 'a')],
      'todos:a': [todo('t1', 'a', 'Ship it')],
      chats: { a: { chatId: 'a', title: 'Chat a', updatedAt: 1 } },
      settings: { pinnedBar: false },
      'fold:a': { all: true },
    };
    const backup = parseBackup(JSON.stringify(buildBackup(store)));
    expect(backup.pins.a).toHaveLength(1);
    expect(backup.todos.a).toHaveLength(1);
    expect(backup.chats.a.title).toBe('Chat a');
    expect(JSON.stringify(backup)).not.toContain('pinnedBar');

    const r = mergeBackup({}, backup);
    expect(r.pinsAdded).toBe(1);
    expect(r.todosAdded).toBe(1);
    expect(Object.keys(r.writes).sort()).toEqual(['chats', 'pins:a', 'todos:a']);
  });

  it('keeps what is already here and adds only the rest', () => {
    const current = {
      'pins:a': [pin('p1', 'a', { title: 'Renamed here', messageIndex: 5 })],
      'todos:a': [todo('t1', 'a', 'Ship it', { done: true })],
      chats: { a: { chatId: 'a', title: 'Local title', updatedAt: 1 } },
    };
    const backup = parseBackup(JSON.stringify({
      app: 'claude-tools', version: 1,
      pins: { a: [pin('p1', 'a'), pin('p2', 'a', { messageIndex: 2 })], b: [pin('p3', 'b')] },
      todos: { a: [todo('t1', 'a', 'Ship it'), todo('t9', 'a', 'ship IT'), todo('t2', 'a', 'Write docs')] },
      chats: { a: { chatId: 'a', title: 'Old title', updatedAt: 0 }, b: { chatId: 'b', title: 'Chat B', updatedAt: 0 } },
    }));
    const r = mergeBackup(current, backup);
    expect(r.pinsAdded).toBe(2);
    expect(r.todosAdded).toBe(1);
    expect(r.duplicates).toBe(3); // p1, t1, and t9 (same text from the same answer)
    const pinsA = r.writes['pins:a'] as Pin[];
    expect(pinsA.map((p) => p.id)).toEqual(['p2', 'p1']); // sorted by position in the chat
    expect(pinsA.find((p) => p.id === 'p1')!.title).toBe('Renamed here');
    expect((r.writes['todos:a'] as Todo[]).find((t) => t.id === 't1')!.done).toBe(true);
    const chats = r.writes.chats as Record<string, { title: string }>;
    expect(chats.a.title).toBe('Local title');
    expect(chats.b.title).toBe('Chat B');
    expect(describeMerge(r)).toBe('Imported 2 pins and 1 todo. 3 were already here.');
  });

  it('skips broken items and refuses files that are not backups', () => {
    const backup = parseBackup(JSON.stringify({ app: 'claude-tools', version: 1, pins: { a: [{ id: 'x' }, pin('ok', 'zz')] }, todos: {} }));
    const r = mergeBackup({}, backup);
    expect(r.pinsAdded).toBe(1);
    expect(r.skipped).toBe(1);
    expect((r.writes['pins:a'] as Pin[])[0].chatId).toBe('a'); // the key decides the chat
    expect(() => parseBackup('not json')).toThrow(/isn't JSON/);
    expect(() => parseBackup('{"app":"other"}')).toThrow(/isn't a Claude Tools backup/);
    expect(() => parseBackup('{"app":"claude-tools","version":99}')).toThrow(/newer version/);
    expect(describeMerge(mergeBackup({ 'pins:a': [pin('ok', 'a')] }, parseBackup(JSON.stringify({ app: 'claude-tools', version: 1, pins: { a: [pin('ok', 'a')] } }))))).toBe(
      'Nothing new to import. 1 was already here.',
    );
  });
});
