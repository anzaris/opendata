import { messages, type Messages } from './messages';

export const locales = ['en', 'fr', 'ar'] as const;
export type Locale = typeof locales[number];
export const languageNames = { en: 'English', fr: 'Français', ar: 'العربية' } as const;
export const pages = ['home', 'datasets', 'dataset', 'about'] as const;
export type Page = typeof pages[number];

export function isLocale(value: string | undefined): value is Locale {
  return locales.some(locale => locale === value);
}
export function t(locale: Locale): Messages { return messages[locale]; }
export function direction(locale: Locale) { return locale === 'ar' ? 'rtl' : 'ltr'; }
export function href(locale: Locale, page: Page = 'home'): string {
  const segments = [...(locale === 'en' ? [] : [locale]), ...(page === 'home' ? [] : [page === 'dataset' ? 'datasets/view' : page])];
  return segments.length ? `/${segments.join('/')}/` : '/';
}
export function number(locale: Locale, value: number, compact = false): string {
  return new Intl.NumberFormat(locale === 'ar' ? 'ar-MA' : locale, { notation: compact ? 'compact' : 'standard' }).format(value);
}
export function countLabel(locale: Locale, value: number): string {
  const m = t(locale);
  return (value === 1 ? m.recordOne : m.recordOther).replace('{count}', number(locale, value));
}
export function componentLocale(element: HTMLElement): Locale {
  const locale = element.dataset.locale;
  return isLocale(locale) ? locale : 'en';
}

export function datasetHref(locale: Locale, id: string): string {
  return `${href(locale, 'dataset')}?${new URLSearchParams({ dataset: id })}`;
}
