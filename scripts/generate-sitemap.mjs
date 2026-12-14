#!/usr/bin/env node
/**
 * Builds sitemap.xml from the live catalog: static pages, every category
 * landing page and every active product, with product images (Google image
 * sitemap extension).
 *
 * Runs after `npm run build` (postbuild) and writes into the browser output,
 * so each deploy ships a fresh sitemap. If the API cannot be reached, the
 * static sitemap from /public is kept and the build does not fail.
 *
 *   node scripts/generate-sitemap.mjs [outDir]
 *   SITEMAP_API=https://api.aljawharaplus.com/api/  (default)
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ORIGIN = 'https://aljawharaplus.com';
const API = (process.env.SITEMAP_API || 'https://api.aljawharaplus.com/api/').replace(/\/?$/, '/');
const OUT_DIR = process.argv[2] || 'dist/Aljawhara.new.Angular/browser';
const TIMEOUT_MS = 30_000;

const STATIC_PAGES = ['/', '/product', '/about', '/contact', '/privacy', '/terms', '/cookies'];

const xml = s => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&apos;');

/** Percent-encode non-ASCII (Arabic file names) while keeping a valid absolute URL. */
const safeUrl = url => {
  try {
    return new URL(url).href;
  } catch {
    return encodeURI(url);
  }
};

const day = value => {
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null;
};

async function getJson(path) {
  const res = await fetch(API + path, {
    headers: { Accept: 'application/json', 'User-Agent': 'aljawhara-sitemap-builder' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

function urlEntry(loc, { lastmod, images = [] } = {}) {
  const lines = [`  <url>`, `    <loc>${xml(safeUrl(loc))}</loc>`];
  if (lastmod) lines.push(`    <lastmod>${lastmod}</lastmod>`);
  for (const img of images) {
    lines.push(`    <image:image>`, `      <image:loc>${xml(safeUrl(img))}</image:loc>`, `    </image:image>`);
  }
  lines.push(`  </url>`);
  return lines.join('\n');
}

async function main() {
  let products = [];
  let categories = [];
  try {
    const [p, c] = await Promise.all([
      getJson('Products'),
      getJson('Categories?includeSubCategories=true'),
    ]);
    products = (Array.isArray(p) ? p : (p.products ?? p.Products ?? [])).filter(x => x && x.id && x.isActive !== false);
    categories = (Array.isArray(c) ? c : []).filter(x => x && x.id && x.isActive !== false && x.isDeleted !== true && (x.productCount ?? 1) > 0);
  } catch (err) {
    console.warn(`[sitemap] API unavailable (${err.message}); keeping the static sitemap.`);
    return;
  }

  // Subcategories (e.g. plates, paper cups) are the closest match to what people search for.
  const subCategories = categories
    .flatMap(c => (Array.isArray(c.subCategories) ? c.subCategories : []))
    .filter(sc => sc && sc.id && sc.isActive !== false && sc.isDeleted !== true && (sc.productCount ?? 0) > 0);

  if (!products.length) {
    console.warn('[sitemap] API returned no products; keeping the static sitemap.');
    return;
  }

  const entries = [
    ...STATIC_PAGES.map(path => urlEntry(ORIGIN + path)),
    ...categories.map(c => urlEntry(`${ORIGIN}/product?categoryId=${c.id}`, {
      lastmod: day(c.updatedAt || c.createdAt),
      images: c.image ? [c.image] : [],
    })),
    ...subCategories.map(sc => urlEntry(`${ORIGIN}/product?subCategoryId=${sc.id}`, {
      lastmod: day(sc.updatedAt || sc.createdAt),
    })),
    ...products.map(p => urlEntry(`${ORIGIN}/product/${p.id}`, {
      lastmod: day(p.updatedAt || p.createdAt),
      images: [p.mainImage, ...(Array.isArray(p.images) ? p.images : [])]
        .filter((v, i, a) => v && a.indexOf(v) === i)
        .slice(0, 10),
    })),
  ];

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    '        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n');

  if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, 'sitemap.xml'), body, 'utf8');
  console.log(`[sitemap] ${entries.length} URLs (${products.length} products, ${categories.length} categories, ${subCategories.length} subcategories) → ${join(OUT_DIR, 'sitemap.xml')}`);
}

main().catch(err => {
  // Never break a deploy over the sitemap.
  console.warn(`[sitemap] skipped: ${err.message}`);
});
