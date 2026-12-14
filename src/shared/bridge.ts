// window.postMessage protocol between the MAIN-world script and the isolated content script.

export const FROM_MAIN = 'claude-pins:main';
export const FROM_CONTENT = 'claude-pins:content';

export type MainEvent =
  | { source: typeof FROM_MAIN; type: 'conversation'; orgId: string; chatId: string; status: number; data: unknown }
  | { source: typeof FROM_MAIN; type: 'org'; orgId: string }
  | { source: typeof FROM_MAIN; type: 'usage'; data: unknown }
  | { source: typeof FROM_MAIN; type: 'stream-start'; chatId: string }
  | { source: typeof FROM_MAIN; type: 'stream-end'; chatId: string };

/** A MainEvent without its `source` tag (distributes over the union). */
export type MainPayload = MainEvent extends infer E ? (E extends unknown ? Omit<E, 'source'> : never) : never;

export type ContentEvent = { source: typeof FROM_CONTENT; type: 'replay'; chatId: string };
