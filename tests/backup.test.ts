import { describe, expect, it } from 'vitest';
import { buildBackup, describeMerge, mergeBackup, parseBackup } from '../src/shared/backup';
import type { Pin, Todo } from '../src/shared/types';

// Chat ids are UUIDs, as on claude.ai.
const A = 'aaaaaaaa-0000-4000-8000-000000000001';
const B = 'bbbbbbbb-0000-4000-8000-000000000002';

const pin = (id: string, chatId: string, extra: Partial<Pin> = {}): Pin => ({
  id, chatId, chatTitle: 'Chat ' + chatId, messageIndex: 1, textHash: 'h', title: 'Pin ' + id, excerpt: 'x', mode: 'api', createdAt: 1, ...extra,
});
const todo = (id: string, chatId: string, text: string, extra: Partial<Todo> = {}): Todo => ({
  id, chatId, chatTitle: 'Chat ' + chatId, text, done: false, createdAt: 1,
  source: { id: 'm1', mode: 'api', textHash: 'h', text: '', title: 'Src' }, ...extra,
});
const file = (data: object) => parseBackup(JSON.stringify({ app: 'supertools-for-claude', version: 1, ...data }));

describe('backup', () => {
  it('round-trips pins, todos and chats through JSON', () => {
    const store = {
      [`pins:${A}`]: [pin('p1', A)],
      [`todos:${A}`]: [todo('t1', A, 'Ship it')],
      chats: { [A]: { chatId: A, title: 'Chat a', updatedAt: 1 } },
      settings: { pinnedBar: false },
      [`fold:${A}`]: { all: true },
    };
    const backup = parseBackup(JSON.stringify(buildBackup(store)));
    expect(backup.pins[A]).toHaveLength(1);
    expect(backup.todos[A]).toHaveLength(1);
    expect(backup.chats[A].title).toBe('Chat a');
    expect(JSON.stringify(backup)).not.toContain('pinnedBar');

    const r = mergeBackup({}, backup);
    expect(r.pinsAdded).toBe(1);
    expect(r.todosAdded).toBe(1);
    expect(Object.keys(r.writes).sort()).toEqual(['chats', `pins:${A}`, `todos:${A}`]);
  });

  it('keeps what is already here and adds only the rest', () => {
    const current = {
      [`pins:${A}`]: [pin('p1', A, { title: 'Renamed here', messageIndex: 5 })],
      [`todos:${A}`]: [todo('t1', A, 'Ship it', { done: true })],
      chats: { [A]: { chatId: A, title: 'Local title', updatedAt: 1 } },
    };
    const backup = file({
      pins: { [A]: [pin('p1', A), pin('p2', A, { messageIndex: 2 })], [B]: [pin('p3', B)] },
      todos: { [A]: [todo('t1', A, 'Ship it'), todo('t9', A, 'ship IT'), todo('t2', A, 'Write docs')] },
      chats: { [A]: { chatId: A, title: 'Old title', updatedAt: 0 }, [B]: { chatId: B, title: 'Chat B', updatedAt: 0 } },
    });
    const r = mergeBackup(current, backup);
    expect(r.pinsAdded).toBe(2);
    expect(r.todosAdded).toBe(1);
    expect(r.duplicates).toBe(3); // p1, t1, and t9 (same text from the same answer)
    const pinsA = r.writes[`pins:${A}`] as Pin[];
    expect(pinsA.map((p) => p.id)).toEqual(['p2', 'p1']); // sorted by position in the chat
    expect(pinsA.find((p) => p.id === 'p1')!.title).toBe('Renamed here');
    expect((r.writes[`todos:${A}`] as Todo[]).find((t) => t.id === 't1')!.done).toBe(true);
    const chats = r.writes.chats as Record<string, { title: string }>;
    expect(chats[A].title).toBe('Local title');
    expect(chats[B].title).toBe('Chat B');
    expect(describeMerge(r)).toBe('Imported 2 pins and 1 todo. 3 were already here.');
  });

  it('skips broken items and chat ids that are not real, and refuses files that are not backups', () => {
    const r = mergeBackup({}, file({ pins: { [A]: [{ id: 'x' }, pin('ok', 'zz')], '../../logout': [pin('evil', 'x')] }, todos: {} }));
    expect(r.pinsAdded).toBe(1);
    expect(r.skipped).toBe(2); // the broken pin, and the one under a chat id that isn't a UUID
    expect((r.writes[`pins:${A}`] as Pin[])[0].chatId).toBe(A); // the key decides the chat
    expect(Object.keys(r.writes).some((k) => k.includes('logout'))).toBe(false);

    expect(() => parseBackup('not json')).toThrow(/isn't JSON/);
    expect(() => parseBackup('{"app":"other"}')).toThrow(/isn't a Supertools for Claude backup/);
    expect(() => parseBackup('{"app":"supertools-for-claude","version":99}')).toThrow(/newer version/);
    // Backups made before the rename still import.
    expect(parseBackup('{"app":"claude-tools","version":1,"pins":{},"todos":{},"chats":{}}').pins).toEqual({});
    expect(describeMerge(mergeBackup({ [`pins:${A}`]: [pin('ok', A)] }, file({ pins: { [A]: [pin('ok', A)] } })))).toBe(
      'Nothing new to import. 1 was already here.',
    );
  });
});
