// Runs in the page's own JS context (world: MAIN) at document_start.
// Wraps window.fetch to *read* the responses claude.ai already requests — it never makes
// requests of its own — and forwards them to the isolated content script via postMessage.

import { API } from '../selectors';
import { FROM_CONTENT, FROM_MAIN, type ContentEvent, type MainEvent, type MainPayload } from '../shared/bridge';

(() => {
  const w = window as Window & { __claudePinsInstalled?: boolean };
  if (w.__claudePinsInstalled) return;
  w.__claudePinsInstalled = true;

  const post = (ev: MainPayload) => window.postMessage({ source: FROM_MAIN, ...ev }, location.origin);

  // Last few conversation payloads, so a late-starting content script can catch up.
  const cache = new Map<string, Extract<MainEvent, { type: 'conversation' }>>();
  const CACHE_MAX = 5;
  let lastOrg: string | undefined;
  let lastUsage: unknown;

  const urlOf = (input: RequestInfo | URL): string =>
    typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const methodOf = (input: RequestInfo | URL, init?: RequestInit): string =>
    (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();

  async function inspect(url: string, method: string, res: Response): Promise<void> {
    const org = url.match(API.orgPath)?.[1];
    if (org && org !== lastOrg) {
      lastOrg = org;
      post({ type: 'org', orgId: org });
    }

    const conv = url.match(API.conversationPath);
    if (conv && method === 'GET') {
      const [, orgId, chatId] = conv;
      let data: unknown = null;
      if (res.ok) {
        try {
          data = await res.clone().json();
        } catch {
          return;
        }
      }
      const ev = { source: FROM_MAIN, type: 'conversation', orgId, chatId: chatId.toLowerCase(), status: res.status, data } as const;
      cache.delete(ev.chatId);
      cache.set(ev.chatId, ev);
      if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
      window.postMessage(ev, location.origin);
      return;
    }

    if (method === 'GET' && res.ok && API.usagePath.test(url)) {
      try {
        lastUsage = await res.clone().json();
        post({ type: 'usage', data: lastUsage });
      } catch {
        /* not JSON */
      }
      return;
    }

    const completion = url.match(API.completionPath);
    if (completion && method === 'POST') {
      const chatId = completion[2].toLowerCase();
      post({ type: 'stream-start', chatId });
      // Drain a clone of the stream to learn when it ends. tee() keeps the app's copy intact.
      const body = res.clone().body;
      try {
        if (body) {
          const reader = body.getReader();
          while (!(await reader.read()).done) {
            /* discard */
          }
        }
      } catch {
        /* aborted (user hit stop) — still counts as ended */
      }
      post({ type: 'stream-end', chatId });
    }
  }

  const original = window.fetch;
  window.fetch = async function (this: unknown, input: RequestInfo | URL, init?: RequestInit) {
    const res = await original.call(this, input, init);
    try {
      void inspect(urlOf(input), methodOf(input, init), res).catch(() => undefined);
    } catch {
      /* never break the app */
    }
    return res;
  } as typeof fetch;

  window.addEventListener('message', (e: MessageEvent<ContentEvent>) => {
    if (e.source !== window || e.data?.source !== FROM_CONTENT) return;
    if (e.data.type === 'replay') {
      if (lastOrg) post({ type: 'org', orgId: lastOrg });
      if (lastUsage !== undefined) post({ type: 'usage', data: lastUsage });
      const hit = cache.get(e.data.chatId);
      if (hit) window.postMessage(hit, location.origin);
    }
  });
})();
