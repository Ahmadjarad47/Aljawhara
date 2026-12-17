import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Params, provideRouter, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { Product } from './product';
import { ProductService } from './product-service';
import { CartService } from '../../core/service/cart-service';
import { WishlistService } from '../../core/service/wishlist-service';

describe('Products page filters (horizontal bar, URL as the source of truth)', () => {
  let fixture: ComponentFixture<Product>;
  let page: Product;
  let el: HTMLElement;
  let http: HttpTestingController;
  let api: string;
  let params: BehaviorSubject<Params>;
  let navigate: jasmine.Spy;
  const categories = [
    { id: 2, name: 'Detergents', nameAr: 'المنظفات', productCount: 66, isActive: true,
      subCategories: [{ id: 21, name: 'Laundry', nameAr: 'منتجات الغسيل', productCount: 27, categoryId: 2 }] },
    { id: 5, name: 'Boxes', nameAr: 'علب', productCount: 119, isActive: true, subCategories: [] }
  ];

  beforeEach(async () => {
    params = new BehaviorSubject<Params>({});
    TestBed.configureTestingModule({
      imports: [Product],
      providers: [
        provideZonelessChangeDetection(), provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: ActivatedRoute, useValue: { queryParams: params.asObservable(), snapshot: { queryParams: {} } } },
        { provide: CartService, useValue: {} },
        { provide: WishlistService, useValue: { getWishlistItems: () => [] } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(ProductService).api;
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(Product);
    page = fixture.componentInstance;
    el = fixture.nativeElement;
    fixture.detectChanges();
    http.match(request => request.url.endsWith('Categories')).forEach(request => request.flush(categories));
    flushProducts(66);
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture.destroy();
    http.match(() => true).forEach(request => request.flush({ products: [], totalCount: 0 }));
  });

  function flushProducts(total: number) {
    http.match(request => request.url === `${api}Products`).forEach(request => request.flush({ products: [], totalCount: total }));
  }

  async function setUrl(query: Params) {
    params.next(query);
    fixture.detectChanges();
    flushProducts(10);
    await fixture.whenStable();
  }

  it('reads every filter from the address and resets what the address no longer has', async () => {
    await setUrl({ categoryId: '2', minPrice: '0.5', maxPrice: '1', inStock: 'true', onSale: 'true',
      newArrival: 'true', sortBy: 'bestDiscount', page: '3', search: 'كوب' });
    expect(page.filters$()).toEqual(jasmine.objectContaining({
      categoryId: 2, minPrice: 0.5, maxPrice: 1, inStock: true, onSale: true, newArrival: true,
      sortBy: 'bestDiscount', pageNumber: 3, searchTerm: 'كوب'
    }));

    await setUrl({ categoryId: '2' });
    expect(page.filters$()).toEqual(jasmine.objectContaining({
      categoryId: 2, minPrice: undefined, maxPrice: undefined, inStock: undefined, onSale: undefined,
      newArrival: undefined, sortBy: 'newest', pageNumber: 1, searchTerm: undefined
    }));
  });

  it('falls back from sorts the server does not support', async () => {
    await setUrl({ sortBy: 'nameAsc' });
    expect(page.sortBy()).toBe('newest');
    await setUrl({ sortBy: 'mostRating' });
    expect(page.sortBy()).toBe('highRating');
  });

  it('sorts by price both ways and sends it to the server', async () => {
    await setUrl({ sortBy: 'priceAsc' });
    expect(page.sortBy()).toBe('priceAsc');
    expect(page.filters$()).toEqual(jasmine.objectContaining({ sortBy: 'priceAsc' }));
    await setUrl({ sortBy: 'priceDesc' });
    expect(page.sortBy()).toBe('priceDesc');
    expect(page.sortLabel('priceAsc')).toBe('السعر: من الأقل');
    expect(page.sortLabel('priceDesc')).toBe('السعر: من الأعلى');
    const options = [...fixture.nativeElement.querySelectorAll('select.fselect option')].map((o: HTMLOptionElement) => o.value);
    expect(options).toContain('priceAsc');
    expect(options).toContain('priceDesc');
  });

  const lastQuery = () => navigate.calls.mostRecent().args[1].queryParams as Params;

  it('writes a filter change into the address and goes back to the first page', async () => {
    await setUrl({ categoryId: '2', page: '3' });
    page.setToggle('inStock', true);
    expect(lastQuery()).toEqual({ categoryId: '2', inStock: 'true' });
    page.setSort('highRating');
    expect(lastQuery()).toEqual({ categoryId: '2', inStock: 'true', sortBy: 'highRating' });
    page.selectCategory(5);
    expect(lastQuery()).toEqual({ categoryId: '5', inStock: 'true', sortBy: 'highRating' });
  });

  it('keeps every change when several arrive before the address updates', async () => {
    await setUrl({ categoryId: '2' });
    // Three quick clicks: none of these navigations has finished yet.
    page.setToggle('inStock', true);
    page.setToggle('onSale', true);
    page.setToggle('newArrival', true);
    expect(lastQuery()).toEqual({ categoryId: '2', inStock: 'true', onSale: 'true', newArrival: 'true' });
  });

  it('treats the header "Offers" link (bestDiscount) as the discounted toggle', async () => {
    await setUrl({ bestDiscount: 'true', sortBy: 'bestDiscount' });
    expect(page.isDiscounted()).toBeTrue();
    page.setToggle('onSale', false);
    expect(lastQuery()).toEqual({ sortBy: 'bestDiscount' });
  });

  it('lists applied filters by name and clears them while keeping the category', async () => {
    await setUrl({ categoryId: '2', minPrice: '0.5', maxPrice: '1', inStock: 'true', search: 'كوب' });
    fixture.detectChanges();
    const chips = [...el.querySelectorAll('.applied__chip')].map(chip => chip.textContent!.replace(/\s+/g, ' ').trim());
    expect(chips.some(text => text.includes('كوب'))).toBeTrue();
    expect(chips.some(text => text.includes('0.5') && text.includes('1'))).toBeTrue();
    expect(chips.some(text => text.includes('متوفر'))).toBeTrue();

    page.clearAllFilters();
    expect(lastQuery()).toEqual({ categoryId: '2' });
  });

  it('applies a price range only from the panel button', () => {
    page.priceDraft.set({ min: 0.5, max: 1 });
    expect(navigate).not.toHaveBeenCalled();
    page.applyPriceDraft();
    expect(lastQuery()).toEqual({ minPrice: '0.5', maxPrice: '1' });
  });

  it('keeps the phone sheet as a draft until "show results"', () => {
    page.openSheet();
    page.sheetDraft.update(draft => ({ ...draft, inStock: true, sortBy: 'oldest', categoryId: 5 }));
    expect(navigate).not.toHaveBeenCalled();
    page.applySheet();
    expect(lastQuery()).toEqual({ inStock: 'true', sortBy: 'oldest', categoryId: '5' });
    expect(page.isSheetOpen()).toBeFalse();
  });

  it('shows the filter bar without the rating filter, the list/grid toggle or a second search box', () => {
    expect(el.querySelector('.filterbar')).not.toBeNull();
    expect(el.textContent).not.toContain(page.t('rating'));
    expect(el.querySelector('[aria-label*="list view"]')).toBeNull();
    expect(el.querySelector('.product-theme input[type="text"]')).toBeNull();
    const toggles = [...el.querySelectorAll('.filterbar [aria-pressed]')];
    expect(toggles.length).toBe(3);
  });
});
