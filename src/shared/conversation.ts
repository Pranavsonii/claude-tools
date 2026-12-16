import { API } from '../selectors';

export interface ApiMessage {
  uuid: string;
  parentUuid?: string;
  index: number;
  sender: string;
  /** Markdown text of the message (text content blocks joined). */
  text: string;
}

export interface Conversation {
  chatId: string;
  orgId?: string;
  name: string;
  leafUuid?: string;
  model?: string;
  messages: ApiMessage[];
  byUuid: Map<string, ApiMessage>;
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

function messageText(m: Json): string {
  const content = m[API.fields.content];
  if (Array.isArray(content)) {
    const parts = content
      .filter((b): b is Json => isObj(b) && b.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text as string)
      .filter((t) => !API.unsupportedBlock.test(t));
    if (parts.length) return parts.join('\n\n');
  }
  const text = m[API.fields.text];
  return typeof text === 'string' ? text : '';
}

/**
 * Validate and normalize a conversation payload. Returns null when the shape isn't what
 * we expect — the caller then falls back to DOM-only mode instead of trusting bad data.
 */
export function parseConversation(raw: unknown, chatId: string, orgId?: string): Conversation | null {
  const f = API.fields;
  if (!isObj(raw)) return null;
  const list = raw[f.messages];
  if (!Array.isArray(list)) return null;

  const messages: ApiMessage[] = [];
  for (const m of list) {
    if (!isObj(m)) return null;
    const uuid = m[f.uuid];
    const sender = m[f.sender];
    if (typeof uuid !== 'string' || typeof sender !== 'string') return null;
    const index = typeof m[f.index] === 'number' ? (m[f.index] as number) : messages.length;
    const parent = m[f.parent];
    messages.push({
      uuid,
      sender,
      index,
      parentUuid: typeof parent === 'string' ? parent : undefined,
      text: messageText(m),
    });
  }
  messages.sort((a, b) => a.index - b.index);

  const leaf = raw[f.leaf];
  const name = raw[f.name];
  const model = raw[f.model];
  return {
    model: typeof model === 'string' ? model : undefined,
    chatId,
    orgId,
    name: typeof name === 'string' && name.trim() ? name.trim() : 'Untitled chat',
    leafUuid: typeof leaf === 'string' ? leaf : undefined,
    messages,
    byUuid: new Map(messages.map((m) => [m.uuid, m])),
  };
}

/**
 * Messages on the branch currently shown, root → leaf. Walks parent pointers up from the
 * current leaf; without tree info, every message is treated as one linear branch.
 */
export function branchPath(conv: Conversation): ApiMessage[] {
  const hasTree = conv.messages.some((m) => m.parentUuid);
  if (!hasTree || !conv.messages.length) return conv.messages;

  let leaf = conv.leafUuid ? conv.byUuid.get(conv.leafUuid) : undefined;
  if (!leaf) leaf = conv.messages[conv.messages.length - 1];

  const path: ApiMessage[] = [];
  const seen = new Set<string>();
  let cur: ApiMessage | undefined = leaf;
  while (cur && !seen.has(cur.uuid)) {
    seen.add(cur.uuid);
    path.push(cur);
    cur = cur.parentUuid && cur.parentUuid !== API.rootParent ? conv.byUuid.get(cur.parentUuid) : undefined;
  }
  return path.reverse();
}

export const assistantsOnBranch = (conv: Conversation): ApiMessage[] =>
  branchPath(conv).filter((m) => m.sender === API.assistantSender);

// ---- Fallback B: fetch the conversation ourselves (same-origin, user's own cookies) ----

function orgFromCookie(): string | undefined {
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${API.orgCookie}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : undefined;
}

export async function resolveOrgId(known?: string): Promise<string | undefined> {
  if (known) return known;
  const fromCookie = orgFromCookie();
  if (fromCookie) return fromCookie;
  try {
    const res = await fetch(API.organizationsUrl, { credentials: 'include' });
    if (!res.ok) return undefined;
    const orgs = (await res.json()) as unknown;
    if (Array.isArray(orgs) && isObj(orgs[0]) && typeof orgs[0].uuid === 'string') return orgs[0].uuid;
  } catch {
    /* offline or shape changed */
  }
  return undefined;
}

export type FetchOutcome =
  | { kind: 'ok'; conv: Conversation }
  | { kind: 'unavailable' }
  | { kind: 'error' };

export async function fetchConversation(chatId: string, knownOrgId?: string): Promise<FetchOutcome> {
  const orgId = await resolveOrgId(knownOrgId);
  if (!orgId) return { kind: 'error' };
  try {
    const res = await fetch(API.conversationUrl(orgId, chatId), { credentials: 'include' });
    if (res.status === 404 || res.status === 403) return { kind: 'unavailable' };
    if (!res.ok) return { kind: 'error' };
    const conv = parseConversation(await res.json(), chatId, orgId);
    return conv ? { kind: 'ok', conv } : { kind: 'error' };
  } catch {
    return { kind: 'error' };
  }
}
