import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { throwError } from 'rxjs';
import { PaymentTimingStepComponent } from './payment-timing-step';
import { ServiceStepper } from '../service-stepper';
import { CartService } from '../../service/cart-service';
import { CheckoutPaymentService } from '../../service/checkout-payment.service';

describe('PaymentTimingStepComponent', () => {
  let saved: Record<string, string | null>;
  let createOrder: jasmine.Spy;
  const keys = ['cart_items', 'language'];

  beforeEach(() => {
    saved = Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)]));
    localStorage.setItem('language', 'ar');
    localStorage.setItem('cart_items', JSON.stringify([
      { id: 'x', productId: 10, name: 'صحون', image: '', price: 1, quantity: 1, addedAt: new Date() },
      { id: 'y', productId: 104, name: 'أكياس تعبئة', image: '', price: 3.75, quantity: 2, addedAt: new Date(),
        selectedVariants: { 62: 79 } },
    ]));
    createOrder = jasmine.createSpy('createOrder');
    TestBed.configureTestingModule({
      imports: [PaymentTimingStepComponent],
      providers: [
        provideZonelessChangeDetection(), provideRouter([]),
        { provide: CheckoutPaymentService, useValue: { createOrder } },
        { provide: ServiceStepper, useValue: {
          checkoutData: signal({ address: { fullName: 'بدر', phoneNumber: '67070814', addressLine1: 'عبدالله مبارك', isDefault: true } }),
          updateCheckoutData: () => undefined, reset: () => undefined,
        } },
      ],
    });
  });

  afterEach(() => {
    for (const key of keys) {
      if (saved[key] === null) localStorage.removeItem(key);
      else localStorage.setItem(key, saved[key]!);
    }
  });

  it("shows which product's option changed", async () => {
    createOrder.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400,
      error: { code: 'OPTION_UNAVAILABLE', productId: 104, message: 'OPTION_UNAVAILABLE' } })));
    const step = TestBed.createComponent(PaymentTimingStepComponent).componentInstance;

    await step.createOrder();

    expect(step.error()).toBe('تغيّر خيار "أكياس تعبئة". افتح السلة واختره من جديد.');
    expect(TestBed.inject(CartService).getCartItems().length).toBe(2);
  });

  it('keeps the generic message for other errors', async () => {
    createOrder.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    const step = TestBed.createComponent(PaymentTimingStepComponent).componentInstance;

    await step.createOrder();

    expect(step.error()).toBe('تعذر تأكيد الطلب. يرجى المحاولة مجدداً.');
  });
});
