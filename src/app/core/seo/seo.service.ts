import { DOCUMENT, Injectable, RESPONSE_INIT, effect, inject, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, NavigationEnd, NavigationStart, Router } from '@angular/router';
import { filter } from 'rxjs';
import { LanguageService } from '../../services/language.service';
import { Lang, Localized, SITE, absoluteUrl, clip, pick } from './seo.config';
import { globalGraph } from './seo.schema';

/** What a page tells search engines and social previews about itself. */
export interface PageSeo {
  title?: Localized;
  /** Use the title as is, without " | الجوهرة". */
  fullTitle?: boolean;
  description?: Localized;
  /** Path or absolute URL. Default: the current path without its query. `null` drops the canonical. */
  canonical?: string | null;
  image?: string;
  imageAlt?: Localized;
  imageWidth?: number;
  imageHeight?: number;
  type?: 'website' | 'product' | 'article';
  /** Keep the page out of search results (links on it are still followed). */
  noindex?: boolean;
  /** Page-level JSON-LD nodes; replaced on every page change. */
  jsonLd?: Record<string, unknown>[];
  /** Product price, written as `product:price:*` for social previews. */
  price?: { amount: number; currency: string; availability: 'instock' | 'oos' };
  /** Set by route data: the page sets its own SEO once its data arrives. */
  dynamic?: boolean;
}

const PAGE_LD_ATTR = 'data-seo-page';
const GLOBAL_LD_ID = 'seo-global-graph';

/**
 * The single owner of <head> SEO: title, description, canonical, robots,
 * Open Graph, Twitter cards and JSON-LD.
 *
 * Routes declare defaults in `data.seo`; pages with loaded data (a product,
 * a category) call `set()` once it arrives. Text can be `{ ar, en }` and
 * follows the language switch. Works the same in the browser, during
 * prerender and under SSR, because it only writes through DOCUMENT.
 */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly doc = inject(DOCUMENT);
  private readonly meta = inject(Meta);
  private readonly titleService = inject(Title);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });

  private readonly page = signal<PageSeo>({});
  /** URL a page already set its own SEO for during the current navigation. */
  private setForUrl: string | null = null;

  constructor() {
    this.writeGlobalGraph();

    this.router.events
      .pipe(filter(e => e instanceof NavigationStart || e instanceof NavigationEnd))
      .subscribe(e => {
        if (e instanceof NavigationStart) {
          this.setForUrl = null;
          return;
        }
        // A page that already set its data during this navigation keeps it.
        if (this.setForUrl !== (e as NavigationEnd).urlAfterRedirects) this.page.set(this.routeSeo());
      });

    // Re-render when the page data or the language changes.
    effect(() => this.render(this.page(), this.language.current()));
  }

  /** Replace the current page's SEO with data the page loaded. Route defaults fill the gaps. */
  set(seo: PageSeo): void {
    // During a navigation router.url is still the previous URL; use the target.
    const target = this.router.getCurrentNavigation()?.finalUrl;
    this.setForUrl = target ? this.router.serializeUrl(target) : this.router.url;
    this.page.set({ ...this.routeSeo(), ...seo, dynamic: false });
  }

  /** HTTP status for server and prerender output (e.g. 404 for a missing product). */
  setStatus(status: number): void {
    if (this.responseInit) {
      (this.responseInit as { status?: number }).status = status;
    }
  }

  /** Absolute URL for the current path, without query or tracking noise. */
  currentPath(): string {
    const tree = this.router.parseUrl(this.router.url);
    const segments = tree.root.children['primary']?.segments.map(s => s.path) ?? [];
    return '/' + segments.join('/');
  }

  // ── internals ────────────────────────────────────────────────────────

  /** Merge `data.seo` from the root route down to the active leaf. */
  private routeSeo(): PageSeo {
    let merged: PageSeo = {};
    let snapshot: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    while (snapshot) {
      const seo = snapshot.data?.['seo'] as PageSeo | undefined;
      if (seo) merged = { ...merged, ...seo };
      snapshot = snapshot.firstChild;
    }
    return merged;
  }

  private render(page: PageSeo, lang: Lang): void {
    const siteName = SITE.name[lang];
    const rawTitle = pick(page.title, lang);
    const title = !rawTitle
      ? `${siteName} | ${SITE.tagline[lang]}`
      : page.fullTitle ? rawTitle : `${rawTitle} | ${siteName}`;
    const description = clip(pick(page.description, lang) || SITE.description[lang]);
    const canonical = page.canonical === null
      ? null
      : absoluteUrl(normalizePath(page.canonical ?? this.currentPath()));
    const image = absoluteUrl(page.image || SITE.defaultImage.url);
    const usingDefaultImage = !page.image;
    const imageAlt = pick(page.imageAlt, lang) || rawTitle || siteName;
    const robots = page.noindex
      ? 'noindex, follow'
      : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

    this.titleService.setTitle(title);
    this.tag('name', 'description', description);
    this.tag('name', 'robots', robots);
    this.tag('name', 'googlebot', robots);
    this.setCanonical(page.noindex ? null : canonical);

    this.tag('property', 'og:site_name', siteName);
    this.tag('property', 'og:type', page.type === 'product' ? 'product' : page.type ?? 'website');
    this.tag('property', 'og:title', rawTitle || title);
    this.tag('property', 'og:description', description);
    this.tag('property', 'og:url', canonical ?? absoluteUrl(this.currentPath()));
    this.tag('property', 'og:locale', SITE.locale[lang]);
    this.tag('property', 'og:locale:alternate', SITE.locale[lang === 'ar' ? 'en' : 'ar']);
    this.tag('property', 'og:image', image);
    this.tag('property', 'og:image:secure_url', image);
    this.tag('property', 'og:image:alt', imageAlt);
    const width = usingDefaultImage ? SITE.defaultImage.width : page.imageWidth;
    const height = usingDefaultImage ? SITE.defaultImage.height : page.imageHeight;
    this.tag('property', 'og:image:width', width ? String(width) : null);
    this.tag('property', 'og:image:height', height ? String(height) : null);

    this.tag('name', 'twitter:card', 'summary_large_image');
    this.tag('name', 'twitter:title', rawTitle || title);
    this.tag('name', 'twitter:description', description);
    this.tag('name', 'twitter:image', image);
    this.tag('name', 'twitter:image:alt', imageAlt);

    const price = page.type === 'product' ? page.price : undefined;
    this.tag('property', 'product:price:amount', price ? price.amount.toFixed(3) : null);
    this.tag('property', 'product:price:currency', price ? price.currency : null);
    this.tag('property', 'product:availability', price ? price.availability : null);

    this.setPageJsonLd(page.jsonLd ?? []);
  }

  private tag(attr: 'name' | 'property', key: string, content: string | null): void {
    const selector = `${attr}="${key}"`;
    if (content == null || content === '') {
      this.meta.removeTag(selector);
      return;
    }
    this.meta.updateTag({ [attr]: key, content }, selector);
  }

  private setCanonical(href: string | null): void {
    const head = this.doc.head;
    let link = head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!href) {
      link?.remove();
      return;
    }
    if (!link) {
      link = this.doc.createElement('link');
      link.setAttribute('rel', 'canonical');
      head.appendChild(link);
    }
    link.setAttribute('href', href);
  }

  private setPageJsonLd(nodes: Record<string, unknown>[]): void {
    const head = this.doc.head;
    head.querySelectorAll(`script[${PAGE_LD_ATTR}]`).forEach(el => el.remove());
    if (!nodes.length) return;
    const script = this.doc.createElement('script');
    script.setAttribute('type', 'application/ld+json');
    script.setAttribute(PAGE_LD_ATTR, '');
    script.textContent = toJsonLd({ '@context': 'https://schema.org', '@graph': nodes });
    head.appendChild(script);
  }

  /** Organization + WebSite, the same on every page. Written once. */
  private writeGlobalGraph(): void {
    const head = this.doc.head;
    let script = this.doc.getElementById(GLOBAL_LD_ID);
    if (!script) {
      script = this.doc.createElement('script');
      script.setAttribute('type', 'application/ld+json');
      script.setAttribute('id', GLOBAL_LD_ID);
      head.appendChild(script);
    }
    script.textContent = toJsonLd({ '@context': 'https://schema.org', '@graph': globalGraph() });
  }
}

/** JSON for a <script> body: `<` escaped so text can never close the tag. */
function toJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function normalizePath(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const [path, query = ''] = pathOrUrl.split('?');
  const cleanPath = path.length > 1 ? path.replace(/\/+$/, '') : '/';
  const params = new URLSearchParams(query);
  [...params.keys()].forEach(key => {
    if (SITE.trackingParams.test(key)) params.delete(key);
  });
  params.sort();
  const qs = params.toString();
  return qs ? `${cleanPath}?${qs}` : cleanPath;
}
