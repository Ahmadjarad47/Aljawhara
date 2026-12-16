import { PLATFORM_ID, provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { ServiceAuth } from '../../auth/service-auth';
import { CartService } from '../../core/service/cart-service';
import { ShippingService } from '../../core/service/shipping.service';
import { WishlistService } from '../../core/service/wishlist-service';
import { ProductService } from '../product/product-service';
import { Navbar } from './navbar';

describe('Navbar header (search first)', () => {
  let fixture: ComponentFixture<Navbar>;
  let navbar: Navbar;
  let el: HTMLElement;
  const categories = [
    { id: 4, name: 'Jars', nameAr: 'برطمانات', image: 'https://cdn.test/jars.png', isActive: true, subCategories: [] },
    { id: 12, name: 'Bags', nameAr: 'اكياس', image: 'https://cdn.test/bags.png', isActive: true, subCategories: [] },
    { id: 99, name: 'Hidden', nameAr: 'مخفية', image: null, isActive: false, subCategories: [] }
  ];

  beforeEach(async () => {
    spyOn(Storage.prototype, 'getItem').and.returnValue(null);
    TestBed.configureTestingModule({
      imports: [Navbar],
      providers: [
        provideZonelessChangeDetection(), provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: ActivatedRoute, useValue: { queryParams: of({}) } },
        { provide: ProductService, useValue: {
          getCategories: () => of(categories), searchProducts: () => of([])
        } },
        { provide: ShippingService, useValue: { load: () => of(null), settings: signal(null), offerText: () => null } },
        { provide: CartService, useValue: { getCartItemsSignal: () => signal([]), getCartItemCount: () => 2 } },
        { provide: WishlistService, useValue: { getWishlistItems: () => [], getWishlistItemsSignal: () => signal([]) } },
        { provide: ServiceAuth, useValue: {
          isAuthenticated: false, currentUser: null, isAuthenticated$: of(false), currentUser$: of(null)
        } }
      ]
    });
    fixture = TestBed.createComponent(Navbar);
    navbar = fixture.componentInstance;
    el = fixture.nativeElement;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => fixture?.destroy());

  it('keeps each active category with its picture for the header', () => {
    expect(navbar.categories().map(category => [category.id, category.name, category.image]))
      .toEqual([[4, 'برطمانات', 'https://cdn.test/jars.png'], [12, 'اكياس', 'https://cdn.test/bags.png']]);
  });

  it('searches within the category chosen in the search box', () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    navbar.searchQuery.set('  أكواب ');
    navbar.searchCategoryId.set(4);
    navbar.onSearch();
    expect(navigate).toHaveBeenCalledWith(['/product'], { queryParams: { search: 'أكواب', categoryId: 4 } });

    navbar.searchCategoryId.set(null);
    navbar.onSearch();
    expect(navigate).toHaveBeenCalledWith(['/product'], { queryParams: { search: 'أكواب' } });
  });

  it('shows the header on every screen size, without the old contact strip or offer badges', () => {
    const header = el.querySelector('.site-header') as HTMLElement;
    expect(header).not.toBeNull();
    expect(header.className).not.toContain('hidden');
    expect(header.textContent).not.toContain('0096567070814');
    expect(header.textContent).not.toContain('info@');
    expect(el.querySelector('.offer-badge')).toBeNull();
  });

  it('lists the real categories and an offers link in the category row', () => {
    const links = [...el.querySelectorAll<HTMLAnchorElement>('.hdr-cats__link')].map(link => link.textContent!.trim());
    expect(links).toEqual(['برطمانات', 'اكياس']);
    const offers = el.querySelector<HTMLAnchorElement>('.hdr-cats__offers')!;
    expect(offers.getAttribute('href')).toContain('bestDiscount=true');
  });

  it('opens the all-categories panel on click and closes it with Escape', async () => {
    const toggle = el.querySelector<HTMLButtonElement>('.hdr-cats__all')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('.hdr-mega')).toBeNull();

    toggle.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const items = [...el.querySelectorAll('.hdr-mega__item')];
    expect(items.map(item => item.textContent!.trim())).toEqual(['برطمانات', 'اكياس']);
    expect(el.querySelector<HTMLImageElement>('.hdr-mega__item img')!.getAttribute('src')).toBe('https://cdn.test/jars.png');

    el.querySelector('.hdr-mega')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(el.querySelector('.hdr-mega')).toBeNull();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('leaves search to the header, so the phone bottom bar has no search tab', () => {
    const labels = [...el.querySelectorAll('.bottom-nav > div > *')].map(item => item.textContent!.trim());
    expect(labels.length).toBe(5);
    expect(labels.some(label => label.includes('بحث'))).toBeFalse();
    expect(el.querySelector('.mobile-search-overlay')).toBeNull();
  });

  it('offers the categories as a search scope', () => {
    const options = [...el.querySelectorAll<HTMLOptionElement>('.hdr-search__scope option')].map(option => option.textContent!.trim());
    expect(options).toEqual(['كل الفئات', 'برطمانات', 'اكياس']);
  });
});
