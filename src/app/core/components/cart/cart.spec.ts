import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Cart } from './cart';
import { CartRefresh } from '../../cart/cart-refresh';
import { CouponService } from '../../service/coupon-service';
import { ServiceAuth } from '../../../auth/service-auth';

describe('Cart page refresh', () => {
  let saved: Record<string, string | null>;
  const keys = ['cart_items', 'applied_coupon', 'language'];

  beforeEach(() => {
    saved = Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)]));
    keys.forEach(key => localStorage.removeItem(key));
    localStorage.setItem('language', 'ar');
    localStorage.setItem('cart_items', JSON.stringify([
      { id: 'a', productId: 104, name: 'أكياس', image: '', price: 3.75, quantity: 1, addedAt: new Date(),
        selectedVariants: { 62: 79 }, optionsText: 'القياس: 28×40' },
      { id: 'b', productId: 55, name: 'صحون', image: '', price: 2, quantity: 1, addedAt: new Date(), problem: 'product-gone' },
    ]));
    TestBed.configureTestingModule({
      imports: [Cart],
      providers: [
        provideZonelessChangeDetection(), provideRouter([]),
        { provide: CartRefresh, useValue: { refresh: () => Promise.resolve({ changed: ['أكياس', 'صحون'], hasProblems: true }) } },
        { provide: CouponService, useValue: { validateCoupon: () => of(null) } },
        { provide: ServiceAuth, useValue: { isAuthenticated: false } },
      ],
    });
  });

  afterEach(() => {
    for (const key of keys) {
      if (saved[key] === null) localStorage.removeItem(key);
      else localStorage.setItem(key, saved[key]!);
    }
  });

  it('shows options, line problems and price changes, and blocks checkout', async () => {
    const fixture = TestBed.createComponent(Cart);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('.variant-info')!.textContent!.trim()).toBe('القياس: 28×40');
    const problem = page.querySelector('.line-problem')!;
    expect(problem.textContent).toContain('هذا المنتج لم يعد متوفراً');
    expect(problem.querySelector('a')!.getAttribute('href')).toBe('/product/55');
    expect(page.querySelector('.price-notice')!.textContent!.trim()).toBe('تغيّر سعر: أكياس، صحون');
    expect((page.querySelector('.checkout-button') as HTMLButtonElement).disabled).toBeTrue();
    fixture.destroy();
  });
});
