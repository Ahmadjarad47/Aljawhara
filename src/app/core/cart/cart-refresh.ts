import { inject, Injectable } from '@angular/core';
import { catchError, defaultIfEmpty, firstValueFrom, from, map, mergeMap, Observable, of, take, timeout, toArray } from 'rxjs';
import { ProductDto } from '../../home/product/product.models';
import { ProductService } from '../../home/product/product-service';
import { CartService } from '../service/cart-service';

export interface CartRefreshResult {
  changed: string[];
  hasProblems: boolean;
  /** True when some product could not be read (network error, 5xx, 429, timeout): its lines were left as saved. */
  unverified: boolean;
  /** The products that could not be read. */
  unverifiedIds: number[];
}

/** How long a product read from the catalog is reused, so going from the cart to checkout reads nothing again. */
const CACHE_MS = 60_000;
/** A product that has not answered by then counts as unread. */
const FETCH_TIMEOUT_MS = 8_000;
/** At most this many product requests run at the same time. */
const MAX_PARALLEL = 6;

/** Re-reads every product in the saved cart, so old lines show today's price and options before checkout. */
@Injectable({ providedIn: 'root' })
export class CartRefresh {
  private readonly cart = inject(CartService);
  private readonly products = inject(ProductService);
  /** The last answer per product: the product, or `null` when it is gone (404). Failures are never kept. */
  private readonly cache = new Map<number, { at: number; product: ProductDto | null }>();

  /** Products read successfully in the last minute come from the cache; the rest (including the ones that failed last time) are read again. */
  async refresh(lang: 'ar' | 'en' = 'ar'): Promise<CartRefreshResult> {
    const ids = [...new Set(this.cart.getCartItems().map(item => item.productId))];
    if (!ids.length) return { changed: [], hasProblems: false, unverified: false, unverifiedIds: [] };

    const catalog = new Map<number, ProductDto | null>();
    const missing: number[] = [];
    for (const id of ids) {
      const hit = this.cache.get(id);
      if (hit && Date.now() - hit.at < CACHE_MS) catalog.set(id, hit.product);
      else missing.push(id);
    }

    const unverifiedIds: number[] = [];
    if (missing.length) {
      const found = await firstValueFrom(from(missing).pipe(
        mergeMap(id => this.fetch(id).pipe(map(product => [id, product] as const)), MAX_PARALLEL),
        toArray(),
      ));
      for (const [id, product] of found) {
        if (product === undefined) {
          unverifiedIds.push(id);
          continue;
        }
        this.cache.set(id, { at: Date.now(), product });
        catalog.set(id, product);
      }
    }

    const changed = catalog.size ? this.cart.applyCatalog(catalog, lang) : [];
    unverifiedIds.sort((a, b) => ids.indexOf(a) - ids.indexOf(b));
    return {
      changed,
      hasProblems: this.cart.getCartItems().some(item => !!item.problem),
      unverified: unverifiedIds.length > 0,
      unverifiedIds,
    };
  }

  /** The product, `null` when it no longer exists (404), `undefined` when it could not be read. */
  private fetch(id: number): Observable<ProductDto | null | undefined> {
    return this.products.getProductById(id).pipe(
      timeout(FETCH_TIMEOUT_MS),
      take(1),
      defaultIfEmpty(undefined),
      catchError((error: { status?: number } | null) => of(error?.status === 404 ? null : undefined)),
    );
  }
}
