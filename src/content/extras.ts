import { KEYS } from '../shared/keys';
// Two small overlay components:
// - MarkerTrack: pin ticks along the chat's scrollbar, clickable.
// - Gauge: a compact pill above the reply box with context size and usage rings; details on hover.

import { formatReset, formatTokens, level, type UsageWindow } from '../shared/usage';
import { ACCENT, type Overlay } from './overlay';

// ---------------------------------------------------------------- scrollbar markers

export interface Marker {
  id: string;
  title: string;
  /** Position in the chat, 0 (top) … 1 (bottom). */
  frac: number;
}

const TRACK_CSS = `
.track { position: fixed; display: none; width: 14px; pointer-events: none; }
.track.show { display: block; }
.tick {
  position: absolute; right: 2px; width: 10px; height: 4px; margin-top: -2px; padding: 0;
  border: 0; border-radius: 2px; background: ${ACCENT}; opacity: .85;
  pointer-events: auto; cursor: pointer; transition: transform .1s ease, opacity .1s ease;
}
.tick:hover, .tick:focus-visible { transform: scaleX(1.4) scaleY(1.6); opacity: 1; outline: none; }
`;

export class MarkerTrack {
  private track = document.createElement('div');
  private markers: Marker[] = [];
  private frameFn: (() => DOMRect | null) | null = null;

  constructor(
    private overlay: Overlay,
    private onJump: (id: string) => void,
  ) {
    this.track.className = 'track';
    this.track.setAttribute('aria-label', 'Pins in this chat');
    overlay.mount(TRACK_CSS, this.track);
    overlay.onLayout(() => this.layout());
  }

  /** `frame` returns the chat scroll area's rect (the track runs along its right edge). */
  set(markers: Marker[], frame: (() => DOMRect | null) | null): void {
    this.frameFn = frame;
    const same =
      markers.length === this.markers.length &&
      markers.every((m, i) => m.id === this.markers[i].id && Math.abs(m.frac - this.markers[i].frac) < 0.002 && m.title === this.markers[i].title);
    this.markers = markers;
    if (!same) {
      this.track.replaceChildren(
        ...markers.map((m) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'tick';
          b.title = m.title;
          b.setAttribute('aria-label', `Jump to pin: ${m.title}`);
          b.style.top = `${(m.frac * 100).toFixed(2)}%`;
          b.addEventListener('click', (e) => {
            e.stopPropagation();
            this.onJump(m.id);
          });
          return b;
        }),
      );
    }
    this.overlay.requestLayout();
  }

  private layout(): void {
    const r = this.markers.length && this.frameFn ? this.frameFn() : null;
    if (!r || r.height < 100) return void this.track.classList.remove('show');
    // Inset by the arrow-button area so ticks line up with the scrollbar's travel.
    Object.assign(this.track.style, { top: `${r.top + 4}px`, height: `${r.height - 8}px`, left: `${r.right - 16}px` });
    this.track.classList.add('show');
  }
}

// ---------------------------------------------------------------- usage / context gauge

export interface GaugeData {
  context?: { used: number; window: number };
  usage: UsageWindow[];
}

const GAUGE_CSS = `
.gauge {
  position: fixed; display: none; align-items: center; gap: 8px; height: 24px; padding: 0 8px;
  border-radius: 12px; border: 1px solid var(--border); background: var(--bg); color: var(--muted);
  font: 12px/1 system-ui, sans-serif; font-variant-numeric: tabular-nums;
  pointer-events: auto; cursor: default; opacity: .72; transition: opacity .15s ease;
}
.gauge.show { display: flex; }
.gauge:hover, .gauge:focus-visible, .gauge.open { opacity: 1; outline: none; }
.gauge .gseg { display: flex; align-items: center; gap: 4px; }
.ring { transform: rotate(-90deg); flex: none; }
.ring .bg { stroke: var(--seg); }
.ring .fg { stroke: ${ACCENT}; }
.ok .ring .fg { stroke: #7c9a6d; }
.warn .ring .fg { stroke: #d9a440; }
.high .ring .fg { stroke: #d6513e; }
.high .val { color: #d6513e; }
.gauge .gsegs { display: flex; align-items: center; gap: 8px; outline: none; }
.gauge .gsegs:empty { display: none; }
.gauge .gfold {
  display: none; align-items: center; justify-content: center; width: 22px; height: 20px; margin-right: -4px;
  border: 0; border-radius: 8px; background: none; color: inherit; cursor: pointer; padding: 0;
}
.gauge .gfold.show { display: flex; }
.gauge .gsegs:not(:empty) + .gfold.show { border-left: 1px solid var(--border); border-radius: 0 8px 8px 0; padding-left: 4px; width: 26px; }
.gauge .gfold:hover { color: var(--fg); }
.gauge .gfold.on { color: ${ACCENT}; }
.gauge .gfold:focus-visible { outline: 2px solid ${ACCENT}; outline-offset: 1px; }
.gpop {
  position: fixed; display: none; min-width: 230px; padding: 10px 12px; box-sizing: border-box;
  border-radius: 10px; border: 1px solid var(--border); background: var(--bg); color: var(--fg);
  box-shadow: 0 8px 24px rgba(0,0,0,.18); font: 12px/1.45 system-ui, sans-serif; pointer-events: none;
}
.gpop.show { display: block; }
.gpop .row { display: grid; grid-template-columns: auto 1fr; gap: 2px 10px; align-items: center; margin: 4px 0; }
.gpop .name { font-weight: 600; }
.gpop .num { text-align: right; font-variant-numeric: tabular-nums; }
.gpop .gbar { grid-column: 1 / -1; height: 4px; border-radius: 2px; background: var(--seg); overflow: hidden; }
.gpop .gbar i { display: block; height: 100%; background: #7c9a6d; }
.gpop .gbar i.warn { background: #d9a440; }
.gpop .gbar i.high { background: #d6513e; }
.gpop .sub { grid-column: 1 / -1; color: var(--muted); font-size: 11px; }
.gpop .foot { margin-top: 6px; color: var(--muted); font-size: 11px; }
`;

const ring = (pct: number) => {
  const r = 5.5;
  const c = 2 * Math.PI * r;
  const on = (Math.max(0, Math.min(100, pct)) / 100) * c;
  return `<svg class="ring" viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
    <circle class="bg" cx="7" cy="7" r="${r}" fill="none" stroke-width="2.2"/>
    <circle class="fg" cx="7" cy="7" r="${r}" fill="none" stroke-width="2.2" stroke-linecap="round"
      stroke-dasharray="${on.toFixed(2)} ${c.toFixed(2)}"/>
  </svg>`;
};

export interface GaugeFold {
  all: boolean;
  onToggle: () => void;
}

const FOLD_ALL_ICON = (all: boolean) => `
<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor"
  stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  ${all ? '<path d="M7 9l5-5 5 5"/><path d="M7 15l5 5 5-5"/>' : '<path d="M7 4l5 5 5-5"/><path d="M7 20l5-5 5 5"/>'}
</svg>`;

export class Gauge {
  private pill = document.createElement('div');
  private segs = document.createElement('span');
  private foldBtn = document.createElement('button');
  private pop = document.createElement('div');
  private data: GaugeData = { usage: [] };
  private fold: GaugeFold | null = null;
  private anchorFn: (() => DOMRect | null) | null = null;
  private open = false;

  constructor(private overlay: Overlay) {
    this.pill.className = 'gauge';
    this.segs.className = 'gsegs';
    this.segs.tabIndex = 0;
    this.segs.setAttribute('role', 'status');
    this.foldBtn.type = 'button';
    this.foldBtn.className = 'gfold';
    this.foldBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.fold?.onToggle();
    });
    this.pill.append(this.segs, this.foldBtn);
    this.pop.className = 'gpop';
    overlay.mount(GAUGE_CSS, this.pill, this.pop);
    overlay.onLayout(() => this.layout());

    const show = (v: boolean) => {
      this.open = v;
      this.pill.classList.toggle('open', v);
      this.renderPop();
      this.overlay.requestLayout();
    };
    // The usage card opens from the rings only, not from the collapse toggle.
    this.segs.addEventListener('pointerenter', () => show(true));
    this.segs.addEventListener('pointerleave', () => show(false));
    this.segs.addEventListener('focus', () => show(true));
    this.segs.addEventListener('blur', () => show(false));
  }

  /** `anchor` returns the reply box's rect; the pill sits just above its right edge. */
  set(data: GaugeData, anchor: (() => DOMRect | null) | null, fold: GaugeFold | null = null): void {
    this.data = data;
    this.fold = fold;
    this.foldBtn.classList.toggle('show', !!fold);
    this.foldBtn.classList.toggle('on', !!fold?.all);
    this.foldBtn.innerHTML = fold ? FOLD_ALL_ICON(fold.all) : '';
    const label = fold?.all ? `Expand all responses (${KEYS.fold})` : `Collapse all responses — show only questions (${KEYS.fold})`;
    this.foldBtn.title = label;
    this.foldBtn.setAttribute('aria-label', label);
    this.foldBtn.setAttribute('aria-pressed', String(!!fold?.all));
    this.anchorFn = anchor;
    this.renderPill();
    if (this.open) this.renderPop();
    this.overlay.requestLayout();
  }

  private renderPill(): void {
    const { context, usage } = this.data;
    const parts: string[] = [];
    const aria: string[] = [];
    if (context) {
      const pct = (context.used / context.window) * 100;
      parts.push(`<span class="gseg ${level(pct)}">${ring(pct)}<span class="val">${formatTokens(context.used)}</span></span>`);
      aria.push(`context about ${formatTokens(context.used)} of ${formatTokens(context.window)} tokens`);
    }
    const primary = usage[0];
    if (primary) {
      parts.push(`<span class="gseg ${level(primary.pct)}">${ring(primary.pct)}<span class="val">${Math.round(primary.pct)}%</span></span>`);
      aria.push(`${primary.label} usage ${Math.round(primary.pct)}%`);
    }
    this.segs.innerHTML = parts.join('');
    this.segs.setAttribute('aria-label', aria.join(', '));
    this.segs.dataset.empty = parts.length ? '' : '1';
    this.pill.dataset.empty = parts.length || this.fold ? '' : '1';
  }

  private renderPop(): void {
    this.pop.classList.toggle('show', this.open && !this.segs.dataset.empty);
    if (!this.open) return;
    const rows: string[] = [];
    const { context, usage } = this.data;
    const esc = (t: string) => t.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
    if (context) {
      const pct = (context.used / context.window) * 100;
      rows.push(`<div class="row"><span class="name">Context</span><span class="num">≈${formatTokens(context.used)} / ${formatTokens(context.window)}</span>
        <span class="gbar"><i class="${level(pct)}" style="width:${Math.min(100, pct).toFixed(1)}%"></i></span>
        <span class="sub">Estimate of this branch's text; files and tool output not counted</span></div>`);
    }
    for (const w of usage) {
      rows.push(`<div class="row"><span class="name">${esc(w.label)}</span><span class="num">${Math.round(w.pct)}%</span>
        <span class="gbar"><i class="${level(w.pct)}" style="width:${w.pct.toFixed(1)}%"></i></span>
        ${w.resetsAt ? `<span class="sub">${esc(formatReset(w.resetsAt))}</span>` : ''}</div>`);
    }
    if (!usage.length) rows.push('<div class="foot">Usage limits unavailable</div>');
    this.pop.innerHTML = rows.join('');
  }

  private layout(): void {
    const r = this.anchorFn && !this.pill.dataset.empty ? this.anchorFn() : null;
    if (!r) {
      this.pill.classList.remove('show');
      this.pop.classList.remove('show');
      return;
    }
    this.pill.classList.add('show');
    const right = Math.max(8, innerWidth - r.right);
    const top = r.top - 30;
    Object.assign(this.pill.style, { top: `${top}px`, right: `${right}px`, left: 'auto' });
    if (this.open) {
      const h = this.pop.offsetHeight || 120;
      Object.assign(this.pop.style, { top: `${top - h - 6}px`, right: `${right}px`, left: 'auto' });
    }
  }
}
