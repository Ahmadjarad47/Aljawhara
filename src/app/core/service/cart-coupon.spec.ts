import { CouponDto, CouponType, CouponValidationResultDto } from '../Models/coupon';
import { ProductDto } from '../../home/product/product.models';
import { CartService } from './cart-service';

describe('Cart coupon total', () => {
  const keys = ['cart_items', 'applied_coupon'];
  let saved: Record<string, string | null>;

  const coupon = { id: 1, code: 'SAVE10', type: CouponType.Percentage, value: 10 } as unknown as CouponDto;
  const validation = (subtotal: number): CouponValidationResultDto =>
    ({ isValid: true, message: '', coupon, discountAmount: subtotal / 10, finalAmount: subtotal * 0.9 });

  beforeEach(() => {
    saved = Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)]));
    keys.forEach(key => localStorage.removeItem(key));
    localStorage.setItem('cart_items', JSON.stringify([
      { id: 'a', productId: 104, name: 'أكياس', image: '', price: 0.25, quantity: 4, addedAt: new Date(), selectedVariants: { 62: 79 } },
    ]));
  });

  afterEach(() => {
    for (const key of keys) {
      if (saved[key] === null) localStorage.removeItem(key);
      else localStorage.setItem(key, saved[key]!);
    }
  });

  function withCoupon(): CartService {
    const cart = new CartService();
    cart.applyCoupon(coupon, validation(1));
    expect(cart.getTotalPriceWithDiscount()).toBeCloseTo(0.9, 3);
    return cart;
  }

  it('stops using the old final amount after the catalog raises a price', () => {
    const cart = withCoupon();
    cart.applyCatalog(new Map([[104, { id: 104, title: 'Bags', titleAr: 'أكياس', newPrice: 1.25, variants: [
      { id: 62, name: 'Size', nameAr: 'القياس', values: [
        { id: 78, value: '20x30', valueAr: '20×30', price: 0.25 },
        { id: 79, value: '28x40', valueAr: '28×40', price: 3.75 },
      ] },
    ] } as unknown as ProductDto]]));

    expect(cart.getTotalPrice()).toBe(15);
    expect(cart.getTotalPriceWithDiscount()).toBe(15);
    expect(cart.getDiscountAmount()).toBe(0);
    expect(cart.hasAppliedCoupon()).toBeFalse();
    expect(new CartService().getTotalPriceWithDiscount()).toBe(15);
  });

  it('stops using the old final amount after the quantity changes', () => {
    const cart = withCoupon();
    cart.updateQuantity('a', 8);

    expect(cart.getTotalPriceWithDiscount()).toBe(2);
    expect(cart.getDiscountAmount()).toBe(0);
    expect(cart.hasAppliedCoupon()).toBeFalse();
  });

  it('ignores a validation computed for a different subtotal', () => {
    const cart = new CartService();
    cart.applyCoupon(coupon, validation(0.5), 0.5);

    expect(cart.getTotalPriceWithDiscount()).toBe(1);
    expect(cart.hasAppliedCoupon()).toBeFalse();
  });

  it('keeps what another tab added when the catalog updates the cart', () => {
    const thisTab = new CartService();
    const otherTab = new CartService();
    otherTab.addItem({ productId: 7, name: 'أكواب', image: '', price: 0.5, quantity: 2 });

    thisTab.applyCatalog(new Map([[104, null]]));

    const items = thisTab.getCartItems();
    expect(items.map(item => item.productId)).toEqual([104, 7]);
    expect(items[0].problem).toBe('product-gone');
    expect(JSON.parse(localStorage.getItem('cart_items')!).length).toBe(2);
  });

  it('keeps a coupon that still matches the cart after a reload', () => {
    withCoupon();
    const reloaded = new CartService();

    expect(reloaded.getTotalPriceWithDiscount()).toBeCloseTo(0.9, 3);
    expect(reloaded.hasAppliedCoupon()).toBeTrue();
  });
});
