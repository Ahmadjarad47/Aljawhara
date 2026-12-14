import { ProductDto, ProductSummaryDto } from '../../home/product/product.models';
import { Lang, SITE, absoluteUrl, clip } from './seo.config';

/**
 * schema.org builders. Nodes link to each other by @id so Google reads
 * one connected graph: Organization ← WebSite, Product → seller, etc.
 */

export const ORG_ID = `${SITE.origin}/#organization`;
export const WEBSITE_ID = `${SITE.origin}/#website`;

type Node = Record<string, unknown>;

export function globalGraph(): Node[] {
  return [
    {
      '@type': ['OnlineStore', 'Organization'],
      '@id': ORG_ID,
      name: SITE.name.ar,
      alternateName: [SITE.name.en, ...SITE.alternateName],
      url: SITE.origin + '/',
      description: SITE.description.ar,
      logo: {
        '@type': 'ImageObject',
        '@id': `${SITE.origin}/#logo`,
        url: absoluteUrl(SITE.logo.url),
        width: SITE.logo.width,
        height: SITE.logo.height,
        caption: SITE.name.ar,
      },
      image: absoluteUrl(SITE.defaultImage.url),
      telephone: SITE.phone,
      address: { '@type': 'PostalAddress', ...SITE.address },
      areaServed: { '@type': 'Country', name: 'Kuwait' },
      currenciesAccepted: SITE.currency,
      sameAs: [...SITE.sameAs],
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer service',
        telephone: SITE.phone,
        areaServed: SITE.country,
        availableLanguage: ['Arabic', 'English'],
      },
    },
    {
      '@type': 'WebSite',
      '@id': WEBSITE_ID,
      url: SITE.origin + '/',
      name: SITE.name.ar,
      alternateName: [SITE.name.en, ...SITE.alternateName],
      inLanguage: ['ar', 'en'],
      publisher: { '@id': ORG_ID },
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: `${SITE.origin}/product?search={search_term_string}`,
        },
        'query-input': 'required name=search_term_string',
      },
    },
  ];
}

export interface Crumb {
  name: string;
  path?: string;
}

export function breadcrumbList(crumbs: Crumb[], pageUrl: string): Node {
  return {
    '@type': 'BreadcrumbList',
    '@id': `${pageUrl}#breadcrumb`,
    itemListElement: crumbs.map((crumb, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: crumb.name,
      // The last crumb is the page itself; Google takes it from the page URL.
      ...(crumb.path && i < crumbs.length - 1 ? { item: absoluteUrl(crumb.path) } : {}),
    })),
  };
}

export function webPage(
  type: 'WebPage' | 'CollectionPage' | 'ItemPage' | 'AboutPage' | 'ContactPage',
  pageUrl: string,
  name: string,
  description: string,
  lang: Lang,
  extra: Node = {},
): Node {
  return {
    '@type': type,
    '@id': `${pageUrl}#webpage`,
    url: pageUrl,
    name,
    description,
    inLanguage: lang,
    isPartOf: { '@id': WEBSITE_ID },
    ...extra,
  };
}

const price = (value: number) => Number(value).toFixed(3);

/** Product + its page + breadcrumb, following Google's merchant listing fields. */
export function productGraph(product: ProductDto, lang: Lang): Node[] {
  const url = absoluteUrl(`/product/${product.id}`);
  const name = productName(product, lang);
  const description = clip(productDescription(product, lang) || name, 5000);
  const images = (product.images ?? []).filter(Boolean).map(absoluteUrl);
  const availability = product.isInStock && product.totalInStock !== 0
    ? 'https://schema.org/InStock'
    : 'https://schema.org/OutOfStock';
  const category = lang === 'ar'
    ? [product.categoryNameAr || product.categoryName, product.subCategoryNameAr || product.subCategoryName]
    : [product.categoryName || product.categoryNameAr, product.subCategoryName || product.subCategoryNameAr];

  // Variants carry their own full price; show the range when they differ.
  const prices = [product.newPrice, ...(product.variants ?? [])
    .flatMap(v => v.values ?? [])
    .map(v => Number((v as { price?: number }).price))
    .filter(p => Number.isFinite(p) && p > 0)];
  const low = Math.min(...prices);
  const high = Math.max(...prices);

  const seller = { '@id': ORG_ID };
  const offers: Node = low !== high
    ? {
        '@type': 'AggregateOffer',
        url,
        priceCurrency: SITE.currency,
        lowPrice: price(low),
        highPrice: price(high),
        offerCount: prices.length,
        availability,
        seller,
      }
    : {
        '@type': 'Offer',
        url,
        priceCurrency: SITE.currency,
        price: price(product.newPrice),
        availability,
        itemCondition: 'https://schema.org/NewCondition',
        seller,
        ...(product.oldPrice > product.newPrice
          ? {
              priceSpecification: {
                '@type': 'UnitPriceSpecification',
                priceType: 'https://schema.org/StrikethroughPrice',
                price: price(product.oldPrice),
                priceCurrency: SITE.currency,
              },
            }
          : {}),
      };

  const ratings = (product.ratings ?? []).filter(r => r && r.ratingNumber > 0);
  const node: Node = {
    '@type': 'Product',
    '@id': `${url}#product`,
    name,
    description,
    url,
    sku: String(product.id),
    productID: String(product.id),
    category: category.filter((v, i, all) => v && all.indexOf(v) === i).join(' > ') || undefined,
    image: images.length ? images : undefined,
    offers,
    mainEntityOfPage: { '@id': `${url}#webpage` },
  };

  if (product.totalReviews > 0 && product.averageRating > 0) {
    node['aggregateRating'] = {
      '@type': 'AggregateRating',
      ratingValue: Number(product.averageRating).toFixed(1),
      reviewCount: product.totalReviews,
      bestRating: 5,
      worstRating: 1,
    };
  }
  if (ratings.length) {
    node['review'] = ratings.slice(0, 10).map(r => ({
      '@type': 'Review',
      reviewRating: { '@type': 'Rating', ratingValue: r.ratingNumber, bestRating: 5, worstRating: 1 },
      author: { '@type': 'Person', name: String(r.ratingName || r.createdBy || (lang === 'ar' ? 'عميل' : 'Customer')) },
      ...(r.content ? { reviewBody: r.content } : {}),
      ...(r.createdAt ? { datePublished: r.createdAt.slice(0, 10) } : {}),
    }));
  }

  const homeName = lang === 'ar' ? 'الرئيسية' : 'Home';
  const productsName = lang === 'ar' ? 'المنتجات' : 'Products';
  const subName = lang === 'ar'
    ? (product.subCategoryNameAr || product.subCategoryName)
    : (product.subCategoryName || product.subCategoryNameAr);
  return [
    webPage('ItemPage', url, name, clip(description), lang, {
      breadcrumb: { '@id': `${url}#breadcrumb` },
      primaryImageOfPage: images[0] ? { '@type': 'ImageObject', url: images[0] } : undefined,
      ...(product.updatedAt ? { dateModified: product.updatedAt } : {}),
    }),
    node,
    breadcrumbList([
      { name: homeName, path: '/' },
      { name: productsName, path: '/product' },
      ...(product.subCategoryId && subName ? [{ name: subName, path: `/product?subCategoryId=${product.subCategoryId}` }] : []),
      { name },
    ], url),
  ];
}

/** The products shown on a listing page, as an ItemList of product URLs. */
export function productItemList(products: ProductSummaryDto[], pageUrl: string, lang: Lang): Node {
  return {
    '@type': 'ItemList',
    '@id': `${pageUrl}#itemlist`,
    numberOfItems: products.length,
    itemListElement: products.slice(0, 60).map((p, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: absoluteUrl(`/product/${p.id}`),
      name: lang === 'ar' ? (p.titleAr || p.title) : (p.title || p.titleAr),
    })),
  };
}

export function productName(p: Pick<ProductDto, 'title' | 'titleAr'>, lang: Lang): string {
  return (lang === 'ar' ? (p.titleAr || p.title) : (p.title || p.titleAr)) ?? '';
}

export function productDescription(p: Pick<ProductDto, 'description' | 'descriptionAr'>, lang: Lang): string {
  return (lang === 'ar' ? (p.descriptionAr || p.description) : (p.description || p.descriptionAr)) ?? '';
}
