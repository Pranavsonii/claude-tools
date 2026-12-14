import { describe, expect, it } from 'vitest';
import { branchPath, parseConversation } from '../src/shared/conversation';
import { mapDomToApi, textsMatch } from '../src/content/mapping';
import { chatIdFromUrl, excerptOf, textHash, titleFromMarkdown } from '../src/shared/util';

const ROOT = '00000000-0000-4000-8000-000000000000';
const u = (n: number) => `00000000-0000-4000-8000-${String(n + 1).padStart(12, '0')}`;

function msg(n: number, parent: number | null, sender: string, text: string) {
  return {
    uuid: u(n),
    parent_message_uuid: parent === null ? ROOT : u(parent),
    index: n,
    sender,
    content: [{ type: 'text', text }],
  };
}

describe('parseConversation', () => {
  it('rejects unexpected shapes', () => {
    expect(parseConversation(null, 'c')).toBeNull();
    expect(parseConversation({ chat_messages: 'nope' }, 'c')).toBeNull();
    expect(parseConversation({ chat_messages: [{ uuid: 1 }] }, 'c')).toBeNull();
  });

  it('joins text blocks and ignores tool/thinking blocks', () => {
    const conv = parseConversation(
      {
        name: 'My chat',
        chat_messages: [
          {
            uuid: u(1), sender: 'assistant', index: 0,
            content: [{ type: 'thinking', thinking: 'hmm' }, { type: 'text', text: 'A' }, { type: 'tool_use' }, { type: 'text', text: 'B' }],
          },
        ],
      },
      'c',
    )!;
    expect(conv.name).toBe('My chat');
    expect(conv.messages[0].text).toBe('A\n\nB');
  });

  it('falls back to the legacy text field', () => {
    const conv = parseConversation({ chat_messages: [{ uuid: u(1), sender: 'human', text: 'hi' }] }, 'c')!;
    expect(conv.messages[0].text).toBe('hi');
  });
});

describe('branchPath', () => {
  // 0 human → 1 assistant (old) ; 0 → 2 assistant (regenerated, current) → 3 human → 4 assistant
  const raw = {
    current_leaf_message_uuid: u(4),
    chat_messages: [
      msg(0, null, 'human', 'q1'),
      msg(1, 0, 'assistant', 'old answer'),
      msg(2, 0, 'assistant', 'new answer'),
      msg(3, 2, 'human', 'q2'),
      msg(4, 3, 'assistant', 'a2'),
    ],
  };

  it('follows the current leaf, excluding other branches', () => {
    const conv = parseConversation(raw, 'c')!;
    expect(branchPath(conv).map((m) => m.index)).toEqual([0, 2, 3, 4]);
  });

  it('follows a different leaf when it changes', () => {
    const conv = parseConversation({ ...raw, current_leaf_message_uuid: u(1) }, 'c')!;
    expect(branchPath(conv).map((m) => m.index)).toEqual([0, 1]);
  });

  it('treats messages without tree info as one branch', () => {
    const conv = parseConversation({ chat_messages: [{ uuid: u(1), sender: 'human', index: 0 }, { uuid: u(2), sender: 'assistant', index: 1 }] }, 'c')!;
    expect(branchPath(conv)).toHaveLength(2);
  });
});

describe('mapping DOM ↔ API', () => {
  const api = [
    '# Setup guide\n\nFirst install **Node** and then run the `build` script.',
    'Here is a table comparing the three options for storage in extensions.',
    'Sure — the short answer is yes, content scripts can call fetch on the same origin.',
  ];
  const dom = [
    'Setup guide\nFirst install Node and then run the build script.',
    'Here is a table comparing the three options for storage in extensions.',
    'Sure — the short answer is yes, content scripts can call fetch on the same origin.',
  ];

  it('matches rendered text against markdown', () => {
    expect(textsMatch(dom[0], api[0])).toBe(true);
    expect(textsMatch(dom[0], api[2])).toBe(false);
  });

  it('maps by position when counts agree', () => {
    expect(mapDomToApi(dom, api)).toEqual([0, 1, 2]);
  });

  it('maps by text when only newer messages are rendered', () => {
    expect(mapDomToApi(dom.slice(1), api)).toEqual([1, 2]);
  });

  it('leaves unknown DOM responses unmapped', () => {
    expect(mapDomToApi([...dom, 'something brand new that the API has not seen yet at all'], api)).toEqual([0, 1, 2, null]);
  });
});

describe('util', () => {
  it('titles from the first heading, else first 60 chars', () => {
    expect(titleFromMarkdown('Intro\n\n## **Step 1**: install\n\ntext')).toBe('Step 1: install');
    const long = 'a'.repeat(100);
    expect(titleFromMarkdown(long)).toHaveLength(60);
  });

  it('hash ignores whitespace and case differences', () => {
    expect(textHash('Hello   World')).toBe(textHash('hello world'));
    expect(textHash('hello')).not.toBe(textHash('world'));
  });

  it('excerpt is capped at 500 chars', () => {
    expect(excerptOf('x'.repeat(900)).length).toBe(500);
  });

  it('reads chat ids only from claude.ai chat URLs', () => {
    const id = '0f3c2a1b-1111-4222-8333-444455556666';
    expect(chatIdFromUrl(`https://claude.ai/chat/${id}`)).toBe(id);
    expect(chatIdFromUrl(`https://example.com/chat/${id}`)).toBeNull();
    expect(chatIdFromUrl('https://claude.ai/new')).toBeNull();
  });
});

describe('textsMatch with extra rendered text', () => {
  const md = 'Do flags pehle: Salary "₹2L – ₹2.5L" dikh raha hai, jo shayad monthly hai. Confirm karo.';
  it('ignores the hidden label and a thinking summary before the answer', () => {
    const dom = 'Claude responded: Do flags pehle:\nChecking the posted salary range for a likely error.\nDo flags pehle: Salary "₹2L – ₹2.5L" dikh raha hai, jo shayad monthly hai. Confirm karo.';
    expect(textsMatch(dom, md)).toBe(true);
  });
  it('still rejects a different answer that shares common words', () => {
    const other = 'Claude responded: Salary range check karne ke liye pehle company ka size dekho aur role ka level.';
    expect(textsMatch(other, md)).toBe(false);
  });
  it('handles very short answers as a phrase', () => {
    expect(textsMatch('Claude responded: Haan, bilkul.', 'Haan, bilkul.')).toBe(true);
    expect(textsMatch('Nahi yaar, abhi nahi', 'Haan, bilkul.')).toBe(false);
  });
});
