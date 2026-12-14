import { URLS } from '../selectors';
import { CHATS_KEY, getAllPins, getChats, PIN_PREFIX, removePin, updatePin } from '../shared/storage';
import { DEFAULT_SETTINGS, getSettings, onSettingsChanged, setSetting, SETTING_LABELS, type Settings } from '../shared/settings';
import { STATUS_TEXT, type PinStatus } from '../shared/status';
import {
  JUMP_FAILURE_TEXT,
  type ChatMeta,
  type JumpResult,
  type PendingJump,
  type Pin,
  type PinStatusReport,
  type ToContent,
  type ToPanel,
} from '../shared/types';
import { chatIdFromUrl, formatDate } from '../shared/util';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const tabChat = $<HTMLButtonElement>('tab-chat');
const tabAll = $<HTMLButtonElement>('tab-all');
const tabSettings = $<HTMLButtonElement>('tab-settings');
const search = $<HTMLInputElement>('search');
const list = $<HTMLElement>('list');
const statusEl = $<HTMLElement>('status');

const ui = {
  view: 'chat' as 'chat' | 'all' | 'settings',
  settings: { ...DEFAULT_SETTINGS } as Settings,
  query: '',
  tab: undefined as chrome.tabs.Tab | undefined,
  pins: {} as Record<string, Pin[]>,
  chats: {} as Record<string, ChatMeta>,
  /** Per-pin message from the last failed jump. */
  flags: new Map<string, string>(),
  renaming: null as string | null,
  /** Live pin statuses reported by the open chat's tab. */
  status: { chatId: null as string | null, map: {} as Record<string, PinStatus> },
};

// ---------- data ----------

async function loadData(): Promise<void> {
  [ui.pins, ui.chats] = await Promise.all([getAllPins(), getChats()]);
}

async function loadTab(): Promise<void> {
  [ui.tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const tabId = ui.tab?.id;
  if (tabId === undefined || !currentChatId()) return;
  try {
    const rep = await chrome.tabs.sendMessage<ToContent, PinStatusReport>(tabId, { type: 'get-pin-status' });
    if (rep) ui.status = { chatId: rep.chatId, map: rep.statuses };
  } catch {
    /* content script not ready yet; it reports when it is */
  }
}

function statusOf(pin: Pin): PinStatus {
  return ui.status.chatId === pin.chatId ? (ui.status.map[pin.id] ?? 'unknown') : 'unknown';
}

const currentChatId = () => chatIdFromUrl(ui.tab?.url);

function matches(pin: Pin, q: string): boolean {
  if (!q) return true;
  const hay = `${pin.title} ${pin.excerpt}`.toLowerCase();
  return q.split(/\s+/).every((t) => hay.includes(t));
}

// ---------- status ----------

let statusTimer = 0;
function setStatus(text: string, kind: 'warn' | 'info' = 'warn', ms = 6000): void {
  statusEl.textContent = text;
  statusEl.className = kind;
  clearTimeout(statusTimer);
  if (text) statusTimer = window.setTimeout(() => (statusEl.textContent = ''), ms);
}

// ---------- actions ----------

async function openPin(pin: Pin): Promise<void> {
  const tab = ui.tab;
  if (tab?.id !== undefined && currentChatId() === pin.chatId) {
    try {
      const res = await chrome.tabs.sendMessage<ToContent, JumpResult>(tab.id, { type: 'jump', pinId: pin.id });
      if (res?.ok) ui.flags.delete(pin.id);
      else if (res) ui.flags.set(pin.id, JUMP_FAILURE_TEXT[res.reason]);
      render();
    } catch {
      setStatus('Reload the claude.ai tab so Claude Pins can connect to it.');
    }
    return;
  }

  // Another chat: remember the target, navigate, and let the content script jump once loaded.
  const pending: PendingJump = { chatId: pin.chatId, pinId: pin.id, ts: Date.now() };
  await chrome.storage.session.set({ pendingJump: pending });
  const url = URLS.chatUrl(pin.chatId);
  if (tab?.id !== undefined && tab.url?.startsWith('https://claude.ai/')) await chrome.tabs.update(tab.id, { url });
  else await chrome.tabs.create({ url });
  setStatus('Opening chat…', 'info', 3000);
}

async function copyMarkdown(pin: Pin): Promise<void> {
  try {
    await navigator.clipboard.writeText(pin.markdown ?? pin.excerpt);
    setStatus(pin.markdown ? 'Copied as Markdown' : 'Copied excerpt (full text unavailable)', 'info', 2500);
  } catch {
    setStatus('Copy failed — click inside the panel and try again.');
  }
}

async function unpin(pin: Pin): Promise<void> {
  await removePin(pin.chatId, pin.id);
  ui.flags.delete(pin.id);
}

function startRename(pin: Pin, li: HTMLElement): void {
  ui.renaming = pin.id;
  const titleBtn = li.querySelector('.title') as HTMLElement;
  const input = document.createElement('input');
  input.className = 'rename-input';
  input.value = pin.title;
  input.setAttribute('aria-label', 'Pin title');
  titleBtn.replaceWith(input);
  input.focus();
  input.select();

  let done = false;
  const finish = async (save: boolean) => {
    if (done) return;
    done = true;
    ui.renaming = null;
    const title = input.value.trim();
    if (save && title && title !== pin.title) await updatePin(pin.chatId, pin.id, { title, customTitle: true });
    else render();
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') void finish(true);
    if (e.key === 'Escape') void finish(false);
  });
  input.addEventListener('blur', () => void finish(true));
}

// ---------- rendering ----------

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function actionBtn(label: string, icon: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', { type: 'button', title: label, textContent: icon });
  b.setAttribute('aria-label', label);
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });
  return b;
}

function pinItem(pin: Pin): HTMLLIElement {
  const li = el('li', { className: 'pin' });
  const title = el('button', { className: 'title', type: 'button', textContent: pin.title, title: 'Jump to this response' });
  title.addEventListener('click', () => void openPin(pin));

  const actions = el(
    'div',
    { className: 'actions' },
    actionBtn('Rename', '✎', () => startRename(pin, li)),
    actionBtn('Copy as Markdown', '⧉', () => void copyMarkdown(pin)),
    actionBtn('Unpin', '✕', () => void unpin(pin)),
  );

  const meta = el('div', { className: 'meta' }, `Pinned ${formatDate(pin.createdAt)}`);
  const st = statusOf(pin);
  const stale = st === 'other-branch' || st === 'missing';
  const flag = stale ? STATUS_TEXT[st] : ui.flags.get(pin.id);
  if (flag) meta.append(el('span', { className: 'flag', textContent: flag }));
  if (stale) li.classList.add('stale');

  li.append(title, actions, el('div', { className: 'excerpt', textContent: pin.excerpt }), meta);
  return li;
}

function empty(text: string): HTMLElement {
  return el('div', { className: 'empty', textContent: text });
}

function renderChat(q: string): void {
  const chatId = currentChatId();
  if (!chatId) return void list.replaceChildren(empty('Open a chat on claude.ai to see its pins.'));
  const pins = (ui.pins[chatId] ?? []).filter((p) => matches(p, q)).sort((a, b) => a.messageIndex - b.messageIndex);
  if (!pins.length) {
    return void list.replaceChildren(
      empty(q ? 'No pins match your search.' : 'No pins in this chat yet. Hover a response and click 📌, or press Alt+P.'),
    );
  }
  list.replaceChildren(el('ul', {}, ...pins.map(pinItem)));
}

function renderAll(q: string): void {
  const groups = Object.entries(ui.pins)
    .map(([chatId, pins]) => ({ chatId, pins: pins.filter((p) => matches(p, q)) }))
    .filter((g) => g.pins.length)
    .sort((a, b) => Math.max(...b.pins.map((p) => p.createdAt)) - Math.max(...a.pins.map((p) => p.createdAt)));

  if (!groups.length) return void list.replaceChildren(empty(q ? 'No pins match your search.' : 'No pins yet.'));

  list.replaceChildren(
    ...groups.map(({ chatId, pins }) => {
      const meta = ui.chats[chatId];
      const heading = el('h3', {}, meta?.title || pins[0].chatTitle || 'Untitled chat');
      if (meta?.unavailable) heading.append(el('span', { className: 'flag', textContent: 'chat unavailable' }));
      const sorted = [...pins].sort((a, b) => a.messageIndex - b.messageIndex);
      return el('section', {}, heading, el('ul', {}, ...sorted.map(pinItem)));
    }),
  );
}

function renderSettings(): void {
  const rows = SETTING_LABELS.map(({ key, label, hint }) => {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = ui.settings[key];
    input.setAttribute('role', 'switch');
    input.addEventListener('change', () => void setSetting(key, input.checked));
    const row = el('label', { className: 'setting' }, el('span', { className: 'name', textContent: label }), input);
    if (hint) row.append(el('span', { className: 'hint', textContent: hint }));
    return row;
  });
  list.replaceChildren(
    el(
      'div',
      { className: 'settings' },
      el('h2', { textContent: 'Show on claude.ai' }),
      ...rows,
      el('p', { className: 'about', textContent: 'Pins and settings stay in this browser. Shortcuts can be changed at chrome://extensions/shortcuts.' }),
    ),
  );
}

function render(): void {
  if (ui.renaming) return; // don't clobber an open rename field
  tabChat.setAttribute('aria-selected', String(ui.view === 'chat'));
  tabAll.setAttribute('aria-selected', String(ui.view === 'all'));
  tabSettings.setAttribute('aria-pressed', String(ui.view === 'settings'));
  search.hidden = ui.view === 'settings';
  const q = ui.query.trim().toLowerCase();
  if (ui.view === 'settings') renderSettings();
  else if (ui.view === 'chat') renderChat(q);
  else renderAll(q);
}

// ---------- wiring ----------

tabChat.addEventListener('click', () => ((ui.view = 'chat'), render()));
tabAll.addEventListener('click', () => ((ui.view = 'all'), render()));
let lastListView: 'chat' | 'all' = 'chat';
tabSettings.addEventListener('click', () => {
  if (ui.view === 'settings') ui.view = lastListView;
  else {
    lastListView = ui.view;
    ui.view = 'settings';
  }
  render();
});
onSettingsChanged((s) => {
  ui.settings = s;
  if (ui.view === 'settings') render();
});
search.addEventListener('input', () => ((ui.query = search.value), render()));

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (Object.keys(changes).some((k) => k.startsWith(PIN_PREFIX) || k === CHATS_KEY)) void loadData().then(render);
});

const refreshTab = () => void loadTab().then(render);

// The open chat's tab reports pin statuses whenever its conversation data changes.
chrome.runtime.onMessage.addListener((msg: PinStatusReport, sender) => {
  if (msg?.type !== 'pin-status' || sender.tab?.id !== ui.tab?.id) return;
  ui.status = { chatId: msg.chatId, map: msg.statuses };
  render();
});
chrome.tabs.onActivated.addListener(refreshTab);
chrome.tabs.onUpdated.addListener((_id, info, tab) => {
  if (tab.active && (info.url || info.status === 'complete')) refreshTab();
});
chrome.windows.onFocusChanged.addListener(refreshTab);

// Let the background know this panel is open (for Alt+Shift+P toggle).
void chrome.windows.getCurrent().then((w) => {
  const port = chrome.runtime.connect({ name: `sidepanel:${w.id}` });
  port.onMessage.addListener((msg: ToPanel) => {
    if (msg.type === 'close') window.close();
  });
});

void Promise.all([loadData(), loadTab(), getSettings().then((s) => (ui.settings = s))]).then(render);
