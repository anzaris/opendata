const SLUG = /^[a-z0-9][a-z0-9_-]{0,79}$/;

export function datasetTransition(element: Element, id: string, part = 'title') {
  if (!(element instanceof HTMLElement)) return;
  element.style.setProperty('view-transition-name', SLUG.test(id) ? `od-dataset-${part}-${id}` : 'none');
}

export function applyTransitionNames(root: ParentNode) {
  const seen = new Set<string>();
  for (const element of root.querySelectorAll<HTMLElement>('[data-vt]')) {
    const key = element.dataset.vt;
    if (!key) continue;
    const explorer = element.closest<HTMLElement>('dataset-explorer');
    const id = explorer?.dataset.datasetId ?? new URLSearchParams(location.search).get('dataset');
    const name = explorer && id && SLUG.test(id) ? `od-${key}-${id}` : `od-${key}`;
    // A name must occur at most once in a rendered document.
    if (seen.has(name)) { element.style.setProperty('view-transition-name', 'none'); continue; }
    seen.add(name);
    element.style.setProperty('view-transition-name', name);
  }
}
