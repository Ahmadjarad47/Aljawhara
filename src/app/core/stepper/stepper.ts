import { Component, computed, inject, OnInit, signal, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ShippingStepComponent } from './shipping-step/shipping-step';
import { PaymentTimingStepComponent } from './payment-timing-step/payment-timing-step';
import { CartService } from '../service/cart-service';
import { ServiceStepper } from './service-stepper';
import { CartRefresh } from '../cart/cart-refresh';

@Component({
  selector: 'app-stepper',
  standalone: true,
  imports: [CommonModule, RouterLink, ShippingStepComponent, PaymentTimingStepComponent],
  templateUrl: './stepper.html',
  styleUrl: './stepper.css'
})
export class StepperComponent implements OnInit {
  private cartService = inject(CartService);
  private stepperService = inject(ServiceStepper);
  private cartRefresh = inject(CartRefresh);
  shipping = viewChild(ShippingStepComponent);
  payment = viewChild(PaymentTimingStepComponent);
  isSubmitting = signal(false);
  currentLanguage = signal<'ar' | 'en'>(localStorage.getItem('language') === 'en' ? 'en' : 'ar');
  cartItems = this.cartService.getCartItemsSignal();
  subtotal = computed(() => this.cartItems().reduce((sum, item) => sum + item.price * item.quantity, 0));
  deliveryFee = computed(() => this.shipping()?.deliveryFee() ?? null);
  discount = computed(() => this.cartService.getDiscountAmount());
  total = computed(() => this.deliveryFee() === null ? null : this.cartService.getTotalPriceWithDiscount() + this.deliveryFee()!);
  translations = {
    ar: {
      checkoutTitle: 'إتمام الطلب', checkoutSubtitle: 'أدخل بيانات التوصيل واختر طريقة الدفع في صفحة واحدة',
      orderSummary: 'ملخص الطلب', quantity: 'الكمية', subtotal: 'المجموع الفرعي', deliveryFee: 'رسوم التوصيل',
      discount: 'الخصم', total: 'الإجمالي', confirmOrder: 'تأكيد الطلب', backToCart: 'العودة للسلة',
      processing: 'جاري تأكيد الطلب...', cartEmpty: 'سلة التسوق فارغة',
      optionGone: 'اختر الخيار من جديد أو احذف هذا السطر', productGone: 'هذا المنتج لم يعد متوفراً', openProduct: 'افتح المنتج',
      removeLine: 'احذف السطر', fixLines: 'صحّح الأسطر المعلّمة للمتابعة',
      unverified: 'تعذر التحقق من الأسعار الحالية', retry: 'إعادة المحاولة',
      priceChanged: 'تغيّر سعر: {names}',
    },
    en: {
      checkoutTitle: 'Checkout', checkoutSubtitle: 'Enter delivery details and choose your payment method on one page',
      orderSummary: 'Order summary', quantity: 'Quantity', subtotal: 'Subtotal', deliveryFee: 'Delivery fee',
      discount: 'Discount', total: 'Total', confirmOrder: 'Confirm order', backToCart: 'Back to cart',
      processing: 'Confirming your order...', cartEmpty: 'Your cart is empty',
      optionGone: 'Choose the option again or remove this line', productGone: 'This product is no longer available', openProduct: 'Open product',
      removeLine: 'Remove line', fixLines: 'Fix the marked lines to continue',
      unverified: "Couldn't check current prices", retry: 'Retry',
      priceChanged: 'Price changed: {names}',
    },
  } as const;

  t(key: keyof typeof this.translations.ar): string {
    return this.translations[this.currentLanguage()][key];
  }

  /** Names of products whose saved price changed when the cart was re-read from the catalog. */
  priceChanges = signal<string[]>([]);
  hasProblems = computed(() => this.cartItems().some(item => !!item.problem));
  /** True while the cart is being re-read from the catalog: the order waits for today's prices. */
  refreshing = signal(false);
  /** Products whose current price could not be read in the last refresh. */
  unverifiedIds = signal<number[]>([]);
  /**
   * A line with options whose product could not be read may be priced differently by the server:
   * confirmation waits for a successful retry. Lines without options keep the product price and only show the notice.
   */
  unverifiedBlocks = computed(() => {
    const ids = this.unverifiedIds();
    return this.cartItems().some(item => ids.includes(item.productId) && Object.keys(item.selectedVariants ?? {}).length > 0);
  });

  ngOnInit(): void {
    void this.refreshCart();
  }

  removeLine(id: string): void {
    this.cartService.removeItem(id);
  }

  retryRefresh(): void {
    if (!this.refreshing()) void this.refreshCart();
  }

  priceNotice(): string {
    const separator = this.currentLanguage() === 'ar' ? '، ' : ', ';
    return this.t('priceChanged').replace('{names}', this.priceChanges().join(separator));
  }

  private async refreshCart(): Promise<void> {
    this.refreshing.set(true);
    try {
      const result = await this.cartRefresh.refresh(this.currentLanguage());
      this.priceChanges.set(result.changed);
      this.unverifiedIds.set(result.unverifiedIds);
    } catch {
      // Unexpected: treat every product as unread, so lines with options wait for a retry.
      this.unverifiedIds.set([...new Set(this.cartItems().map(item => item.productId))]);
    } finally {
      this.refreshing.set(false);
    }
  }

  canConfirm(): boolean {
    const shipping = this.shipping();
    return !!this.cartItems().length && !this.hasProblems() && !this.refreshing() && !this.unverifiedBlocks()
      && !!shipping?.isFormValid()
      && shipping.shippingReady() && this.deliveryFee() !== null
      && !shipping.isLoading() && !shipping.isSubmitting() && !this.isSubmitting();
  }

  async confirmOrder(): Promise<void> {
    const shipping = this.shipping();
    const payment = this.payment();
    if (!this.canConfirm() || !shipping || !payment) return;
    this.isSubmitting.set(true);
    try {
      if (await shipping.saveAddress()) await payment.createOrder();
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
