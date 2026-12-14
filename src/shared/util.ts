import { URLS } from '../selectors';

/** Lowercase, collapse whitespace. */
export function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

/** FNV-1a 32-bit hash of the first 300 normalized chars, as hex. */
export function textHash(text: string): string {
  const s = normalize(text).slice(0, 300);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Strip common Markdown syntax to get readable plain text. */
export function markdownToPlain(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```\w*\n?/g, ''))
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/\|/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function truncate(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
}

/** First Markdown heading, else the first ~60 chars of text. */
export function titleFromMarkdown(md: string): string {
  const heading = md.match(/^#{1,6}\s+(.+?)\s*#*\s*$/m);
  if (heading) return truncate(markdownToPlain(heading[1]), 80);
  return titleFromText(markdownToPlain(md));
}

export function titleFromText(text: string): string {
  return truncate(text, 60) || 'Untitled response';
}

export function excerptOf(plain: string): string {
  return truncate(plain, 500);
}

export function chatIdFromPath(pathname: string): string | null {
  return pathname.match(URLS.chatPath)?.[1]?.toLowerCase() ?? null;
}

export function chatIdFromUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname !== 'claude.ai') return null;
    return chatIdFromPath(u.pathname);
  } catch {
    return null;
  }
}

export function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
