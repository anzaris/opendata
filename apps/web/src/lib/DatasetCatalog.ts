import { describeApiError } from './api-errors';
import { cachedCatalog, getCatalog, type Dataset } from './api';
import { datasetTransition } from './transition-names';
import { componentLocale, datasetHref, number, countLabel, t } from './i18n';
class DatasetCatalog extends HTMLElement {
  private controller?: AbortController;
  private datasets?: Dataset[];
  private get locale() { return componentLocale(this); }
  private get m() { return t(this.locale); }
  private el<T extends HTMLElement = HTMLElement>(s: string): T { return this.querySelector<T>(s)!; }
  connectedCallback() {
    if (this.controller) return;
    const { signal } = this.controller = new AbortController();
    for (const selector of ['[data-search]', '[data-publisher]', '[data-sort]']) {
      this.el(selector).addEventListener(selector === '[data-search]' ? 'input' : 'change', () => this.render(), { signal });
    }
    this.el('[data-clear]').addEventListener('click', () => {
      this.el<HTMLInputElement>('[data-search]').value = '';
      this.el<HTMLSelectElement>('[data-publisher]').value = '';
      this.el<HTMLSelectElement>('[data-sort]').value = 'title';
      this.render();
    }, { signal });
    this.el('[data-retry]').addEventListener('click', () => void this.load(signal), { signal });
    void this.load(signal);
  }
  disconnectedCallback() { this.controller?.abort(); this.controller = undefined; }
  private state(message: string, retry = false) {
    this.el('[data-status]').hidden = false;
    this.el('[data-message]').textContent = message;
    this.el('[data-retry]').hidden = !retry;
    this.el('[data-grid]').hidden = true;
  }
  private async load(signal: AbortSignal) {
    this.datasets = undefined;
    this.el('[data-count]').textContent = '';
    this.state(this.m.loading);
    try {
      const catalogue = cachedCatalog() ?? await getCatalog();
      if (signal.aborted) return;
      this.datasets = catalogue.datasets;
      const select = this.el<HTMLSelectElement>('[data-publisher]');
      const publishers = [...new Set(this.datasets.flatMap(d => d.publisher ? [d.publisher] : []))].sort((a,b) => a.localeCompare(b, this.locale));
      select.replaceChildren(new Option(this.m.allPublishers, ''), ...publishers.map(p => new Option(p,p)));
      const restore = this.dataset.restore;
      if (restore) {
        delete this.dataset.restore;
        try {
          const state = JSON.parse(restore) as { search: string; publisher: string; sort: string };
          this.el<HTMLInputElement>('[data-search]').value = state.search;
          select.value = publishers.includes(state.publisher) ? state.publisher : '';
          this.el<HTMLSelectElement>('[data-sort]').value = ['title','records','columns'].includes(state.sort) ? state.sort : 'title';
        } catch { /* Keep the defaults. */ }
      }
      this.render();
    } catch (error) {
      if (!signal.aborted) {
        const { message, retry } = describeApiError(error, this.m);
        this.state(message, retry);
      }
    }
  }
  private render() {
    if (!this.datasets) return;
    const q = this.el<HTMLInputElement>('[data-search]').value.trim().toLocaleLowerCase(this.locale);
    const publisher = this.el<HTMLSelectElement>('[data-publisher]').value;
    const sort = this.el<HTMLSelectElement>('[data-sort]').value;
    const selected = this.datasets.filter(d => (!publisher || d.publisher === publisher) && (!q || [d.title, d.id, d.description, d.publisher, ...d.columns.map(c => c.name)].some(value => value?.toLocaleLowerCase(this.locale).includes(q))));
    selected.sort((a,b) => (sort === 'records' ? b.row_count - a.row_count : sort === 'columns' ? b.columns.length - a.columns.length : 0) || a.title.localeCompare(b.title, this.locale));
    this.el('[data-count]').textContent = this.m.catalogueCount.replace('{count}',number(this.locale,selected.length)).replace('{total}',number(this.locale,this.datasets.length));
    const grid = this.el('[data-grid]');
    grid.replaceChildren();
    if (!selected.length) { this.state(this.datasets.length ? this.m.noMatches : this.m.noDatasets); return; }
    const template = this.el<HTMLTemplateElement>('[data-card]');
    const fragment = document.createDocumentFragment();
    const seen = new Set<string>();
    for (const dataset of selected) {
      if (seen.has(dataset.id)) continue;
      seen.add(dataset.id);
      const card = template.content.cloneNode(true) as DocumentFragment;
      const title = card.querySelector<HTMLAnchorElement>('[data-card-title]')!;
      title.textContent = dataset.title;
      datasetTransition(card.querySelector('article')!, dataset.id, 'card');
      datasetTransition(title, dataset.id);
      datasetTransition(card.querySelector('[data-card-description]')!, dataset.id, 'description');
      datasetTransition(card.querySelector('[data-card-publisher]')!, dataset.id, 'publisher');
      title.href = datasetHref(this.locale,dataset.id);
      const viewLink = card.querySelector<HTMLAnchorElement>('[data-card-link]')!;
      viewLink.href = title.href;
      viewLink.setAttribute('aria-label', `${this.m.viewDataset}: ${dataset.title}`);
      card.querySelector('[data-card-publisher]')!.textContent = dataset.publisher || this.m.unknown;
      card.querySelector('[data-card-description]')!.textContent = dataset.description || this.m.noDescription;
      card.querySelector('[data-card-rows]')!.textContent = countLabel(this.locale,dataset.row_count);
      card.querySelector('[data-card-columns]')!.textContent = `${this.m.columns}: ${number(this.locale,dataset.columns.length)}`;
      fragment.append(card);
    }
    grid.append(fragment);
    this.el('[data-status]').hidden = true;
    grid.hidden = false;
  }
}
if (!customElements.get('dataset-catalog')) customElements.define('dataset-catalog', DatasetCatalog);
