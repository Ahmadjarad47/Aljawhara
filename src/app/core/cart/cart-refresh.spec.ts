import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { ProductDto } from '../../home/product/product.models';
import { ProductVariantDto } from '../../admin/product/product.models';
import { ProductService } from '../../home/product/product-service';
import { CartItem } from '../../Models/order';
import { CartService } from '../service/cart-service';
import { CartRefresh } from './cart-refresh';

describe('CartRefresh', () => {
  let saved: string | null;
  let catalog: Record<number, () => Observable<ProductDto>>;
  let getProductById: jasmine.Spy;

  const size = (): ProductVariantDto => ({ id: 62, name: 'Size', nameAr: 'القياس', values: [
    { id: 78, value: '20x30', valueAr: '20×30', price: 0.25 },
    { id: 79, value: '28x40', valueAr: '28×40', price: 3.75 },
  ] });
  const single = (): ProductVariantDto => ({ id: 3, name: 'Package', nameAr: 'سعر الكرتون', values: [
    { id: 4, value: '.', valueAr: '.', price: 13 },
  ] });
  function product(id: number, newPrice: number, variants: ProductVariantDto[] = []): ProductDto {
    return { id, title: 'Bags', titleAr: 'أكياس', newPrice, oldPrice: 0, variants } as unknown as ProductDto;
  }
  function line(fields: Partial<CartItem> & Pick<CartItem, 'id' | 'productId' | 'price'>): CartItem {
    return { name: 'أكياس قديمة', image: '', quantity: 1, addedAt: new Date(), ...fields };
  }
  function seed(items: CartItem[]): void {
    localStorage.setItem('cart_items', JSON.stringify(items));
  }
  function setup(): { refresh: CartRefresh; cart: CartService } {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: ProductService, useValue: { getProductById } },
      ],
    });
    return { refresh: TestBed.inject(CartRefresh), cart: TestBed.inject(CartService) };
  }
  const status = (code: number) => () => throwError(() => new HttpErrorResponse({ status: code }));

  beforeEach(() => {
    saved = localStorage.getItem('cart_items');
    catalog = {};
    getProductById = jasmine.createSpy('getProductById').and.callFake((id: number) =>
      catalog[id] ? catalog[id]() : throwError(() => new HttpErrorResponse({ status: 404 })));
  });

  afterEach(() => {
    if (saved === null) localStorage.removeItem('cart_items');
    else localStorage.setItem('cart_items', saved);
  });

  it('updates a stale price and reports it', async () => {
    seed([line({ id: 'a', productId: 104, price: 0.25, selectedVariants: { 62: 79 } })]);
    catalog[104] = () => of(product(104, 1.25, [single(), size()]));
    const { refresh, cart } = setup();

    const result = await refresh.refresh();

    expect(result).toEqual({ changed: ['أكياس'], hasProblems: false });
    const [item] = cart.getCartItems();
    expect(item.price).toBe(3.75);
    expect(item.optionsText).toBe('القياس: 28×40');
    expect(item.selectedVariants).toEqual({ 62: 79 });
    expect(item.problem).toBeUndefined();
    expect(JSON.parse(localStorage.getItem('cart_items')!)[0].price).toBe(3.75);
  });

  it('uses the English product name for an English page', async () => {
    seed([line({ id: 'a', productId: 104, price: 0.25, selectedVariants: { 62: 79 } })]);
    catalog[104] = () => of(product(104, 1.25, [size()]));
    const { refresh } = setup();

    expect((await refresh.refresh('en')).changed).toEqual(['Bags']);
  });

  it('marks a line whose option is gone', async () => {
    seed([line({ id: 'a', productId: 104, price: 0.25, selectedVariants: { 62: 999 } })]);
    catalog[104] = () => of(product(104, 1.25, [size()]));
    const { refresh, cart } = setup();

    const result = await refresh.refresh();

    expect(result).toEqual({ changed: [], hasProblems: true });
    const [item] = cart.getCartItems();
    expect(item.problem).toBe('option-gone');
    expect(item.price).toBe(0.25);
  });

  it('marks a line whose product is gone', async () => {
    seed([line({ id: 'a', productId: 55, price: 2 })]);
    const { refresh, cart } = setup();

    const result = await refresh.refresh();

    expect(result).toEqual({ changed: [], hasProblems: true });
    expect(cart.getCartItems()[0].problem).toBe('product-gone');
    expect(JSON.parse(localStorage.getItem('cart_items')!)[0].problem).toBe('product-gone');
  });

  it('leaves lines alone on a network error', async () => {
    const before = [line({ id: 'a', productId: 104, price: 0.25, selectedVariants: { 62: 999 } })];
    seed(before);
    catalog[104] = status(0);
    const { refresh, cart } = setup();

    const result = await refresh.refresh();

    expect(result).toEqual({ changed: [], hasProblems: false });
    const [item] = cart.getCartItems();
    expect(item.price).toBe(0.25);
    expect(item.problem).toBeUndefined();
    expect(item.selectedVariants).toEqual({ 62: 999 });
  });

  it('drops choices for single-value groups without a problem', async () => {
    seed([line({ id: 'a', productId: 7, price: 6.75, selectedVariants: { 3: 4 } })]);
    catalog[7] = () => of(product(7, 6.75, [single()]));
    const { refresh, cart } = setup();

    const result = await refresh.refresh();

    expect(result).toEqual({ changed: [], hasProblems: false });
    const [item] = cart.getCartItems();
    expect(item.selectedVariants).toEqual({});
    expect(item.optionsText).toBeUndefined();
    expect(item.problem).toBeUndefined();
  });

  it('fetches each product once and merges lines that clean to the same choice', async () => {
    seed([
      line({ id: 'a', productId: 7, price: 6.75, quantity: 2, selectedVariants: { 3: 4 } }),
      line({ id: 'b', productId: 7, price: 6.75, quantity: 3 }),
    ]);
    catalog[7] = () => of(product(7, 6.75, [single()]));
    const { refresh, cart } = setup();

    await refresh.refresh();

    expect(getProductById).toHaveBeenCalledTimes(1);
    const items = cart.getCartItems();
    expect(items.length).toBe(1);
    expect(items[0].id).toBe('a');
    expect(items[0].quantity).toBe(5);
  });

  it('clears an old problem once the line resolves again', async () => {
    seed([line({ id: 'a', productId: 104, price: 0.25, selectedVariants: { 62: 78 }, problem: 'option-gone' })]);
    catalog[104] = () => of(product(104, 1.25, [size()]));
    const { refresh, cart } = setup();

    expect(await refresh.refresh()).toEqual({ changed: [], hasProblems: false });
    expect(cart.getCartItems()[0].problem).toBeUndefined();
  });

  it('does not call the catalog for an empty cart', async () => {
    seed([]);
    const { refresh } = setup();

    expect(await refresh.refresh()).toEqual({ changed: [], hasProblems: false });
    expect(getProductById).not.toHaveBeenCalled();
  });
});
