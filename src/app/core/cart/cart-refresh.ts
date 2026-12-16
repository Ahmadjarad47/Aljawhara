import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ProductDto } from '../../home/product/product.models';
import { ProductService } from '../../home/product/product-service';
import { CartService } from '../service/cart-service';

/** Re-reads every product in the saved cart, so old lines show today's price and options before checkout. */
@Injectable({ providedIn: 'root' })
export class CartRefresh {
  private readonly cart = inject(CartService);
  private readonly products = inject(ProductService);

  async refresh(lang: 'ar' | 'en' = 'ar'): Promise<{ changed: string[]; hasProblems: boolean }> {
    const ids = [...new Set(this.cart.getCartItems().map(item => item.productId))];
    if (!ids.length) return { changed: [], hasProblems: false };
    const found = await Promise.all(ids.map(id => this.fetch(id)));
    const catalog = new Map<number, ProductDto | null>();
    ids.forEach((id, i) => { if (found[i] !== undefined) catalog.set(id, found[i]); });
    const changed = catalog.size ? this.cart.applyCatalog(catalog, lang) : [];
    return { changed, hasProblems: this.cart.getCartItems().some(item => !!item.problem) };
  }

  /** The product, `null` when it no longer exists (404), `undefined` when it could not be read. */
  private async fetch(id: number): Promise<ProductDto | null | undefined> {
    try {
      return await firstValueFrom(this.products.getProductById(id));
    } catch (error) {
      return (error as { status?: number } | null)?.status === 404 ? null : undefined;
    }
  }
}
