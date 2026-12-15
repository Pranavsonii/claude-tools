// Default shortcuts, per platform. On Mac, Chrome's "Alt" is the Option key, which types
// characters (Option+C is "ç") and moves through text (Option+↑/↓), so Mac uses Control+Shift.
// The command keys themselves are in manifest.json; people can change them at
// chrome://extensions/shortcuts, so these are the defaults shown in tooltips and hints.

const nav = typeof navigator === 'undefined' ? undefined : navigator;
export const IS_MAC = /Mac/i.test(
  (nav as (Navigator & { userAgentData?: { platform?: string } }) | undefined)?.userAgentData?.platform ?? nav?.platform ?? nav?.userAgent ?? '',
);

export const KEYS = IS_MAC
  ? { pin: '⌃⇧P', fold: '⌃⇧C', prevNext: '⌃⇧↑ / ↓', panel: '⌃⇧O' }
  : { pin: 'Alt+P', fold: 'Alt+C', prevNext: 'Alt+↑ / ↓', panel: 'Alt+Shift+P' };

/** The in-page fold-all shortcut (not a Chrome command, so it's matched here). */
export function isFoldAllKey(e: KeyboardEvent): boolean {
  if (e.code !== 'KeyC' || e.metaKey) return false;
  return IS_MAC ? e.ctrlKey && e.shiftKey && !e.altKey : e.altKey && !e.ctrlKey && !e.shiftKey;
}
