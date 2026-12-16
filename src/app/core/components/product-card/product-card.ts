import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ProductSummaryDto } from '../../../home/product/product.models';

const TEXT = {
  ar: { kwd: 'د.ك', outOfStock: 'غير متوفر', addToCart: 'أضف إلى السلة', addToWishlist: 'أضف إلى المفضلة', removeFromWishlist: 'إزالة من المفضلة' },
  en: { kwd: 'KWD', outOfStock: 'Out of Stock', addToCart: 'Add to Cart', addToWishlist: 'Add to wishlist', removeFromWishlist: 'Remove from wishlist' },
};

/** One product card for every product list: picture, discount, heart, name, price and a quick add button. */
@Component({
  selector: 'app-product-card',
  imports: [RouterLink, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './product-card.css',
  template: `
    @let p = product();
    <article class="pcard" [class.is-oos]="!p.isInStock">
      <a class="pcard__media" [routerLink]="['/product', p.id]" tabindex="-1" aria-hidden="true">
        <img [src]="p.mainImage || '/logo-mark.png'" [alt]="name()" loading="lazy" decoding="async" width="400" height="400">
        @if (discount()) {
          <span class="pcard__badge"><bdi dir="ltr">-{{ discount() }}%</bdi></span>
        }
        @if (!p.isInStock) {
          <span class="pcard__oos">{{ text().outOfStock }}</span>
        }
      </a>
      <button type="button" class="pcard__heart" [class.is-on]="inWishlist()" [attr.aria-pressed]="inWishlist()"
              (click)="wishlist.emit()" [attr.aria-label]="(inWishlist() ? text().removeFromWishlist : text().addToWishlist) + ' ' + name()">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z" /></svg>
      </button>
      <div class="pcard__body">
        <span class="pcard__sub">{{ lang() === 'ar' ? (p.subCategoryNameAr || p.subCategoryName) : p.subCategoryName }}</span>
        <a class="pcard__title" [routerLink]="['/product', p.id]">{{ name() }}</a>
        @if (p.averageRating > 0) {
          <span class="pcard__rating"><span aria-hidden="true">★</span> {{ p.averageRating | number:'1.1-1' }} <small>({{ p.totalReviews }})</small></span>
        }
        <div class="pcard__foot">
          <span class="pcard__price">
            <b>{{ p.newPrice.toFixed(3) }} {{ text().kwd }}</b>
            @if (p.oldPrice > p.newPrice) { <s>{{ p.oldPrice.toFixed(3) }}</s> }
          </span>
          <button type="button" class="pcard__add" [disabled]="!p.isInStock" (click)="add.emit()"
                  [attr.aria-label]="text().addToCart + ' ' + name()">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          </button>
        </div>
      </div>
    </article>
  `,
})
export class ProductCard {
  readonly product = input.required<ProductSummaryDto>();
  readonly lang = input<'ar' | 'en'>('ar');
  /** Passed on its own so a changed heart re-renders even when the product object is mutated in place. */
  readonly inWishlist = input(false);
  readonly add = output<void>();
  readonly wishlist = output<void>();

  protected readonly text = computed(() => TEXT[this.lang()]);
  protected readonly name = computed(() => {
    const p = this.product();
    return this.lang() === 'ar' ? (p.titleAr || p.title) : (p.title || p.titleAr);
  });
  protected readonly discount = computed(() => {
    const { oldPrice, newPrice } = this.product();
    return oldPrice > newPrice && oldPrice > 0 ? Math.round((1 - newPrice / oldPrice) * 100) : 0;
  });
}
