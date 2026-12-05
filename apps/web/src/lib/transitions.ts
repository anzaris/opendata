import { applyTransitionNames } from './transition-names';
import { cachedCatalog, cachedDataset, getCatalog, getDataset } from './api';
import './DatasetCatalog';
import './DatasetExplorer';
import './LivePreview';
import './ApiHealth';
import './GithubButton';

type Preparation = Event & { to: URL; loader: () => Promise<void> };
type Swap = Event & { newDocument: Document; to: URL; from: URL };
const SLUG = /^[a-z0-9][a-z0-9_-]{0,79}$/;
const route = (url: URL) => url.pathname.replace(/^\/(fr|ar)(?=\/|$)/, '').replace(/\/$/, '') || '/';
const localeOf = (url: URL) => url.pathname.match(/^\/(fr|ar)(?=\/|$)/)?.[1] ?? 'en';

// Prepare only data needed for the destination's matching elements. A slow/offline
// API must never prevent ordinary navigation; the existing loading/error UI remains.
document.addEventListener('astro:before-preparation', (raw) => {
  const event = raw as Preparation;
  const path = route(event.to);
  const id = event.to.searchParams.get('dataset');
  let warm: Promise<unknown> | undefined;
  if (path === '/datasets' && !cachedCatalog()) warm = getCatalog();
  if (path === '/datasets/view' && id && SLUG.test(id) && !cachedDataset(id)) {
    warm = getDataset(id, AbortSignal.timeout(900));
  }
  if (!warm) return;
  const loader = event.loader;
  const bounded = Promise.race([warm.catch(() => undefined), new Promise<void>(resolve => setTimeout(resolve, 900))]);
  event.loader = async () => { await Promise.all([loader(), bounded]); };
});

applyTransitionNames(document);

document.addEventListener('astro:before-swap', (raw) => {
  const { newDocument, to, from } = raw as Swap;
  const explorer = newDocument.querySelector<HTMLElement>('dataset-explorer');
  if (explorer) explorer.dataset.datasetId = to.searchParams.get('dataset') ?? '';
  const languageOnly = route(from) === route(to) && localeOf(from) !== localeOf(to);
  if (languageOnly) {
    const oldCatalogue = document.querySelector('dataset-catalog');
    const nextCatalogue = newDocument.querySelector<HTMLElement>('dataset-catalog');
    if (oldCatalogue && nextCatalogue) {
      const value = (key: string) => oldCatalogue.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-${key}]`)?.value ?? '';
      nextCatalogue.dataset.restore = JSON.stringify({ search: value('search'), publisher: value('publisher'), sort: value('sort') });
    }
    const oldExplorer = document.querySelector<HTMLElement & { captureState?: () => unknown }>('dataset-explorer');
    if (explorer && oldExplorer && from.searchParams.get('dataset') === to.searchParams.get('dataset')) {
      const state = oldExplorer.captureState?.();
      if (state) explorer.dataset.restore = JSON.stringify(state);
    }
  }
  applyTransitionNames(newDocument);
});
document.addEventListener('astro:page-load', () => applyTransitionNames(document));
