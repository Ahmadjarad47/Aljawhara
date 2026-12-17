import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { Cart } from './cart';
import { CartRefresh, CartRefreshResult } from '../../cart/cart-refresh';
import { CouponService } from '../../service/coupon-service';
import { CartService } from '../../service/cart-service';
import { ServiceAuth } from '../../../auth/service-auth';
import { CouponValidationResultDto } from '../../Models/coupon';

describe('Cart page refresh', () => {
  let saved: Record<string, string | null>;
  let refresh: jasmine.Spy<() => Promise<CartRefreshResult>>;
  let validateCoupon: jasmine.Spy;
  const keys = ['cart_items', 'applied_coupon', 'language'];
  const bags = { id: 'a', productId: 104, name: 'أكياس', image: '', price: 3.75, quantity: 1, addedAt: new Date(),
    selectedVariants: { 62: 79 }, optionsText: 'القياس: 28×40' };

  beforeEach(() => {
    saved = Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)]));
    keys.forEach(key => localStorage.removeItem(key));
    localStorage.setItem('language', 'ar');
    localStorage.setItem('cart_items', JSON.stringify([
      bags,
      { id: 'b', productId: 55, name: 'صحون', image: '', price: 2, quantity: 1, addedAt: new Date(), problem: 'product-gone' },
      { id: 'c', productId: 70, name: 'أكواب', image: '', price: 1, quantity: 1, addedAt: new Date(),
        selectedVariants: { 8: 99 }, problem: 'option-gone' },
    ]));
    refresh = jasmine.createSpy('refresh').and.resolveTo(
      { changed: ['أكياس', 'صحون'], hasProblems: true, unverified: false, unverifiedIds: [] });
    validateCoupon = jasmine.createSpy('validateCoupon').and.returnValue(of(null));
    TestBed.configureTestingModule({
      imports: [Cart],
      providers: [
        provideZonelessChangeDetection(), provideRouter([]),
        { provide: CartRefresh, useValue: { refresh } },
        { provide: CouponService, useValue: { validateCoupon } },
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

  async function render(): Promise<{ fixture: ComponentFixture<Cart>; page: HTMLElement }> {
    const fixture = TestBed.createComponent(Cart);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, page: fixture.nativeElement as HTMLElement };
  }

  const checkoutButton = (page: HTMLElement) => page.querySelector('.checkout-button') as HTMLButtonElement;

  it('shows options, line problems and price changes, and blocks checkout', async () => {
    const { fixture, page } = await render();

    expect(page.querySelector('.variant-info bdi')!.textContent!.trim()).toBe('القياس: 28×40');
    const [gone, optionGone] = Array.from(page.querySelectorAll('.line-problem'));
    expect(gone.textContent).toContain('هذا المنتج لم يعد متوفراً');
    expect(gone.querySelector('a')).toBeNull();
    expect(gone.querySelector('button')!.textContent).toContain('احذف السطر');
    expect(optionGone.textContent).toContain('اختر الخيار من جديد أو احذف هذا السطر');
    expect(optionGone.querySelector('a')!.getAttribute('href')).toBe('/product/70');
    expect(optionGone.querySelector('button')).not.toBeNull();
    expect(page.querySelectorAll('.line-problem[role]').length).toBe(0);
    expect(page.querySelector('.price-notice')!.textContent!.trim()).toBe('تغيّر سعر: أكياس، صحون');
    expect(checkoutButton(page).disabled).toBeTrue();
    const summary = page.querySelector('#checkout-fix-lines')!;
    expect(summary.textContent!.trim()).toBe('صحّح الأسطر المعلّمة للمتابعة');
    expect(summary.getAttribute('aria-live')).toBe('polite');
    expect(checkoutButton(page).getAttribute('aria-describedby')).toBe('checkout-fix-lines');
    fixture.destroy();
  });

  it('removing the flagged lines unblocks checkout', async () => {
    const { fixture, page } = await render();

    for (const button of Array.from(page.querySelectorAll('.line-problem button'))) (button as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.querySelectorAll('.line-problem').length).toBe(0);
    expect(checkoutButton(page).disabled).toBeFalse();
    expect(page.querySelector('#checkout-fix-lines')!.textContent!.trim()).toBe('');
    expect(checkoutButton(page).getAttribute('aria-describedby')).toBeNull();
    fixture.destroy();
  });

  it('warns without blocking when prices could not be checked, and retries', async () => {
    localStorage.setItem('cart_items', JSON.stringify([bags]));
    refresh.and.resolveTo({ changed: [], hasProblems: false, unverified: true, unverifiedIds: [104] });
    const { fixture, page } = await render();

    const notice = page.querySelector('.refresh-notice')!;
    expect(notice.textContent).toContain('تعذر التحقق من الأسعار الحالية');
    expect(checkoutButton(page).disabled).toBeFalse();

    refresh.and.resolveTo({ changed: [], hasProblems: false, unverified: false, unverifiedIds: [] });
    (notice.querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(page.querySelector('.refresh-notice')).toBeNull();
    fixture.destroy();
  });

  it('does not apply a coupon validated for a subtotal that changed while it was being checked', async () => {
    localStorage.setItem('cart_items', JSON.stringify([bags]));
    refresh.and.resolveTo({ changed: [], hasProblems: false, unverified: false, unverifiedIds: [] });
    const answer = new Subject<CouponValidationResultDto>();
    validateCoupon.and.returnValue(answer);
    const { fixture, page } = await render();
    const cart = TestBed.inject(CartService);

    fixture.componentInstance.couponCode = 'save10';
    fixture.componentInstance.applyCoupon();
    expect(validateCoupon).toHaveBeenCalledWith({ code: 'SAVE10', orderAmount: 3.75 });
    cart.updateQuantity('a', 2);
    answer.next({ isValid: true, message: '', coupon: { code: 'SAVE10' } as never, discountAmount: 0.375, finalAmount: 3.375 });
    answer.complete();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(cart.hasAppliedCoupon()).toBeFalse();
    expect(cart.getTotalPriceWithDiscount()).toBe(7.5);
    expect(page.querySelector('.coupon-error')!.textContent).toContain('تغيّرت السلة');
    fixture.destroy();
  });
});
