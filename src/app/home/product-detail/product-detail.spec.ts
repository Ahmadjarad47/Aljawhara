import { PLATFORM_ID, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { ServiceAuth } from '../../auth/service-auth';
import { CartService } from '../../core/service/cart-service';
import { WishlistService } from '../../core/service/wishlist-service';
import { ShippingService } from '../../core/service/shipping.service';
import { CartItem, OrderItemCreateDto } from '../../Models/order';
import { ProductService } from '../product/product-service';
import { ProductDto, ProductSummaryDto } from '../product/product.models';
import { ProductDetail } from './product-detail';

/** A small in-memory cart with the same matching rules as CartService (product id plus chosen options). */
class FakeCart {
  readonly items = signal<CartItem[]>([]);
  private nextId = 1;
  getCartItemsSignal() { return this.items.asReadonly(); }
  getItemByProductId(id: number) { return this.items().find(x => x.productId === id); }
  isProductInCart(id: number) { return !!this.getItemByProductId(id); }
  addItem(item: OrderItemCreateDto) {
    const key = JSON.stringify(item.selectedVariants ?? {});
    const same = this.items().find(x => x.productId === item.productId && JSON.stringify(x.selectedVariants ?? {}) === key);
    if (same) this.items.update(list => list.map(x => x === same ? { ...x, quantity: x.quantity + item.quantity } : x));
    else this.items.update(list => [...list, { ...item, id: `line-${this.nextId++}`, addedAt: new Date() }]);
  }
  updateQuantity(id: string, quantity: number) {
    if (quantity <= 0) { this.removeItem(id); return; }
    this.items.update(list => list.map(x => x.id === id ? { ...x, quantity } : x));
  }
  removeItem(id: string) { this.items.update(list => list.filter(x => x.id !== id)); }
}

describe('Product detail page', () => {
  const base = {
    id: 1, title: 'Bottle', titleAr: 'بطل بلاستك',
    description: 'Bottle description', descriptionAr: 'وصف المنتج',
    categoryName: 'Bottles', categoryNameAr: 'بطل', subCategoryId: 4,
    subCategoryName: 'Bottles', subCategoryNameAr: 'بطل صغيرة',
    images: [], productDetails: [], ratings: [], averageRating: 0, totalReviews: 0,
    newPrice: 1.25, oldPrice: 1.5, isInStock: true, totalInStock: 36, variants: []
  } as unknown as ProductDto;

  let product: ProductDto;
  let cart: FakeCart;
  let related: ProductSummaryDto[];

  beforeEach(() => {
    product = { ...base };
    cart = new FakeCart();
    related = [];
    TestBed.configureTestingModule({
      imports: [ProductDetail],
      providers: [
        provideZonelessChangeDetection(), provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: ActivatedRoute, useValue: { params: of({ id: 1 }) } },
        { provide: ProductService, useValue: {
          getProductById: jasmine.createSpy('getProductById').and.callFake(() => of(product)),
          getRandomProductsBySubCategory: jasmine.createSpy('related').and.callFake(() => of(related)),
          getUserRating: () => of(null),
        } },
        { provide: ShippingService, useValue: { offerText: () => null } },
        { provide: CartService, useValue: cart },
        { provide: WishlistService, useValue: { isProductInWishlist: () => false, toggleItem: () => true } },
        { provide: ServiceAuth, useValue: { isAuthenticated: false } }
      ]
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(ProductDetail);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  async function click(fixture: { detectChanges(): void; whenStable(): Promise<unknown> }, target: Element | null) {
    expect(target).withContext('element to click').not.toBeNull();
    (target as HTMLElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('renders on the server without browser storage, with no empty rating and no tabs', async () => {
    const storage = spyOnProperty(window, 'localStorage', 'get').and.throwError('No browser storage');
    const { fixture, el } = await render();

    expect(() => fixture.checkNoChanges()).not.toThrow();
    expect(storage).not.toHaveBeenCalled();
    expect(el.querySelector('h1')!.textContent).toContain('بطل بلاستك');
    expect(el.querySelector('.pd-placeholder')).not.toBeNull();
    expect(el.querySelector('.pd-about')!.textContent).toContain('وصف المنتج');
    expect(el.querySelector('.pd-rating')).toBeNull();
    expect(el.querySelector('.pd-reviews')).toBeNull();
    expect(el.querySelectorAll('[role="tab"]').length).toBe(0);
    fixture.destroy();
  });

  it('shows the rating and the reviews only when the product has reviews', async () => {
    product = { ...base, averageRating: 4, totalReviews: 1, ratings: [
      { id: 9, content: 'ممتاز', ratingNumber: 4, ratingName: 'سارة', createdAt: '2026-12-01' }
    ] } as unknown as ProductDto;
    const { fixture, el } = await render();

    expect(el.querySelector('.pd-rating')!.textContent).toContain('4');
    expect(el.querySelector('.pd-reviews')!.textContent).toContain('ممتاز');
    fixture.destroy();
  });

  it('hides single-value option groups and starts real ones on their first value', async () => {
    product = { ...base, variants: [
      { id: 2, name: 'Package', nameAr: 'سعر الكرتون', values: [{ id: 3, value: '.', valueAr: '.', price: 13 }] },
      { id: 5, name: 'Color', nameAr: 'اللون', values: [
        { id: 6, value: 'Red', valueAr: 'احمر', price: 9 },
        { id: 7, value: 'Black', valueAr: 'اسود', price: 9 }
      ] }
    ] } as unknown as ProductDto;
    const { fixture, el } = await render();

    const groups = el.querySelectorAll('.pd-option');
    expect(groups.length).toBe(1);
    expect(groups[0].textContent).toContain('اللون');
    expect(el.textContent).not.toContain('سعر الكرتون');
    expect(groups[0].textContent).not.toContain('9.000');
    expect(groups[0].querySelectorAll('button')[0].getAttribute('aria-pressed')).toBe('true');

    await click(fixture, groups[0].querySelectorAll('button')[1]);
    expect(groups[0].querySelectorAll('button')[1].getAttribute('aria-pressed')).toBe('true');

    await click(fixture, el.querySelector('.pd-buy .pd-add'));
    expect(cart.items()[0].selectedVariants).toEqual({ 5: 7 });
    fixture.destroy();
  });

  it('price follows the chosen option', async () => {
    product = { ...base, variants: [
      { id: 62, name: 'Size', nameAr: 'القياس', values: [
        { id: 78, value: '20x30', valueAr: '20×30', price: 0.25 },
        { id: 79, value: '28x40', valueAr: '28×40', price: 3.75 }
      ] }
    ] } as unknown as ProductDto;
    const { fixture, el } = await render();

    const group = el.querySelector('.pd-option')!;
    await click(fixture, group.querySelectorAll('button')[1]);
    expect(el.querySelector('.pd-price b')!.textContent).toContain('3.750');
    expect(el.querySelector('.pd-price s')).toBeNull();

    await click(fixture, el.querySelector('.pd-buy .pd-add'));
    expect(cart.items().length).toBe(1);
    expect(cart.items()[0].price).toBe(3.75);
    expect(cart.items()[0].optionsText).toBe('القياس: 28×40');
    expect(cart.items()[0].selectedVariants).toEqual({ 62: 79 });
    fixture.destroy();
  });

  const sized = () => ({ ...base, variants: [
    { id: 62, name: 'Size', nameAr: 'القياس', values: [
      { id: 78, value: '20x30', valueAr: '20×30', price: 0.25 },
      { id: 79, value: '28x40', valueAr: '28×40', price: 3.75 }
    ] }
  ] } as unknown as ProductDto);

  it('starts on the first size and shows its price on first load', async () => {
    product = sized();
    const { fixture, el } = await render();

    const buttons = el.querySelector('.pd-option')!.querySelectorAll('button');
    expect(buttons[0].getAttribute('aria-pressed')).toBe('true');
    expect(buttons[1].getAttribute('aria-pressed')).toBe('false');
    expect(el.querySelector('.pd-price b')!.textContent).toContain('0.250');
    fixture.destroy();
  });

  it('re-adding the product replaces a line whose option is gone and keeps its quantity', async () => {
    product = sized();
    cart.items.set([{ id: 'old', productId: 1, name: 'x', image: '', price: 1, quantity: 3, addedAt: new Date(),
      selectedVariants: { 62: 999 }, problem: 'option-gone' }]);
    const { fixture, el } = await render();

    await click(fixture, el.querySelector('.pd-buy .pd-add'));

    expect(cart.items().length).toBe(1);
    expect(cart.items()[0]).toEqual(jasmine.objectContaining({ quantity: 3, price: 0.25, selectedVariants: { 62: 78 } }));
    expect(cart.items().some(item => !!item.problem)).toBeFalse();
    fixture.destroy();
  });

  it('caps the replacing line at the stock and ignores flagged lines when counting stock', async () => {
    product = { ...sized(), totalInStock: 2 };
    cart.items.set([{ id: 'old', productId: 1, name: 'x', image: '', price: 1, quantity: 5, addedAt: new Date(),
      selectedVariants: { 62: 999 }, problem: 'option-gone' }]);
    const { fixture, el } = await render();

    await click(fixture, el.querySelector('.pd-buy .pd-add'));

    expect(cart.items().length).toBe(1);
    expect(cart.items()[0].quantity).toBe(2);
    expect(cart.items()[0].problem).toBeUndefined();
    fixture.destroy();
  });

  it('adds one item with the Arabic name and the logo when the product has no image, then shows a counter', async () => {
    const { fixture, el } = await render();
    await click(fixture, el.querySelector('.pd-buy .pd-add'));

    expect(cart.items().length).toBe(1);
    expect(cart.items()[0].quantity).toBe(1);
    expect(cart.items()[0].name).toBe('بطل بلاستك');
    expect(cart.items()[0].image).toBe('/logo-mark.png');
    expect(el.querySelector('.pd-buy .pd-add')).toBeNull();
    expect(el.querySelector('.pd-buy .pd-qty')!.textContent).toContain('1');
    fixture.destroy();
  });

  it('follows the real cart quantity and never adds the quantity twice', async () => {
    cart.addItem({ productId: 1, name: 'x', image: '', price: 1.25, quantity: 2 });
    const { fixture, el } = await render();

    expect(el.querySelector('.pd-buy .pd-add')).toBeNull();
    expect(el.querySelector('.pd-buy .pd-qty')!.textContent).toContain('2');
    await click(fixture, el.querySelector('.pd-buy .pd-inc'));

    expect(cart.items().length).toBe(1);
    expect(cart.items()[0].quantity).toBe(3);
    expect(el.querySelector('.pd-buy .pd-qty')!.textContent).toContain('3');
    fixture.destroy();
  });

  it('removes the product when the counter goes below one, and stops at the stock', async () => {
    product = { ...base, totalInStock: 2 };
    const { fixture, el } = await render();
    await click(fixture, el.querySelector('.pd-buy .pd-add'));
    await click(fixture, el.querySelector('.pd-buy .pd-inc'));
    expect(cart.items()[0].quantity).toBe(2);
    expect((el.querySelector('.pd-buy .pd-inc') as HTMLButtonElement).disabled).toBeTrue();

    await click(fixture, el.querySelector('.pd-buy .pd-dec'));
    await click(fixture, el.querySelector('.pd-buy .pd-dec'));
    expect(cart.items().length).toBe(0);
    expect(el.querySelector('.pd-buy .pd-add')).not.toBeNull();
    fixture.destroy();
  });

  it('buy now adds the product once and opens the cart', async () => {
    const { fixture, el } = await render();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);

    await click(fixture, el.querySelector('.pd-buynow'));
    await click(fixture, el.querySelector('.pd-buynow'));

    expect(cart.items().length).toBe(1);
    expect(cart.items()[0].quantity).toBe(1);
    expect(navigate).toHaveBeenCalledWith(['/cart']);
    fixture.destroy();
  });

  it('shows plain availability, a low-stock warning, and disables buying when sold out', async () => {
    let view = await render();
    expect(view.el.querySelector('.pd-stock')!.textContent).toContain('متوفر');
    expect(view.el.querySelector('.pd-stock')!.textContent).not.toContain('36');
    view.fixture.destroy();

    product = { ...base, totalInStock: 3 };
    view = await render();
    expect(view.el.querySelector('.pd-stock')!.textContent).toContain('بقي 3 فقط');
    view.fixture.destroy();

    product = { ...base, isInStock: false, totalInStock: 0 };
    view = await render();
    expect(view.el.querySelector('.pd-stock')!.textContent).toContain('نفدت الكمية');
    expect((view.el.querySelector('.pd-buy .pd-add') as HTMLButtonElement).disabled).toBeTrue();
    expect((view.el.querySelector('.pd-buynow') as HTMLButtonElement).disabled).toBeTrue();
    view.fixture.destroy();
  });

  it('loads eight products from the same section and shows them as product cards without the current one', async () => {
    related = [1, 11, 12].map(id => ({ ...base, id, mainImage: '', isActive: true }) as unknown as ProductSummaryDto);
    const { fixture, el } = await render();

    expect(TestBed.inject(ProductService).getRandomProductsBySubCategory).toHaveBeenCalledWith(4, 9);
    expect(el.querySelectorAll('.pd-related .pcard').length).toBe(2);
    fixture.destroy();
  });

  for (const status of [0, 404, 503]) {
    it(`removes previous details, pricing, and related cards after failure ${status}`, async () => {
      related = [11].map(id => ({ ...base, id, mainImage: '', isActive: true }) as unknown as ProductSummaryDto);
      const { fixture, el } = await render();
      expect(fixture.componentInstance.product()?.id).toBe(1);
      const service = TestBed.inject(ProductService);
      (service.getProductById as jasmine.Spy).and.returnValue(throwError(() => ({ status })));
      fixture.componentInstance.loadProduct(2);
      await fixture.whenStable();
      fixture.detectChanges();
      expect(fixture.componentInstance.product()).toBeNull();
      expect(fixture.componentInstance.relatedProducts()).toEqual([]);
      expect(el.querySelector('.pd-price')).toBeNull();
      expect(el.querySelector('[role="alert"]')).not.toBeNull();
      fixture.destroy();
    });
  }

  it('prevents an older detail request from overwriting the latest product', async () => {
    const { fixture } = await render();
    const service = TestBed.inject(ProductService);
    const old = new Subject<ProductDto>();
    (service.getProductById as jasmine.Spy).and.returnValue(old);
    fixture.componentInstance.loadProduct(2);
    (service.getProductById as jasmine.Spy).and.returnValue(of({ ...base, id: 3, newPrice: 7 }));
    fixture.componentInstance.loadProduct(3);
    old.next({ ...base, id: 2 });
    await fixture.whenStable();
    expect(old.observed).toBeFalse();
    expect(fixture.componentInstance.product()?.id).toBe(3);
    fixture.destroy();
  });
});
