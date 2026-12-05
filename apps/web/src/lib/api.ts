export type Column = { name: string; type: string; nullable: boolean; description?: string | null };
export type Dataset = {
  id: string;
  title: string;
  description: string;
  row_count: number;
  columns: Column[];
  preview: boolean;
  publisher?: string | null;
  source_url?: string | null;
  original_resource_urls?: string[];
  license?: string | null;
  license_url?: string | null;
  license_status?: string;
  legal_notices?: string[];
  snapshot?: string;
  data_url: string;
  download_url: string;
};
export type Catalog = { datasets: Dataset[]; total: number };
export type Row = Record<string, unknown>;
export type DataPage = { data: Row[]; total: number; page: number; page_size: number; next: string | null };

const API = '/api/v1';

export class ApiError extends Error {
  constructor(readonly status: number) { super(`API request failed (${status})`); this.name = 'ApiError'; }
}
export class InvalidResponseError extends Error {
  constructor() { super('Invalid API response'); this.name = 'InvalidResponseError'; }
}


async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(12000);
  const response = await fetch(path, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new ApiError(response.status);
  try { return await response.json() as T; }
  catch (error) {
    if (signal?.aborted || timeout.aborted) throw error;
    throw new InvalidResponseError();
  }
}

const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const validCount = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const optionalString = (value: unknown) => value == null || typeof value === 'string';
const optionalStrings = (value: unknown) => value == null || (Array.isArray(value) && value.every(v => typeof v === 'string'));
function validDataset(value: unknown): value is Dataset {
  return object(value) && typeof value.id === 'string' && /^[a-z0-9][a-z0-9_-]{0,79}$/.test(value.id)
    && typeof value.title === 'string' && typeof value.description === 'string' && validCount(value.row_count)
    && Array.isArray(value.columns) && value.columns.every(c => object(c) && typeof c.name === 'string' && typeof c.type === 'string' && typeof c.nullable === 'boolean' && optionalString(c.description))
    && ['publisher', 'source_url', 'license', 'license_url', 'license_status', 'snapshot'].every(key => optionalString(value[key]))
    && optionalStrings(value.original_resource_urls) && optionalStrings(value.legal_notices);
}
function validatePage(value: unknown): DataPage {
  if (!object(value) || !Array.isArray(value.data) || !value.data.every(object) || !validCount(value.total)
    || !validCount(value.page) || value.page < 1 || !validCount(value.page_size) || value.page_size < 1
    || !(value.next === null || typeof value.next === 'string')) throw new InvalidResponseError();
  return value as DataPage;
}

let catalog: { at: number; data: Catalog } | undefined;
let pending: Promise<Catalog> | undefined;
const details = new Map<string, { at: number; data: Dataset }>();
export function cachedCatalog(): Catalog | undefined {
  return catalog && Date.now() - catalog.at < 60_000 ? catalog.data : undefined;
}
export function cachedDataset(id: string): Dataset | undefined {
  const entry = details.get(id);
  return entry && Date.now() - entry.at < 60_000 ? entry.data : cachedCatalog()?.datasets.find(d => d.id === id);
}

// Reuse the same catalogue request across page components; a failed request is never cached.
export function getCatalog(): Promise<Catalog> {
  if (catalog && Date.now() - catalog.at < 60_000) return Promise.resolve(catalog.data);
  if (!pending) {
    pending = get<Catalog>(`${API}/datasets`).then(data => {
      if (!object(data) || !Array.isArray(data.datasets) || !data.datasets.every(validDataset) || !validCount(data.total)) throw new InvalidResponseError();
      catalog = { at: Date.now(), data };
      return data;
    }).finally(() => { pending = undefined; });
  }
  return pending;
}

export function previewPath(id: string) {
  return `${API}/data/${encodeURIComponent(id)}?page=1&page_size=5`;
}

export function getPreview(id: string, signal: AbortSignal) {
  return get<unknown>(previewPath(id), signal).then(validatePage);
}

export function display(value: unknown): string {
  if (value === null || value === undefined) return '—';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

export function choose<T>(items: T[], count: number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

export type DataQuery = { page: number; pageSize: number; q?: string; filter?: string; sort?: string; order?: 'asc' | 'desc' };
export function dataPath(id: string, query?: DataQuery): string {
  const path = `${API}/data/${encodeURIComponent(id)}`;
  if (!query) return path;
  const params = new URLSearchParams({ page: String(query.page), page_size: String(query.pageSize) });
  if (query.q) params.set('q', query.q);
  if (query.filter) params.append('filter', query.filter);
  if (query.sort) { params.set('sort', query.sort); params.set('order', query.order ?? 'asc'); }
  return `${path}?${params}`;
}
export function getData(id: string, query: DataQuery, signal: AbortSignal) {
  return get<unknown>(dataPath(id, query), signal).then(validatePage);
}
export function getDataset(id: string, signal: AbortSignal) {
  return get<Dataset>(`${API}/datasets/${encodeURIComponent(id)}`, signal).then(data => {
    if (!validDataset(data) || data.id !== id) throw new InvalidResponseError();
    details.set(id, { at: Date.now(), data });
    return data;
  });
}
export function downloadPath(id: string) { return `${dataPath(id)}/download`; }
export function externalUrl(value?: string | null): string | undefined {
  if (!value) return;
  try { const url = new URL(value); if (url.protocol === 'https:' || url.protocol === 'http:') return url.href; } catch {}
}
