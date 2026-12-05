import { describeApiError } from './api-errors';
import { previewTableCell, previewTableHead } from '../components/ui/variants';
import { choose, display, getCatalog, getPreview, previewPath, type Dataset, type Row } from './api';

import { datasetTransition } from './transition-names';
import { componentLocale, countLabel, datasetHref, number, t } from './i18n';

type Preview = { dataset: Dataset; rows: Row[] };
let saved: { previews: Preview[]; index: number; paused: boolean; at: number } | undefined;
class LivePreview extends HTMLElement {
  private get locale() { return componentLocale(this); }
  private get m() { return t(this.locale); }
  private controller?: AbortController;
  private timer?: number;
  private previews: Preview[] = [];
  private index = 0;
  private paused = false;
  private hovering = false;
  private focused = false;
  private media = matchMedia('(prefers-reduced-motion: reduce)');
  private el<T extends HTMLElement = HTMLElement>(selector: string): T { return this.querySelector<T>(selector)!; }

  connectedCallback() {
    if (this.controller) return;
    const controller = this.controller = new AbortController();
    const { signal } = controller;
    this.paused = this.media.matches;
    this.hovering = false;
    this.focused = false;
    this.el('[data-prev]').addEventListener('click', () => this.move(-1), { signal });
    this.el('[data-next]').addEventListener('click', () => this.move(1), { signal });
    this.el('[data-pause]').addEventListener('click', () => { this.paused = !this.paused; this.sync(); }, { signal });
    this.el('[data-retry]').addEventListener('click', () => void this.load(signal), { signal });
    this.addEventListener('mouseenter', () => { this.hovering = true; this.sync(); }, { signal });
    this.addEventListener('mouseleave', () => { this.hovering = false; this.sync(); }, { signal });
    this.addEventListener('focusin', () => { this.focused = true; this.sync(); }, { signal });
    this.addEventListener('focusout', event => { if (!(event.relatedTarget instanceof Node) || !this.contains(event.relatedTarget)) { this.focused = false; this.sync(); } }, { signal });
    this.media.addEventListener('change', event => { if (event.matches) this.paused = true; this.sync(); }, { signal });
    document.addEventListener('visibilitychange', () => this.sync(), { signal });
    if (saved && Date.now() - saved.at < 60_000) {
      this.previews = saved.previews;
      this.index = saved.index;
      this.paused = saved.paused || this.media.matches;
      this.render(false); this.sync();
    } else void this.load(signal);
  }
  disconnectedCallback() {
    if (this.previews.length) saved = { previews: this.previews, index: this.index, paused: this.paused, at: Date.now() };
    this.controller?.abort();
    this.controller = undefined;
    window.clearInterval(this.timer);
    this.timer = undefined;
  }
  private state(message: string, retry = false) {
    this.el('[data-message]').textContent = message;
    this.el('[data-status]').hidden = false;
    this.el('[data-retry]').hidden = !retry;
    this.el('[data-table-wrap]').hidden = true;
    this.el('[data-endpoint]').hidden = true;
    this.el('[data-controls]').hidden = true;
    this.el('[data-hint]').hidden = false;
    this.el('[data-dots]').replaceChildren();
    this.el('[data-position]').textContent = '';
    this.el('[data-title]').textContent = this.m.discover;
    this.el('[data-title]').style.removeProperty('view-transition-name');
    this.el('[data-title]').removeAttribute('title');
    this.el('[data-title]').removeAttribute('href');
    this.el('[data-rows]').textContent = '';
  }
  private async load(signal: AbortSignal) {
    this.previews = [];
    this.index = 0;
    this.sync();
    this.state(this.m.loading);
    try {
      const catalog = await getCatalog();
      if (signal.aborted) return;
      const selection = choose(catalog.datasets.filter(d => d.preview !== false && d.row_count > 0 && d.columns.length > 0), 5);
      if (!selection.length) { this.state(this.m.empty); return; }
      const results = await Promise.allSettled(selection.map(async dataset => {
        const page = await getPreview(dataset.id, signal);
        if (!Array.isArray(page.data) || !page.data.length) throw new Error('No preview records');
        return { dataset, rows: page.data.slice(0, 5) };
      }));
      if (signal.aborted) return;
      this.previews = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
      if (!this.previews.length) { this.state(this.m.unavailable, true); return; }
      this.render();
      this.sync();
    } catch (error) {
      if (!signal.aborted) {
        const { message, retry } = describeApiError(error, this.m);
        this.state(message, retry);
      }
    }
  }
  private move(offset: number) {
    if (this.previews.length < 2) return;
    this.index = (this.index + offset + this.previews.length) % this.previews.length;
    this.render();
    this.sync();
  }
  private sync() {
    window.clearInterval(this.timer);
    this.timer = undefined;
    const pause = this.el('[data-pause]');
    pause.querySelector('[data-play-icon]')?.classList.toggle('hidden', !this.paused);
    pause.querySelector('[data-pause-icon]')?.classList.toggle('hidden', this.paused);
    pause.setAttribute('aria-label', this.paused ? this.m.play : this.m.pause);
    pause.removeAttribute('aria-pressed');
    if (this.controller && this.previews.length > 1 && !this.paused && !this.hovering && !this.focused && !document.hidden) {
      this.timer = window.setInterval(() => this.move(1), 5000);
    }
  }
  private render(animate = true) {
    const { dataset, rows } = this.previews[this.index];
    const columns = dataset.columns.slice(0, 4).map(column => column.name);
    this.el('[data-title]').textContent = dataset.title;
    datasetTransition(this.el('[data-title]'), dataset.id);
    this.el('[data-title]').title = dataset.title;
    this.el<HTMLAnchorElement>('[data-title]').href = datasetHref(this.locale, dataset.id);
    this.el('[data-rows]').textContent = countLabel(this.locale, dataset.row_count);
    const endpoint = this.el<HTMLAnchorElement>('[data-endpoint]');
    endpoint.href = previewPath(dataset.id);
    endpoint.hidden = false;
    this.el('[data-path]').textContent = previewPath(dataset.id);
    this.el('[data-status]').hidden = true;
    const table = this.el<HTMLTableElement>('[data-table]');
    const thead = document.createElement('thead');
    const header = thead.insertRow();
    for (const column of columns) {
      const th = document.createElement('th');
      th.className = previewTableHead; th.scope = 'col'; th.dir = 'auto'; th.textContent = column; th.title = column;
      header.append(th);
    }
    const tbody = document.createElement('tbody');
    for (const row of rows) {
      const tr = tbody.insertRow();
      for (const column of columns) {
        const td = tr.insertCell(); td.className = previewTableCell;
        const text = display(row[column]);
        td.textContent = text; td.title = text; td.dir = 'auto';
      }
    }
    table.replaceChildren(thead, tbody);
    const wrap = this.el('[data-table-wrap]');
    wrap.hidden = false;
    wrap.removeAttribute('data-preview-animate');
    if (animate && !this.media.matches) {
      void wrap.offsetWidth; // Restart the CSS animation for each new preview.
      wrap.setAttribute('data-preview-animate', '');
    }
    const dots = this.previews.map((_, i) => {
      const dot = document.createElement('span');
      dot.className = i === this.index ? 'h-1.5 w-5 rounded-full bg-primary' : 'size-1.5 rounded-full bg-muted-foreground/30';
      return dot;
    });
    this.el('[data-dots]').replaceChildren(...dots);
    this.el('[data-position]').textContent = `${number(this.locale, this.index + 1)} / ${number(this.locale, this.previews.length)}`;
    this.el('[data-controls]').hidden = this.previews.length < 2;
    this.el('[data-hint]').hidden = this.previews.length > 1;
  }
}
if (!customElements.get('live-preview')) customElements.define('live-preview', LivePreview);
