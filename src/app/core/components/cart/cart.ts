import { Component, inject, OnInit, OnDestroy, PLATFORM_ID, signal } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { catchError, finalize, of } from 'rxjs';
import { CartService } from '../../service/cart-service';
import { CartRefresh } from '../../cart/cart-refresh';
import { CouponService } from '../../service/coupon-service';
import { OrderSummaryComponent } from '../order-summary/order-summary';
import { CouponDto, CouponValidationDto, CouponValidationResultDto } from '../../Models/coupon';

@Component({
  selector: 'app-cart',
  standalone: true,
  imports: [CommonModule, RouterLink, OrderSummaryComponent, FormsModule],
  templateUrl: './cart.html',
  styleUrl: './cart.css'
})
export class Cart implements OnInit, OnDestroy {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private cartService = inject(CartService);
  private couponService = inject(CouponService);
  private cartRefresh = inject(CartRefresh);
  private languageCheckInterval?: ReturnType<typeof setInterval>;
  private readonly handleStorageChange = (event: StorageEvent) => {
    if (event.key === 'language' && (event.newValue === 'ar' || event.newValue === 'en')) {
      this.currentLanguage.set(event.newValue);
    }
  };

  private readonly updateLanguage = () => {
    try {
      const language = window.localStorage.getItem('language');
      if (language === 'ar' || language === 'en') this.currentLanguage.set(language);
    } catch {
      // Keep the default language if browser storage is blocked.
    }
  };

  // Language management
  currentLanguage = signal<'ar' | 'en'>('ar');

  // Translations object
  translations = {
    ar: {
      breadcrumb: 'مسار التنقل',
      home: 'الرئيسية',
      cartTitle: 'سلة التسوق',
      cartEyebrow: 'اختياراتك من الجوهرة',
      cartDescription: 'كل ما اخترته، في مكان واحد. راجع منتجاتك وأكمل طلبك.',
      selectedProducts: 'المنتجات المختارة',
      currency: 'د.ك',
      perItem: 'للقطعة الواحدة',
      removeItem: 'إزالة المنتج',
      decreaseQuantity: 'تقليل الكمية',
      increaseQuantity: 'زيادة الكمية',
      orderSummary: 'ملخص الطلب والكوبون',
      nextStepTitle: 'خطوة أقرب لإتمام طلبك',
      nextStepDescription: 'يمكنك مراجعة بيانات التوصيل والدفع في الخطوة التالية.',
      couponTitle: 'عندك كود خصم؟',
      couponDescription: 'أضف الكود للاستفادة من الخصم على طلبك.',
      removeCoupon: 'إزالة الكوبون',
      applying: 'جارٍ تطبيق الكوبون',
      emptyEyebrow: 'نبدأ باختيارك الأول',
      discoverProducts: 'اكتشف المنتجات',
      yourCart: 'سلة التسوق الخاصة بك',
      itemsInCart: 'عنصر في السلة',
      clearCart: 'مسح السلة',
      cartEmpty: 'سلة التسوق فارغة',
      browseProducts: 'تصفح المنتجات وأضف العناصر إلى سلة التسوق لرؤيتها هنا.',
      continueShopping: 'متابعة التسوق',
      added: 'تمت الإضافة',
      coupon: 'كوبون:',
      applyCoupon: 'تطبيق كوبون',
      enterCouponCode: 'أدخل رمز الكوبون',
      apply: 'تطبيق',
      couponApplied: 'تم تطبيق الكوبون!',
      discount: 'الخصم:',
      pleaseEnterCoupon: 'يرجى إدخال رمز كوبون',
      invalidCoupon: 'رمز كوبون غير صحيح',
      failedToValidate: 'فشل التحقق من الكوبون. يرجى المحاولة مرة أخرى.',
      failedToApply: 'فشل تطبيق الكوبون. يرجى المحاولة مرة أخرى.',
      each: 'لكل',
      clearCartConfirm: 'هل أنت متأكد أنك تريد مسح سلة التسوق؟',
      variants: 'متغيرات',
      total: 'الإجمالي',
      quantity: 'الكمية',
      optionGone: 'اختر الخيار من جديد أو احذف هذا السطر',
      productGone: 'هذا المنتج لم يعد متوفراً',
      openProduct: 'افتح المنتج',
      removeLine: 'احذف السطر',
      unverified: 'تعذر التحقق من الأسعار الحالية',
      retry: 'إعادة المحاولة',
      couponCartChanged: 'تغيّرت السلة أثناء التحقق من الكوبون، طبّقه مرة أخرى.',
      priceChanged: 'تغيّر سعر: {names}'
    },
    en: {
      breadcrumb: 'Breadcrumb',
      home: 'Home',
      cartTitle: 'Shopping cart',
      cartEyebrow: 'Your Aljawhara picks',
      cartDescription: 'Everything you picked, in one place. Review your items and complete your order.',
      selectedProducts: 'Selected products',
      currency: 'KWD',
      perItem: 'per item',
      removeItem: 'Remove product',
      decreaseQuantity: 'Decrease quantity',
      increaseQuantity: 'Increase quantity',
      orderSummary: 'Order summary and coupon',
      nextStepTitle: 'One step closer to your order',
      nextStepDescription: 'Review delivery and payment details in the next step.',
      couponTitle: 'Have a discount code?',
      couponDescription: 'Add your code to apply a discount to your order.',
      removeCoupon: 'Remove coupon',
      applying: 'Applying coupon',
      emptyEyebrow: 'Start with your first find',
      discoverProducts: 'Discover products',
      yourCart: 'Your Cart',
      itemsInCart: 'item in cart',
      clearCart: 'Clear cart',
      cartEmpty: 'Your cart is empty',
      browseProducts: 'Browse products and add items to your cart to see them here.',
      continueShopping: 'Continue shopping',
      added: 'Added',
      coupon: 'Coupon:',
      applyCoupon: 'Apply Coupon',
      enterCouponCode: 'Enter coupon code',
      apply: 'Apply',
      couponApplied: 'Coupon Applied!',
      discount: 'Discount:',
      pleaseEnterCoupon: 'Please enter a coupon code',
      invalidCoupon: 'Invalid coupon code',
      failedToValidate: 'Failed to validate coupon. Please try again.',
      failedToApply: 'Failed to apply coupon. Please try again.',
      each: 'each',
      clearCartConfirm: 'Are you sure you want to clear your cart?',
      variants: 'variants',
      total: 'Total',
      quantity: 'Quantity',
      optionGone: 'Choose the option again or remove this line',
      productGone: 'This product is no longer available',
      openProduct: 'Open product',
      removeLine: 'Remove line',
      unverified: "Couldn't check current prices",
      retry: 'Retry',
      couponCartChanged: 'Your cart changed while the coupon was being checked. Apply it again.',
      priceChanged: 'Price changed: {names}'
    }
  };

  t(key: string): string {
    const lang = this.currentLanguage();
    return this.translations[lang][key as keyof typeof this.translations['ar']] || key;
  }
  
  // Get cart items from the service
  cartItems = this.cartService.getCartItemsSignal();
  
  // Get applied coupon from the service
  appliedCoupon = this.cartService.getAppliedCouponSignal();
  couponValidationResult = this.cartService.getCouponValidationResultSignal();
  
  // Coupon input
  couponCode = '';
  isApplyingCoupon = signal(false);
  couponError = '';
  
  // Total price
  get totalPrice(): number {
    return this.cartService.getTotalPrice();
  }
  
  // Item count
  get itemCount(): number {
    return this.cartService.getCartItemCount();
  }
  
  // Remove item
  removeItem(itemId: string): void {
    this.cartService.removeItem(itemId);
  }
  
  // Update quantity
  updateQuantity(itemId: string, quantity: number): void {
    this.cartService.updateQuantity(itemId, quantity);
  }
  
  // Clear cart
  clearCart(): void {
    if (confirm(this.t('clearCartConfirm'))) {
      this.cartService.clearCart();
    }
  }
  
  // Get item total
  getItemTotal(price: number, quantity: number): number {
    return price * quantity;
  }

  // Check if item has variants
  hasVariants(item: any): boolean {
    return item.selectedVariants && Object.keys(item.selectedVariants).length > 0;
  }

  // Get variant count
  getVariantCount(item: any): number {
    if (!item.selectedVariants) return 0;
    return Object.keys(item.selectedVariants).length;
  }

  // Apply coupon
  applyCoupon(): void {
    if (!this.couponCode.trim()) {
      this.couponError = this.t('pleaseEnterCoupon');
      return;
    }

    if (this.isApplyingCoupon()) {
      return; // Prevent multiple simultaneous requests
    }

    this.isApplyingCoupon.set(true);
    this.couponError = '';

    const validationDto: CouponValidationDto = {
      code: this.couponCode.trim().toUpperCase(),
      orderAmount: this.totalPrice
    };

    this.couponService.validateCoupon(validationDto)
      .pipe(
        catchError((error: any) => {
          console.error('Error applying coupon:', error);
          let errorMessage = this.t('failedToApply');
          if (error?.error?.message) {
            errorMessage = error.error.message;
          } else if (error?.message) {
            errorMessage = error.message;
          }
          this.couponError = errorMessage;
          return of(null);
        }),
        finalize(() => {
          this.isApplyingCoupon.set(false);
        })
      )
      .subscribe({
        next: (result) => {
          if (!result) {
            if (!this.couponError) {
              this.couponError = this.t('failedToValidate');
            }
            return;
          }
          
          if (result.isValid && result.coupon) {
            // The amounts belong to the subtotal that was sent; a cart change meanwhile needs a new check.
            if (this.cartService.applyCoupon(result.coupon, result, validationDto.orderAmount)) {
              this.couponCode = '';
              this.couponError = '';
            } else {
              this.couponError = this.t('couponCartChanged');
            }
          } else {
            this.couponError = result.message || this.t('invalidCoupon');
          }
        }
      });
  }

  // Remove applied coupon
  removeCoupon(): void {
    this.cartService.removeCoupon();
    this.couponCode = '';
    this.couponError = '';
  }

  // Get discount amount
  get discountAmount(): number {
    return this.cartService.getDiscountAmount();
  }

  // Get total with discount
  get totalWithDiscount(): number {
    return this.cartService.getTotalPriceWithDiscount();
  }

  // Check if coupon is applied
  get hasAppliedCoupon(): boolean {
    return this.cartService.hasAppliedCoupon();
  }

  /** Names of products whose saved price changed when the cart was re-read from the catalog. */
  priceChanges = signal<string[]>([]);

  priceNotice(): string {
    const separator = this.currentLanguage() === 'ar' ? '، ' : ', ';
    return this.t('priceChanged').replace('{names}', this.priceChanges().join(separator));
  }

  /** Products whose current price could not be read; the cart only warns, checkout decides whether to wait. */
  unverifiedIds = signal<number[]>([]);
  refreshing = signal(false);

  retryRefresh(): void {
    if (!this.refreshing()) void this.refreshCart();
  }

  private async refreshCart(): Promise<void> {
    this.refreshing.set(true);
    try {
      const result = await this.cartRefresh.refresh(this.currentLanguage());
      this.priceChanges.set(result.changed);
      this.unverifiedIds.set(result.unverifiedIds);
    } catch {
      // Keep the saved cart; the server checks every line again at checkout.
      this.unverifiedIds.set([...new Set(this.cartItems().map(item => item.productId))]);
    } finally {
      this.refreshing.set(false);
    }
  }

  ngOnInit() {
    if (!this.isBrowser) return;
    this.updateLanguage();
    window.addEventListener('storage', this.handleStorageChange);
    this.languageCheckInterval = setInterval(this.updateLanguage, 500);
    void this.refreshCart();
  }

  ngOnDestroy() {
    if (this.isBrowser) window.removeEventListener('storage', this.handleStorageChange);
    if (this.languageCheckInterval) {
      clearInterval(this.languageCheckInterval);
    }
  }
}
