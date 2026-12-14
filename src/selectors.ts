// Every claude.ai-specific hook lives here: DOM selectors, API paths and JSON field names.
// When claude.ai changes, this should be the only file to fix.

export const DOM = {
  /** Candidate selectors for one assistant response, tried in order; the first that matches anything wins. */
  assistantMessage: ['div[data-is-streaming]', '.font-claude-response', '.font-claude-message'],
  /** Inner element holding the rendered response text (used for text matching / fallback copy). */
  assistantBody: ['.font-claude-response', '.font-claude-message'],
  /** Attribute claude.ai sets on a response wrapper while it is streaming ("true" / "false"). */
  streamingAttr: 'data-is-streaming',
  /** The chat's top bar (title / Share); the pinned bar sits just below it. */
  chatHeader: 'header, [data-testid="chat-header"]',
  /** Headings used for auto titles when only the DOM is available. */
  headings: 'h1, h2, h3, h4',
};

const UUID = '[0-9a-f-]{36}';

export const API = {
  /** GET of one conversation. Groups: org id, chat id. */
  conversationPath: new RegExp(`/api/organizations/(${UUID})/chat_conversations/(${UUID})(?:\\?|$)`, 'i'),
  /** POST that streams a new / regenerated response. Groups: org id, chat id. */
  completionPath: new RegExp(`/api/organizations/(${UUID})/chat_conversations/(${UUID})/(?:completion|retry_completion)`, 'i'),
  /** Any org-scoped API call (used to learn the org id). Group: org id. */
  orgPath: new RegExp(`/api/organizations/(${UUID})/`, 'i'),
  conversationUrl: (orgId: string, chatId: string) =>
    `/api/organizations/${orgId}/chat_conversations/${chatId}?tree=True&rendering_mode=messages&render_all_tools=true`,
  organizationsUrl: '/api/organizations',
  orgCookie: 'lastActiveOrg',

  /** JSON field names of the conversation payload. */
  fields: {
    name: 'name',
    messages: 'chat_messages',
    leaf: 'current_leaf_message_uuid',
    uuid: 'uuid',
    parent: 'parent_message_uuid',
    index: 'index',
    sender: 'sender',
    text: 'text',
    content: 'content',
    createdAt: 'created_at',
  },
  assistantSender: 'assistant',
  /** Sentinel parent uuid claude.ai uses for the first message. */
  rootParent: '00000000-0000-4000-8000-000000000000',
};

export const URLS = {
  chatPath: new RegExp(`^/chat/(${UUID})`, 'i'),
  chatUrl: (chatId: string) => `https://claude.ai/chat/${chatId}`,
  /** Suffix claude.ai appends to document.title. */
  titleSuffix: / [-–] Claude$/,
};
