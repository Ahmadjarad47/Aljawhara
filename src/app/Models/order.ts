export interface OrderItemCreateDto {
  productId: number;
  name: string;
  image: string;
  price: number;
  quantity: number;
  selectedVariants?: { [variantId: number]: number }; // { variantId: valueId }
  /** The chosen options as the server writes them, e.g. "القياس: 28×40". */
  optionsText?: string;
}

export interface CartItem extends OrderItemCreateDto {
  id: string; // unique id for cart item (timestamp or uuid)
  addedAt: Date;
  couponCode?: string; // Applied coupon code for this cart item
  /** Set when the catalog no longer has the chosen option, or the product itself; such a line blocks checkout. */
  problem?: 'option-gone' | 'product-gone';
}

