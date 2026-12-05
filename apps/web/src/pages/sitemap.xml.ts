import type { APIRoute } from 'astro';
import { href, locales, pages } from '../lib/i18n';

export const GET: APIRoute = ({ site }) => {
  if (!site) throw new Error('Set Astro site to generate the sitemap');
  const urls = pages.filter(page => page !== 'dataset').flatMap(page =>
    locales.map(locale => {
      const alternates = [...locales, 'x-default' as const].map(language =>
        `<xhtml:link rel="alternate" hreflang="${language}" href="${new URL(href(language === 'x-default' ? 'en' : language, page), site)}"/>`
      ).join('');
      return `<url><loc>${new URL(href(locale, page), site)}</loc>${alternates}</url>`;
    })
  );
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls.join('')}</urlset>`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
