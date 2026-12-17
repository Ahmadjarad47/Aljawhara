import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnDestroy, OnInit, PLATFORM_ID,
  computed, effect, inject, signal, viewChild
} from '@angular/core';
import { DatePipe, DecimalPipe, isPlatformBrowser } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, catchError, of } from 'rxjs';
import { ProductService } from '../product/product-service';
import { ProductDto, ProductSummaryDto } from '../product/product.models';
import { ProductDetailDto, ProductVariantDto, ProductVariantValueDto } from '../../admin/product/product.models';
import { CartService } from '../../core/service/cart-service';
import { realOptionGroups, resolveLine } from '../../core/cart/product-options';
import { ShippingService } from '../../core/service/shipping.service';
import { WishlistService } from '../../core/service/wishlist-service';
import { ToastService } from '../../services/toast.service';
import { ToastComponent } from '../../core/components/toast/toast.component';
import { ProductCard } from '../../core/components/product-card/product-card';
import { SeoService } from '../../core/seo/seo.service';
import { productDescription, productGraph, productName } from '../../core/seo/seo.schema';
import { SITE } from '../../core/seo/seo.config';

type Lang = 'ar' | 'en';
type Choices = Record<number, number>;

/** How many products the "same section" row shows; one extra is requested in case the current product comes back. */
const RELATED_COUNT = 8;
/** At or below this many pieces the page says "only N left". */
const LOW_STOCK = 5;

const TRANSLATIONS = {
  ar: {
    breadcrumb: 'مسار التنقل', home: 'الرئيسية', product: 'منتج',
    loadingProduct: 'جارٍ تحميل المنتج...', noImage: 'صورة المنتج غير متوفرة',
    previousImage: 'الصورة السابقة', nextImage: 'الصورة التالية', productImage: 'صورة المنتج', productImages: 'صور المنتج',
    currency: 'د.ك', youSave: 'وفّر', inStock: 'متوفر', outOfStock: 'نفدت الكمية', onlyLeftBefore: 'بقي', onlyLeftAfter: 'فقط',
    addToCart: 'أضف إلى السلة', buyNow: 'اشتري الآن', inCart: 'في السلة',
    decreaseQuantity: 'تقليل الكمية', increaseQuantity: 'زيادة الكمية',
    addToWishlist: 'أضف إلى المفضلة', removeFromWishlist: 'إزالة من المفضلة',
    addedToWishlist: 'تمت إضافة المنتج إلى المفضلة', removedFromWishlist: 'تمت إزالة المنتج من المفضلة',
    addedToCart: 'تمت الإضافة إلى السلة', hasBeenAdded: 'تمت إضافته إلى سلة التسوق الخاصة بك',
    stockLimit: 'حد المخزون', onlyAvailable: 'متوفر فقط', itemsAvailable: 'قطعة',
    delivery: 'التوصيل', deliveryAtCheckout: 'تظهر رسوم التوصيل عند إتمام الطلب', deliveryAllKuwait: 'توصيل لجميع مناطق الكويت',
    returns: 'الإرجاع خلال 24 ساعة', returnsNote: 'إذا وصل المنتج تالفاً أو غير مطابق، نتحمل التكلفة.', returnsLink: 'الشروط',
    payment: 'الدفع', paymentMethods: 'بطاقة أو الدفع عند الاستلام',
    aboutProduct: 'عن المنتج', readMore: 'اقرأ المزيد', showLess: 'عرض أقل', noDescription: 'لا يوجد وصف متاح',
    specifications: 'المواصفات', reviews: 'التقييمات', reviewsCount: 'تقييم', rating: 'التقييم',
    sameSection: 'من نفس القسم', viewAll: 'عرض الكل',
  },
  en: {
    breadcrumb: 'Breadcrumb', home: 'Home', product: 'Product',
    loadingProduct: 'Loading product...', noImage: 'Product image unavailable',
    previousImage: 'Previous image', nextImage: 'Next image', productImage: 'Product image', productImages: 'Product images',
    currency: 'KWD', youSave: 'Save', inStock: 'In stock', outOfStock: 'Out of stock', onlyLeftBefore: 'Only', onlyLeftAfter: 'left',
    addToCart: 'Add to cart', buyNow: 'Buy now', inCart: 'in cart',
    decreaseQuantity: 'Decrease quantity', increaseQuantity: 'Increase quantity',
    addToWishlist: 'Add to wishlist', removeFromWishlist: 'Remove from wishlist',
    addedToWishlist: 'Added to wishlist', removedFromWishlist: 'Removed from wishlist',
    addedToCart: 'Added to cart', hasBeenAdded: 'has been added to your cart',
    stockLimit: 'Stock limit', onlyAvailable: 'Only', itemsAvailable: 'available',
    delivery: 'Delivery', deliveryAtCheckout: 'Delivery fees are shown at checkout', deliveryAllKuwait: 'Delivery across Kuwait',
    returns: 'Returns within 24 hours', returnsNote: 'If it arrives damaged or wrong, we cover the cost.', returnsLink: 'Terms',
    payment: 'Payment', paymentMethods: 'Card or cash on delivery',
    aboutProduct: 'About this product', readMore: 'Read more', showLess: 'Show less', noDescription: 'No description available',
    specifications: 'Specifications', reviews: 'Reviews', reviewsCount: 'reviews', rating: 'Rating',
    sameSection: 'From the same section', viewAll: 'View all',
  },
} as const;
type TextKey = keyof typeof TRANSLATIONS['ar'];

/** Same matching rule as CartService: a cart line is this product with exactly these chosen options. */
function choicesKey(choices: Choices | undefined): string {
  return Object.keys(choices ?? {}).map(Number).sort((a, b) => a - b).map(k => `${k}:${choices![k]}`).join('|');
}

@Component({
  selector: 'app-product-detail',
  imports: [RouterLink, DecimalPipe, DatePipe, ToastComponent, ProductCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './product-detail.html',
  styleUrl: './product-detail.css',
})
export class ProductDetail implements OnInit, OnDestroy {
  readonly shipping = inject(ShippingService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly destroyRef = inject(DestroyRef);
  private readonly productService = inject(ProductService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly cartService = inject(CartService);
  private readonly wishlistService = inject(WishlistService);
  private readonly toastService = inject(ToastService);
  private readonly seo = inject(SeoService);

  readonly currentLanguage = signal<Lang>('ar');
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly product = signal<ProductDto | null>(null);
  readonly relatedProducts = signal<ProductSummaryDto[]>([]);
  readonly isInWishlist = signal(false);
  readonly selectedImage = signal(0);
  readonly choices = signal<Choices>({});
  readonly showFullDescription = signal(false);
  /** Phone only: the small buy bar shows once the main buy row has scrolled up out of view. */
  readonly buyBarVisible = signal(false);

  private readonly cartItems = this.cartService.getCartItemsSignal();
  private readonly buyRow = viewChild<ElementRef<HTMLElement>>('buyRow');
  private readonly track = viewChild<ElementRef<HTMLElement>>('track');
  private buyRowObserver?: IntersectionObserver;
  private productRequest?: Subscription;
  private relatedRequest?: Subscription;
  private languageCheckInterval?: ReturnType<typeof setInterval>;

  readonly images = computed(() => (this.product()?.images ?? []).filter(Boolean));
  readonly name = computed(() => this.localName(this.product()));
  readonly description = computed(() => {
    const p = this.product();
    const text = this.currentLanguage() === 'ar' ? (p?.descriptionAr || p?.description) : (p?.description || p?.descriptionAr);
    return text?.trim() || this.t('noDescription');
  });
  readonly sectionName = computed(() => {
    const p = this.product();
    if (!p) return '';
    return this.currentLanguage() === 'ar'
      ? (p.subCategoryNameAr || p.subCategoryName || p.categoryNameAr || p.categoryName)
      : (p.subCategoryName || p.subCategoryNameAr || p.categoryName || p.categoryNameAr);
  });
  /** Only real choices: a group with a single value (often just ".") is not a choice and is not shown. */
  readonly options = computed(() => {
    const p = this.product();
    return p ? realOptionGroups(p) : [];
  });
  /** Price and option text by the server's rule, for the options picked right now. */
  private readonly line = computed(() => {
    const p = this.product();
    return p ? resolveLine(p, this.choices()) : null;
  });
  readonly specs = computed(() => this.product()?.productDetails ?? []);
  readonly reviews = computed(() => this.product()?.ratings ?? []);
  readonly hasReviews = computed(() => (this.product()?.totalReviews ?? 0) > 0 && (this.product()?.averageRating ?? 0) > 0);
  /** The price the server charges: the chosen option's price, else the product price. */
  readonly price = computed(() => this.line()?.price ?? 0);
  /** The crossed-out price belongs to the product price, so it only shows while that is what is charged. */
  readonly oldPrice = computed(() => {
    const p = this.product();
    if (!p || this.price() !== p.newPrice) return 0;
    return p.oldPrice > p.newPrice && p.newPrice > 0 ? p.oldPrice : 0;
  });
  readonly discountPercent = computed(() => this.oldPrice() ? Math.round((1 - this.price() / this.oldPrice()) * 100) : 0);
  readonly stockState = computed<'out' | 'low' | 'ok'>(() => {
    const p = this.product();
    if (!p || !p.isInStock || p.totalInStock <= 0) return 'out';
    return p.totalInStock <= LOW_STOCK ? 'low' : 'ok';
  });
  /** The cart line for this product with the options picked right now. */
  readonly cartLine = computed(() => {
    const p = this.product();
    if (!p) return undefined;
    const key = choicesKey(this.choices());
    return this.cartItems().find(item => item.productId === p.id && choicesKey(item.selectedVariants) === key);
  });
  /** Pieces of this product already in the cart, across every option. Flagged lines cannot be ordered and do not count. */
  private readonly inCartTotal = computed(() => {
    const id = this.product()?.id;
    return this.cartItems().filter(item => item.productId === id && !item.problem).reduce((sum, item) => sum + item.quantity, 0);
  });
  readonly canAddMore = computed(() => this.stockState() !== 'out' && this.inCartTotal() < (this.product()?.totalInStock ?? 0));

  constructor() {
    effect(() => this.watchBuyRow(this.buyRow()?.nativeElement));
  }

  t(key: TextKey): string {
    return TRANSLATIONS[this.currentLanguage()][key];
  }

  ngOnInit(): void {
    if (this.isBrowser) {
      this.updateLanguage();
      window.addEventListener('storage', this.handleStorageChange);
      this.languageCheckInterval = setInterval(this.updateLanguage, 500);
    }
    this.route.params.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const productId = +params['id'];
      if (productId) {
        this.loadProduct(productId);
      } else {
        this.errorMessage.set('Invalid product ID');
        this.seo.setStatus(404);
        this.seo.set({ title: { ar: 'المنتج غير موجود', en: 'Product not found' }, noindex: true });
        this.isLoading.set(false);
      }
    });
  }

  ngOnDestroy(): void {
    if (this.isBrowser) window.removeEventListener('storage', this.handleStorageChange);
    if (this.languageCheckInterval) clearInterval(this.languageCheckInterval);
    this.buyRowObserver?.disconnect();
  }

  loadProduct(id: number): void {
    this.productRequest?.unsubscribe();
    this.relatedRequest?.unsubscribe();
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.product.set(null);
    this.relatedProducts.set([]);
    this.buyBarVisible.set(false);

    this.productRequest = this.productService.getProductById(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError(error => {
        console.error('Error loading product:', error);
        const missing = error?.status === 404;
        this.errorMessage.set(this.currentLanguage() === 'ar'
          ? (missing ? 'هذا المنتج غير موجود أو لم يعد متوفراً.' : 'تعذر تحميل المنتج. تحقق من اتصالك وحاول مجدداً.')
          : (missing ? 'This product does not exist or is no longer available.' : 'Unable to load product. Check your connection and try again.'));
        // A missing product must not be indexed as a thin page; tell crawlers it is gone.
        if (missing) this.seo.setStatus(404);
        this.seo.set({
          title: missing ? { ar: 'المنتج غير موجود', en: 'Product not found' } : { ar: 'تعذر تحميل المنتج', en: 'Product unavailable' },
          noindex: true,
        });
        this.isLoading.set(false);
        return of(null);
      })
    ).subscribe(product => {
      if (product) {
        this.product.set(product);
        this.applySeo(product);
        this.selectedImage.set(0);
        this.showFullDescription.set(false);
        // Real options start on their first value, so every cart line says what was picked.
        this.choices.set(Object.fromEntries(this.options().map(o => [o.id!, o.values.find(v => v.id != null)!.id!])));
        this.isInWishlist.set(this.wishlistService.isProductInWishlist(product.id));
        if (product.subCategoryId) this.loadRelatedProducts(product.subCategoryId, product.id);
      }
      this.isLoading.set(false);
    });
  }

  private loadRelatedProducts(subCategoryId: number, currentId: number): void {
    this.relatedRequest = this.productService.getRandomProductsBySubCategory(subCategoryId, RELATED_COUNT + 1).pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError(error => {
        console.error('Error loading related products:', error);
        return of([] as ProductSummaryDto[]);
      })
    ).subscribe(products => this.relatedProducts.set(products
      .filter(p => p.id !== currentId)
      .slice(0, RELATED_COUNT)
      .map(p => ({ ...p, isInWishlist: this.wishlistService.isProductInWishlist(p.id) }))));
  }

  /** Title, description, social preview and Product/Breadcrumb JSON-LD for this product. */
  private applySeo(product: ProductDto): void {
    const nameAr = productName(product, 'ar');
    const nameEn = productName(product, 'en');
    const categoryAr = product.subCategoryNameAr || product.categoryNameAr || product.subCategoryName || '';
    const categoryEn = product.subCategoryName || product.categoryName || product.subCategoryNameAr || '';
    const price = `${Number(product.newPrice).toFixed(3)} د.ك`;
    const priceEn = `KWD ${Number(product.newPrice).toFixed(3)}`;
    const descAr = productDescription(product, 'ar');
    const descEn = productDescription(product, 'en');
    const inStock = product.isInStock && product.totalInStock !== 0;

    this.seo.set({
      title: { ar: nameAr, en: nameEn },
      description: {
        ar: `${nameAr} بسعر ${price}${categoryAr ? ` من قسم ${categoryAr}` : ''}. ${descAr} ${inStock ? 'متوفر مع توصيل سريع داخل الكويت.' : ''}`,
        en: `${nameEn} for ${priceEn}${categoryEn ? ` in ${categoryEn}` : ''}. ${descEn} ${inStock ? 'In stock with fast delivery across Kuwait.' : ''}`,
      },
      canonical: `/product/${product.id}`,
      image: product.images?.[0],
      imageAlt: { ar: nameAr, en: nameEn },
      type: 'product',
      price: { amount: product.newPrice, currency: SITE.currency, availability: inStock ? 'instock' : 'oos' },
      jsonLd: productGraph(product, 'ar'),
    });
  }

  // ----- gallery -----

  showImage(index: number): void {
    const count = this.images().length;
    if (!count) return;
    const next = (index + count) % count;
    this.selectedImage.set(next);
    const track = this.track()?.nativeElement;
    if (track) {
      const sign = getComputedStyle(track).direction === 'rtl' ? -1 : 1;
      track.scrollTo({ left: sign * next * track.clientWidth, behavior: 'smooth' });
    }
  }

  /** Swiping the picture strip moves the thumbnails and dots with it. */
  onTrackScroll(track: HTMLElement): void {
    if (!track.clientWidth) return;
    const index = Math.round(Math.abs(track.scrollLeft) / track.clientWidth);
    if (index !== this.selectedImage() && index < this.images().length) this.selectedImage.set(index);
  }

  // ----- options -----

  optionName(option: ProductVariantDto): string {
    return this.currentLanguage() === 'ar' ? (option.nameAr || option.name) : (option.name || option.nameAr);
  }

  valueName(value: ProductVariantValueDto): string {
    return this.currentLanguage() === 'ar' ? (value.valueAr || value.value) : (value.value || value.valueAr);
  }

  chosenValueName(option: ProductVariantDto): string {
    const value = option.values.find(v => v.id === this.choices()[option.id!]);
    return value ? this.valueName(value) : '';
  }

  choose(optionId: number, valueId: number): void {
    this.choices.update(current => ({ ...current, [optionId]: valueId }));
  }

  isChosen(optionId: number, valueId: number): boolean {
    return this.choices()[optionId] === valueId;
  }

  // ----- cart -----

  addToCart(): void {
    const product = this.product();
    if (!product || this.stockState() === 'out') return;
    const line = this.cartLine();
    if (line) {
      this.increase();
      return;
    }
    if (!this.canAddMore()) {
      this.warnStockLimit(product);
      return;
    }
    const choices = this.choices();
    const { price, optionsText } = resolveLine(product, choices);
    // A line whose option is gone is replaced by this one: the customer picked the option again.
    const replaced = this.cartItems().filter(item => item.productId === product.id && item.problem === 'option-gone');
    const room = product.totalInStock - this.inCartTotal();
    const quantity = Math.max(1, Math.min(replaced.reduce((sum, item) => sum + item.quantity, 0), room));
    replaced.forEach(item => this.cartService.removeItem(item.id));
    this.cartService.addItem({
      productId: product.id,
      name: this.name(),
      image: this.images()[0] || '/logo-mark.png',
      price,
      quantity,
      ...(Object.keys(choices).length ? { selectedVariants: { ...choices } } : {}),
      ...(optionsText ? { optionsText } : {}),
    });
    this.toastService.success(this.t('addedToCart'), `${this.name()} ${this.t('hasBeenAdded')}`);
  }

  increase(): void {
    const product = this.product();
    const line = this.cartLine();
    if (!product || !line) return;
    if (!this.canAddMore()) {
      this.warnStockLimit(product);
      return;
    }
    this.cartService.updateQuantity(line.id, line.quantity + 1);
  }

  /** Going below one takes the product out of the cart. */
  decrease(): void {
    const line = this.cartLine();
    if (line) this.cartService.updateQuantity(line.id, line.quantity - 1);
  }

  buyNow(): void {
    if (!this.product() || this.stockState() === 'out') return;
    if (!this.cartLine()) this.addToCart();
    this.router.navigate(['/cart']);
  }

  private warnStockLimit(product: { totalInStock: number }): void {
    this.toastService.warning(this.t('stockLimit'), `${this.t('onlyAvailable')} ${product.totalInStock} ${this.t('itemsAvailable')}`);
  }

  toggleWishlist(): void {
    const product = this.product();
    if (!product) return;
    const summary: ProductSummaryDto = {
      id: product.id,
      title: product.title,
      titleAr: product.titleAr,
      description: product.description,
      descriptionAr: product.descriptionAr,
      oldPrice: product.oldPrice,
      newPrice: product.newPrice,
      isInStock: product.isInStock,
      totalInStock: product.totalInStock,
      mainImage: this.images()[0] || '/logo-mark.png',
      subCategoryName: product.subCategoryName,
      subCategoryNameAr: product.subCategoryNameAr,
      averageRating: product.averageRating,
      totalReviews: product.totalReviews,
      isActive: true,
      isInWishlist: this.isInWishlist(),
    };
    const nowInWishlist = this.wishlistService.toggleItem(summary);
    this.isInWishlist.set(nowInWishlist);
    this.toastService.success(nowInWishlist ? this.t('addedToWishlist') : this.t('removedFromWishlist'), this.name());
  }

  // ----- related products -----

  addRelated(product: ProductSummaryDto): void {
    const inCart = this.cartItems().filter(item => item.productId === product.id).reduce((sum, item) => sum + item.quantity, 0);
    if (inCart >= product.totalInStock) {
      this.warnStockLimit(product);
      return;
    }
    const name = this.localName(product);
    this.cartService.addItem({ productId: product.id, name, image: product.mainImage || '/logo-mark.png', price: product.newPrice, quantity: 1 });
    this.toastService.success(this.t('addedToCart'), `${name} ${this.t('hasBeenAdded')}`);
  }

  toggleRelatedWishlist(product: ProductSummaryDto): void {
    const nowInWishlist = this.wishlistService.toggleItem(product);
    this.relatedProducts.update(list => list.map(p => p.id === product.id ? { ...p, isInWishlist: nowInWishlist } : p));
    this.toastService.success(nowInWishlist ? this.t('addedToWishlist') : this.t('removedFromWishlist'), this.localName(product));
  }

  // ----- small helpers -----

  specLabel(detail: ProductDetailDto): string {
    return this.currentLanguage() === 'ar' ? (detail.labelAr || detail.label) : (detail.label || detail.labelAr);
  }

  specValue(detail: ProductDetailDto): string {
    return this.currentLanguage() === 'ar' ? (detail.valueAr || detail.value) : (detail.value || detail.valueAr);
  }

  stars(rating: number): boolean[] {
    return Array.from({ length: 5 }, (_, i) => i < Math.round(rating));
  }

  get toasts() {
    return this.toastService.toasts$();
  }

  onToastClose(toastId: string): void {
    this.toastService.removeToast(toastId);
  }

  private localName(product: { title: string; titleAr: string } | null): string {
    if (!product) return this.t('product');
    return this.currentLanguage() === 'ar' ? (product.titleAr || product.title) : (product.title || product.titleAr);
  }

  private watchBuyRow(row: HTMLElement | undefined): void {
    this.buyRowObserver?.disconnect();
    this.buyRowObserver = undefined;
    if (!row || !this.isBrowser || typeof IntersectionObserver === 'undefined') return;
    this.buyRowObserver = new IntersectionObserver(([entry]) =>
      this.buyBarVisible.set(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    this.buyRowObserver.observe(row);
  }

  private readonly handleStorageChange = (event: StorageEvent) => {
    if (event.key === 'language') this.applyLanguage(event.newValue);
  };

  private readonly updateLanguage = () => {
    try {
      this.applyLanguage(window.localStorage.getItem('language'));
    } catch {
      // Keep the default language when browser storage is blocked.
    }
  };

  private applyLanguage(language: string | null): void {
    if ((language === 'ar' || language === 'en') && language !== this.currentLanguage()) this.currentLanguage.set(language);
  }
}
