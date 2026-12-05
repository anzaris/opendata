import { componentLocale, t } from './i18n';

type Health = 'online' | 'unknown';
let cache: { value: Health; at: number } | undefined;
let pending: Promise<Health> | undefined;
const TTL = 60_000;

function checkHealth(): Promise<Health> {
  if (cache && Date.now() - cache.at < TTL) return Promise.resolve(cache.value);
  if (!pending) {
    pending = (async (): Promise<Health> => {
      try {
        const response = await fetch('/api/v1/health', {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(4000),
          cache: 'no-store',
        });
        if (response.ok && (await response.json()).status === 'ok') return 'online';
      } catch { /* A client-side failure does not establish a server outage. */ }
      return 'unknown';
    })().then(value => {
      cache = { value, at: Date.now() };
      return value;
    }).finally(() => { pending = undefined; });
  }
  return pending;
}

class ApiHealth extends HTMLElement {
  private generation = 0;
  async connectedCallback() {
    const generation = ++this.generation;
    const status = await checkHealth();
    if (!this.isConnected || generation !== this.generation) return;
    const label = this.querySelector<HTMLElement>('[data-health-label]');
    const dot = this.querySelector<HTMLElement>('[data-health-dot]');
    const m = t(componentLocale(this));
    if (label) label.textContent = status === 'online' ? m.healthOnline : m.healthUnknown;
    if (dot) {
      dot.classList.toggle('bg-primary', status === 'online');
      dot.classList.toggle('bg-muted-foreground', status !== 'online');
    }
  }
  disconnectedCallback() { this.generation++; }
}
if (!customElements.get('api-health')) customElements.define('api-health', ApiHealth);
