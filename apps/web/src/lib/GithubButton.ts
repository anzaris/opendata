import { componentLocale, number, t } from "./i18n";
type StarCache = { count: number; at: number };
const TTL = 60 * 60 * 1000;
class GithubStars extends HTMLElement {
  private controller?: AbortController;
  private render(count: number) {
    const value = this.querySelector<HTMLElement>("[data-count]");
    const wrap = this.querySelector<HTMLElement>("[data-star-wrap]");
    const link = this.querySelector("a");
    if (!value || !wrap || !link) return;
    const locale = componentLocale(this);
    const m = t(locale);
    value.textContent = number(locale, count, count >= 1000);
    wrap.hidden = false;
    link.title = m.stars.replace("{count}", number(locale, count));
    link.setAttribute(
      "aria-label",
      m.githubWithStars.replace("{count}", number(locale, count)),
    );
  }
  async connectedCallback() {
    if (this.controller) return;
    const repo = this.dataset.repo;
    if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return;
    const controller = (this.controller = new AbortController());
    const key = `opendata:stars:${repo}`;
    try {
      const cached = JSON.parse(
        localStorage.getItem(key) ?? "null",
      ) as StarCache | null;
      if (cached && Number.isSafeInteger(cached.count) && cached.count >= 0) {
        this.render(cached.count);
        if (Date.now() - cached.at < TTL) return;
      }
    } catch {
      /* Storage may be disabled. */
    }
    try {
      const response = await fetch(`https://api.github.com/repos/${repo}`, {
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(8000),
        ]),
        headers: { Accept: "application/vnd.github+json" },
      });
      if (!response.ok) return;
      const { stargazers_count: count } = await response.json();
      if (
        controller.signal.aborted ||
        !Number.isSafeInteger(count) ||
        count < 0
      )
        return;
      this.render(count);
      try {
        localStorage.setItem(key, JSON.stringify({ count, at: Date.now() }));
      } catch {}
    } catch {
      /* Retain last cached count, or just the repository link. */
    }
  }
  disconnectedCallback() {
    this.controller?.abort();
    this.controller = undefined;
  }
}
if (!customElements.get("github-stars"))
  customElements.define("github-stars", GithubStars);
