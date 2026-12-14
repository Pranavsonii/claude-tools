import type { ChatMeta, Pin, Todo } from './types';

// Layout in chrome.storage.local:
//   "pins:<chatId>" → Pin[]   (one key per chat, so a write never rewrites every pin)
//   "chats"         → Record<chatId, ChatMeta>

export const PIN_PREFIX = 'pins:';
export const TODO_PREFIX = 'todos:';
export const CHATS_KEY = 'chats';

const pinKey = (chatId: string) => PIN_PREFIX + chatId;

// Serialize read-modify-write cycles within this context.
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn, fn);
  queue = next.catch(() => undefined);
  return next;
}

export async function getChatPins(chatId: string): Promise<Pin[]> {
  const key = pinKey(chatId);
  const got = await chrome.storage.local.get(key);
  return (got[key] as Pin[] | undefined) ?? [];
}

export async function getAllPins(): Promise<Record<string, Pin[]>> {
  const all = await chrome.storage.local.get(null);
  const out: Record<string, Pin[]> = {};
  for (const [k, v] of Object.entries(all)) {
    if (k.startsWith(PIN_PREFIX) && Array.isArray(v) && v.length) out[k.slice(PIN_PREFIX.length)] = v as Pin[];
  }
  return out;
}

async function writeChatPins(chatId: string, pins: Pin[]): Promise<void> {
  if (pins.length) await chrome.storage.local.set({ [pinKey(chatId)]: pins });
  else await chrome.storage.local.remove(pinKey(chatId));
}

export function savePin(pin: Pin): Promise<void> {
  return serial(async () => {
    const pins = (await getChatPins(pin.chatId)).filter((p) => p.id !== pin.id);
    pins.push(pin);
    pins.sort((a, b) => a.messageIndex - b.messageIndex);
    await writeChatPins(pin.chatId, pins);
  });
}

export function removePin(chatId: string, pinId: string): Promise<void> {
  return serial(async () => {
    await writeChatPins(chatId, (await getChatPins(chatId)).filter((p) => p.id !== pinId));
  });
}

/** Swap one pin for another (e.g. upgrading a text-only pin to its message id) in one write. */
export function replacePin(chatId: string, oldId: string, pin: Pin): Promise<void> {
  return serial(async () => {
    const pins = (await getChatPins(chatId)).filter((p) => p.id !== oldId && p.id !== pin.id);
    pins.push(pin);
    pins.sort((a, b) => a.messageIndex - b.messageIndex);
    await writeChatPins(chatId, pins);
  });
}

export function updatePin(chatId: string, pinId: string, patch: Partial<Pin>): Promise<void> {
  return serial(async () => {
    const pins = await getChatPins(chatId);
    await writeChatPins(chatId, pins.map((p) => (p.id === pinId ? { ...p, ...patch } : p)));
  });
}

/** Rewrite chatTitle on every pin of a chat (when the chat is renamed). */
export function renameChatInPins(chatId: string, chatTitle: string): Promise<void> {
  return serial(async () => {
    const pins = await getChatPins(chatId);
    if (!pins.length || pins.every((p) => p.chatTitle === chatTitle)) return;
    await writeChatPins(chatId, pins.map((p) => ({ ...p, chatTitle })));
  });
}

// ---- todos: "todos:<chatId>" → Todo[] ----

const todoKey = (chatId: string) => TODO_PREFIX + chatId;

export async function getChatTodos(chatId: string): Promise<Todo[]> {
  const got = await chrome.storage.local.get(todoKey(chatId));
  return (got[todoKey(chatId)] as Todo[] | undefined) ?? [];
}

export async function getAllTodos(): Promise<Record<string, Todo[]>> {
  const all = await chrome.storage.local.get(null);
  const out: Record<string, Todo[]> = {};
  for (const [k, v] of Object.entries(all)) {
    if (k.startsWith(TODO_PREFIX) && Array.isArray(v) && v.length) out[k.slice(TODO_PREFIX.length)] = v as Todo[];
  }
  return out;
}

async function writeChatTodos(chatId: string, todos: Todo[]): Promise<void> {
  if (todos.length) await chrome.storage.local.set({ [todoKey(chatId)]: todos });
  else await chrome.storage.local.remove(todoKey(chatId));
}

export function addTodos(chatId: string, todos: Todo[]): Promise<void> {
  return serial(async () => {
    const existing = await getChatTodos(chatId);
    const have = new Set(existing.map((t) => `${t.source.id}|${t.text.toLowerCase()}`));
    const fresh = todos.filter((t) => !have.has(`${t.source.id}|${t.text.toLowerCase()}`));
    await writeChatTodos(chatId, [...existing, ...fresh]);
  });
}

export function updateTodo(chatId: string, id: string, patch: Partial<Todo>): Promise<void> {
  return serial(async () => {
    await writeChatTodos(chatId, (await getChatTodos(chatId)).map((t) => (t.id === id ? { ...t, ...patch } : t)));
  });
}

export function removeTodos(chatId: string, ids: string[]): Promise<void> {
  const drop = new Set(ids);
  return serial(async () => {
    await writeChatTodos(chatId, (await getChatTodos(chatId)).filter((t) => !drop.has(t.id)));
  });
}

export async function getChats(): Promise<Record<string, ChatMeta>> {
  const got = await chrome.storage.local.get(CHATS_KEY);
  return (got[CHATS_KEY] as Record<string, ChatMeta> | undefined) ?? {};
}

export function upsertChat(meta: Partial<ChatMeta> & { chatId: string }): Promise<void> {
  return serial(async () => {
    const chats = await getChats();
    const prev = chats[meta.chatId];
    const next: ChatMeta = { ...prev, ...meta, title: meta.title ?? prev?.title ?? 'Untitled chat', updatedAt: Date.now() };
    if (prev && prev.title === next.title && prev.unavailable === next.unavailable && prev.orgId === next.orgId) return;
    chats[meta.chatId] = next;
    await chrome.storage.local.set({ [CHATS_KEY]: chats });
  });
}
