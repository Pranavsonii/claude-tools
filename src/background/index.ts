import type { PendingJump, ToBackground, ToContent, ToPanel } from '../shared/types';

// Toolbar icon opens the side panel.
chrome.runtime.onInstalled.addListener(() => {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => undefined);
});

// Open side panels report in over a port named "sidepanel:<windowId>", so Alt+Shift+P can toggle.
const panels = new Map<number, chrome.runtime.Port>();
chrome.runtime.onConnect.addListener((port) => {
  const m = port.name.match(/^sidepanel:(\d+)$/);
  if (!m) return;
  const windowId = Number(m[1]);
  panels.set(windowId, port);
  port.onDisconnect.addListener(() => {
    if (panels.get(windowId) === port) panels.delete(windowId);
  });
});

async function activeClaudeTab(tab?: chrome.tabs.Tab): Promise<chrome.tabs.Tab | undefined> {
  const t = tab?.id !== undefined ? tab : (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
  return t?.url?.startsWith('https://claude.ai/') ? t : undefined;
}

function sendToTab(tabId: number, msg: ToContent): void {
  chrome.tabs.sendMessage(tabId, msg).catch(() => undefined);
}

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'toggle-side-panel') {
    const windowId = tab?.windowId;
    if (windowId === undefined) return;
    const port = panels.get(windowId);
    if (port) port.postMessage({ type: 'close' } satisfies ToPanel);
    // open() must run synchronously inside the command's user gesture — no await before it.
    else chrome.sidePanel.open({ windowId }).catch(() => undefined);
    return;
  }

  void activeClaudeTab(tab).then((t) => {
    if (t?.id === undefined) return;
    if (command === 'toggle-pin') sendToTab(t.id, { type: 'toggle-pin-center' });
    else if (command === 'prev-pin') sendToTab(t.id, { type: 'step-pin', dir: -1 });
    else if (command === 'next-pin') sendToTab(t.id, { type: 'step-pin', dir: 1 });
  });
});

// Cross-chat jump: the side panel stores { chatId, pinId } in storage.session and navigates;
// the content script in the freshly loaded chat asks for it here (content scripts can't read
// storage.session by default).
chrome.runtime.onMessage.addListener((msg: ToBackground, sender, sendResponse) => {
  if (msg.type === 'badge') {
    // Pin count for the chat open in that tab, on the toolbar icon.
    const tabId = sender.tab?.id;
    if (tabId !== undefined) {
      void chrome.action.setBadgeText({ tabId, text: msg.count ? String(msg.count) : '' }).catch(() => undefined);
      void chrome.action.setBadgeBackgroundColor({ tabId, color: '#d97757' }).catch(() => undefined);
      void chrome.action.setBadgeTextColor?.({ tabId, color: '#ffffff' })?.catch(() => undefined);
    }
    return false;
  }
  if (msg.type !== 'consume-pending-jump') return false;
  void (async () => {
    const { pendingJump } = (await chrome.storage.session.get('pendingJump')) as { pendingJump?: PendingJump };
    if (pendingJump && pendingJump.chatId === msg.chatId && Date.now() - pendingJump.ts < 60_000) {
      await chrome.storage.session.remove('pendingJump');
      sendResponse(pendingJump.pinId);
    } else {
      sendResponse(null);
    }
  })();
  return true;
});
