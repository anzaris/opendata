import { describeApiError } from './api-errors';
import { tableCell, tableHead } from '../components/ui/variants';
import { dataPath, display, downloadPath, externalUrl, getData, getDataset, cachedDataset, type DataPage, type DataQuery, type Dataset, type Row } from './api';
import { datasetTransition } from './transition-names';
import { componentLocale, number, t } from './i18n';
const SLUG = /^[a-z0-9][a-z0-9_-]{0,79}$/;
const formFields = ['search','sort','order','size','filter-column','operator','value'] as const;
type FormState = Record<typeof formFields[number], string>;
type ExplorerState = { query: DataQuery; form: FormState };
let lastPage: { path: string; data: DataPage; at: number } | undefined;
const baseQuery = (): DataQuery => ({ page: 1, pageSize: 25 });
class DatasetExplorer extends HTMLElement {
  private controller?: AbortController;
  private request?: AbortController;
  private currentDataset?: Dataset;
  private query: DataQuery = baseQuery();
  private reusePage = false;
  private get locale() { return componentLocale(this); }
  private get m() { return t(this.locale); }
  private el<T extends HTMLElement = HTMLElement>(s: string): T { return this.querySelector<T>(s)!; }
  private input(s: string): HTMLInputElement { return this.el<HTMLInputElement>(s); }
  private select(s: string): HTMLSelectElement { return this.el<HTMLSelectElement>(s); }
  private button(s: string): HTMLButtonElement { return this.el<HTMLButtonElement>(s); }
  captureState(): ExplorerState | undefined {
    if (!this.currentDataset) return;
    return { query: { ...this.query }, form: Object.fromEntries(formFields.map(key => [key, this.el<HTMLInputElement | HTMLSelectElement>(`[data-${key}]`).value])) as FormState };
  }
  connectedCallback() {
    if (this.controller) return;
    const { signal } = this.controller = new AbortController();
    this.el<HTMLFormElement>('[data-query]').addEventListener('submit', event => { event.preventDefault(); this.apply(); }, { signal });
    this.el('[data-reset]').addEventListener('click', () => { this.el<HTMLFormElement>('[data-query]').reset(); this.syncFilter(); this.query = baseQuery(); void this.loadRows(); }, { signal });
    this.el('[data-filter-column]').addEventListener('change', () => this.syncFilter(), { signal });
    this.el('[data-operator]').addEventListener('change', () => this.syncFilter(), { signal });
    this.el('[data-prev]').addEventListener('click', () => { if (this.query.page > 1) { this.query = { ...this.query, page: this.query.page - 1 }; void this.loadRows(); } }, { signal });
    this.el('[data-next]').addEventListener('click', () => { if (!this.button('[data-next]').disabled) { this.query = { ...this.query, page: this.query.page + 1 }; void this.loadRows(); } }, { signal });
    this.el('[data-retry]').addEventListener('click', () => void this.load(signal), { signal });
    this.el('[data-row-retry]').addEventListener('click', () => void this.loadRows(), { signal });
    void this.load(signal);
  }
  disconnectedCallback() { this.controller?.abort(); this.request?.abort(); this.controller = undefined; this.request = undefined; }
  private state(message: string, retry = false) {
    this.el('[data-status]').hidden = false;
    this.el('[data-content]').hidden = true;
    this.el('[data-message]').textContent = message;
    this.el('[data-retry]').hidden = !retry;
  }
  private async load(signal: AbortSignal) {
    const id = this.dataset.datasetId ?? new URLSearchParams(location.search).get('dataset');
    this.currentDataset = undefined;
    this.query = baseQuery();
    this.state(this.m.loading);
    if (!id || !SLUG.test(id)) { this.state(this.m.notFound); return; }
    try {
      const dataset = cachedDataset(id) ?? await getDataset(id, signal);
      if (signal.aborted) return;
      if (dataset.id !== id || !Array.isArray(dataset.columns)) throw new Error('Invalid dataset response');
      this.currentDataset = dataset;
      this.renderMetadata(dataset);
      if (this.dataset.restore) {
        try {
          const state = JSON.parse(this.dataset.restore) as ExplorerState;
          this.query = state.query;
          for (const key of formFields) this.el<HTMLInputElement | HTMLSelectElement>(`[data-${key}]`).value = state.form[key];
          this.syncFilter();
        } catch { /* A missing/invalid state leaves the default query. */ }
        delete this.dataset.restore;
        this.reusePage = true;
      }
      this.el('[data-status]').hidden = true;
      this.el('[data-content]').hidden = false;
      await this.loadRows();
    } catch (error) {
      if (!signal.aborted) {
        const { message, retry } = describeApiError(error, this.m, 'dataset');
        this.state(message, retry);
      }
    }
  }
  private renderMetadata(d: Dataset) {
    this.el('[data-slug]').textContent = d.id;
    this.el('[data-title]').textContent = d.title;
    datasetTransition(this.el('[data-title]'), d.id);
    datasetTransition(this.el('[data-description]'), d.id, 'description');
    datasetTransition(this.el('[data-publisher]'), d.id, 'publisher');
    document.title = `${d.title} · OpenData`;
    this.el('[data-description]').textContent = d.description || this.m.noDescription;
    this.el('[data-records]').textContent = number(this.locale,d.row_count);
    this.el('[data-columns]').textContent = number(this.locale,d.columns.length);
    this.el('[data-publisher]').textContent = d.publisher || this.m.unknown;
    this.el<HTMLAnchorElement>('[data-download]').href = downloadPath(d.id);
    this.select('[data-sort]').replaceChildren(new Option(this.m.noSort,''), ...d.columns.map(c => new Option(c.name,c.name)));
    // The API's colon-delimited grammar cannot represent a colon in a column name.
    const filterable = d.columns.filter(c => c.name && !c.name.includes(':'));
    this.select('[data-filter-column]').replaceChildren(new Option(filterable.length ? this.m.noFilter : this.m.noFilterColumns,''), ...filterable.map(c => new Option(c.name,c.name)));
    this.el<HTMLFormElement>('[data-query]').reset();
    this.syncFilter();
    const body = this.el<HTMLTableSectionElement>('[data-schema]');
    body.replaceChildren();
    for (const c of d.columns) {
      const row = body.insertRow();
      for (const value of [c.name,c.type,c.nullable ? this.m.yes : this.m.no,c.description || '—']) { const cell = row.insertCell(); cell.className = tableCell; cell.textContent = value; cell.dir = 'auto'; }
    }
    const meta = this.el('[data-metadata]');
    meta.replaceChildren();
    const field = (label: string, values: { text: string; url?: string }[]) => {
      const group = document.createElement('div');
      const dt = document.createElement('dt'); dt.className = 'text-xs font-medium text-muted-foreground'; dt.textContent = label;
      const dd = document.createElement('dd'); dd.className = 'mt-1 break-words text-foreground';
      for (const v of values.length ? values : [{text: this.m.unknown}]) {
        const el = v.url ? document.createElement('a') : document.createElement('span');
        el.textContent = v.text; el.dir = 'auto'; el.className = 'block break-words';
        if (el instanceof HTMLAnchorElement && v.url) { el.href = v.url; el.target = '_blank'; el.rel = 'noopener noreferrer'; el.classList.add('text-primary','hover:underline'); }
        dd.append(el);
      }
      group.append(dt,dd); meta.append(group);
    };
    const status = ({ verified: this.m.verified, unverified: this.m.unverified, test_only: this.m.testOnly } as Record<string,string>)[d.license_status ?? ''] || d.license_status || this.m.unknown;
    field(this.m.publisher,[{text:d.publisher || this.m.unknown}]);
    field(this.m.license,[{text:d.license || d.license_url || this.m.unknown,url:externalUrl(d.license_url)}]);
    field(this.m.licenseStatus,[{text:status}]);
    field(this.m.source,d.source_url ? [{text:d.source_url,url:externalUrl(d.source_url)}] : []);
    field(this.m.originalResources,(d.original_resource_urls ?? []).map(url => ({text:url,url:externalUrl(url)})));
    field(this.m.legalNotices,(d.legal_notices ?? []).map(text => ({text})));
    field(this.m.snapshot,[{text:d.snapshot || this.m.unknown}]);
  }
  private syncFilter() {
    const column = this.select('[data-filter-column]').value;
    const operator = this.select('[data-operator]');
    const value = this.input('[data-value]');
    operator.disabled = !column;
    const nullOp = operator.value === 'isnull' || operator.value === 'notnull';
    value.disabled = !column || nullOp;
    value.required = false; // Empty strings are valid comparison values.
  }
  private apply() {
    const col = this.select('[data-filter-column]').value;
    const op = this.select('[data-operator]').value;
    const value = this.input('[data-value]').value;
    const filter = col ? `${col}:${op}${op === 'isnull' || op === 'notnull' ? '' : `:${value}`}` : undefined;
    this.query = { page: 1, pageSize: Number(this.select('[data-size]').value), q: this.input('[data-search]').value.trim() || undefined, filter, sort: this.select('[data-sort]').value || undefined, order: this.select('[data-order]').value === 'desc' ? 'desc' : 'asc' };
    void this.loadRows();
  }
  private rowState(message: string, retry = false) {
    this.el('[data-row-status]').hidden = false;
    this.el('[data-row-message]').textContent = message;
    this.el('[data-row-retry]').hidden = !retry;
    this.el('[data-table-wrap]').hidden = true;
    this.el('[data-page-status]').textContent = '';
    this.button('[data-prev]').disabled = true;
    this.button('[data-next]').disabled = true;
  }
  private async loadRows() {
    const dataset = this.currentDataset;
    if (!dataset || !this.controller || this.controller.signal.aborted) return;
    this.request?.abort();
    const request = this.request = new AbortController();
    const query = { ...this.query };
    this.rowState(this.m.loadingRows);
    const path = dataPath(dataset.id,query);
    this.el('[data-path]').textContent = path;
    this.el<HTMLAnchorElement>('[data-api]').href = path;
    try {
      const cached = this.reusePage && lastPage?.path === path && Date.now() - lastPage.at < 60_000 ? lastPage.data : undefined;
      this.reusePage = false;
      const page = cached ?? await getData(dataset.id,query,request.signal);
      if (request.signal.aborted || this.request !== request) return;
      if (!Array.isArray(page.data) || !Number.isFinite(page.total)) throw new Error('Invalid record response');
      if (!cached) lastPage = { path, data: page, at: Date.now() };
      if (page.data.length) { this.renderRows(dataset,page.data); this.el('[data-row-status]').hidden = true; this.el('[data-table-wrap]').hidden = false; }
      else this.rowState(this.m.noRows);
      const start = page.data.length ? (page.page-1)*page.page_size+1 : 0;
      const end = page.data.length ? start+page.data.length-1 : 0;
      this.el('[data-page-status]').textContent = this.m.pageStatus.replace('{start}',number(this.locale,start)).replace('{end}',number(this.locale,end)).replace('{total}',number(this.locale,page.total)).replace('{page}',number(this.locale,page.page));
      this.button('[data-prev]').disabled = page.page <= 1;
      this.button('[data-next]').disabled = !page.next;
    } catch (error) {
      if (!request.signal.aborted && this.request === request) {
        const { message, retry } = describeApiError(error, this.m, 'query');
        this.rowState(message, retry);
        this.button('[data-prev]').disabled = query.page <= 1;
      }
    }
  }
  private renderRows(dataset: Dataset, rows: Row[]) {
    const table = this.el<HTMLTableElement>('[data-table]');
    const head = document.createElement('thead');
    const header = head.insertRow();
    for (const column of dataset.columns) {
      const th = document.createElement('th'); th.className = tableHead; th.scope = 'col'; th.dir = 'auto'; th.textContent = column.name; th.title = column.type; header.append(th);
    }
    const body = document.createElement('tbody');
    for (const row of rows) {
      const tr = body.insertRow();
      for (const c of dataset.columns) { const td = tr.insertCell(); td.className = tableCell; const text = display(row[c.name]); td.textContent = text; td.title = text; td.dir = 'auto'; }
    }
    table.replaceChildren(head,body);
  }
}
if (!customElements.get('dataset-explorer')) customElements.define('dataset-explorer', DatasetExplorer);
