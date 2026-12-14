import type { APIRoute } from 'astro';
import { guidePages, guidePath, guidePublished } from '../content/guide/pizza-guide';
import { cateringPath, cateringPublished } from '../content/catering/catering';

// Pages that exist in both languages; each entry lists its full hreflang set.
const localizedPaths = ['/', '/accessibility/'];
// Hebrew-only pages: no hreflang set, since there is no English version to point to.
// lastmod is each article's publish date; the hub changes whenever an article is added.
const articles = guidePages.map((page) => ({ path: guidePath(page.slug), lastmod: page.published ?? guidePublished }));
const hubLastmod = articles.map((article) => article.lastmod).sort().at(-1) ?? guidePublished;
const hebrewOnly = [{ path: cateringPath, lastmod: cateringPublished }, { path: guidePath(), lastmod: hubLastmod }, ...articles];

export const GET: APIRoute = ({ site }) => {
  const origin = site?.origin || 'https://pizzavirtuoso.co.il';
  const localized = localizedPaths.flatMap((path) => ['he', 'en'].map((lang) => {
    return `  <url>\n    <loc>${origin}/${lang}${path}</loc>\n    <xhtml:link rel="alternate" hreflang="he-IL" href="${origin}/he${path}" />\n    <xhtml:link rel="alternate" hreflang="en" href="${origin}/en${path}" />\n    <xhtml:link rel="alternate" hreflang="x-default" href="${origin}/he${path}" />\n  </url>`;
  }));
  const hebrew = hebrewOnly.map(({ path, lastmod }) => `  <url>\n    <loc>${origin}${path}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`);
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${[...localized, ...hebrew].join('\n')}\n</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
