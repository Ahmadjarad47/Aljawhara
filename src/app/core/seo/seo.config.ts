/**
 * Site-wide SEO facts. One place to change the store's public identity.
 * Everything a search engine or social preview reads comes from here.
 */
export const SITE = {
  origin: 'https://aljawharaplus.com',
  name: { ar: 'الجوهرة', en: 'Aljawhara' },
  alternateName: ['Aljawhara Plus', 'الجوهرة بلس', 'aljawharaplus'],
  tagline: {
    ar: 'متجر المنتجات البلاستيكية والورقية والمنظفات في الكويت',
    en: 'Plastic, Paper & Cleaning Supplies Store in Kuwait',
  },
  description: {
    ar: 'تسوّق أونلاين من الجوهرة في الكويت: منتجات بلاستيكية وورقية، مطهرات، صحون، بخاخات ومنظفات أرضيات بأسعار منافسة وتوصيل سريع لكل مناطق الكويت.',
    en: 'Shop online at Aljawhara Kuwait: plastic and paper products, disinfectants, plates, sprays and floor cleaners at competitive prices with fast delivery across Kuwait.',
  },
  /** 1600×706 brand image, used when a page has no picture of its own. */
  defaultImage: { url: '/logo.png', width: 1600, height: 706 },
  logo: { url: '/logo-mark.png', width: 512, height: 512 },
  locale: { ar: 'ar_KW', en: 'en_US' },
  currency: 'KWD',
  country: 'KW',
  phone: '+96567070814',
  address: {
    streetAddress: 'الشويخ الصناعية',
    addressLocality: 'الكويت',
    addressCountry: 'KW',
  },
  sameAs: ['https://www.instagram.com/aljawhara_plus'],
  /** Query parameters that never change page content (tracking). Dropped from canonicals. */
  trackingParams: /^(utm_|fbclid$|gclid$|igsh$|ref$|_ga$|mc_)/i,
} as const;

export type Lang = 'ar' | 'en';
export type Localized = string | { ar: string; en: string };

export function pick(value: Localized | undefined, lang: Lang): string {
  if (value == null) return '';
  return typeof value === 'string' ? value : (value[lang] || value.ar || value.en || '');
}

/** Absolute URL on the site origin for a path or an already absolute URL. */
export function absoluteUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return SITE.origin + '/';
  const raw = /^https?:\/\//i.test(pathOrUrl)
    ? pathOrUrl
    : pathOrUrl.startsWith('//')
      ? 'https:' + pathOrUrl
      : SITE.origin + (pathOrUrl.startsWith('/') ? '' : '/') + pathOrUrl;
  // Percent-encode spaces and Arabic file names so crawlers get a valid URL.
  try {
    return new URL(raw).href;
  } catch {
    return encodeURI(raw);
  }
}

/** Collapse whitespace and cut at a word boundary near 158 characters. */
export function clip(text: string, max = 158): string {
  const plain = text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s،,.؛;:-]+$/, '') + '…';
}
