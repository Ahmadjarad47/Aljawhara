import { ChangeDetectorRef, Component, ElementRef, OnInit, OnDestroy, DestroyRef, PLATFORM_ID, signal, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { finalize, Subscription } from 'rxjs';
import { ProductService, ProductResponse } from '../product/product-service';
import { ProductSummaryDto } from '../product/product.models';
import { WishlistService } from '../../core/service/wishlist-service';
import { CartService } from '../../core/service/cart-service';
import { ShippingService } from '../../core/service/shipping.service';
import {
  CarouselDto,
  CustomerSatisfactionDto,
  ProductRatingSummaryDto
} from '../../admin/carousel/carousel.models';
import { environment } from '../../../environments/environment';

export type HeroSlideLink = { path: string; queryParams?: Record<string, string>; external?: string };

export type HeroSlide = {
  id: number;
  /** Full banner title, used as the image's alt text (the banner artwork already shows it). */
  alt: string;
  image: string;
  productUrl: string;
  link: HeroSlideLink;
};

/** A slide as stored in localStorage: either the current shape or the earlier split-title one. */
type CachedHeroSlide = Partial<HeroSlide> & { title?: string; titleHighlight?: string; titleEnd?: string };

/** Relative banner links resolve against this placeholder origin, which marks them as in-app. */
const HERO_LINK_BASE = 'https://app.invalid';
const SITE_HOSTS = ['aljawharaplus.com', 'www.aljawharaplus.com'];

type CategoryWithImageDto = {
  id: number;
  name: string;
  nameAr: string;
  image?: string | null;
};

@Component({
  selector: 'app-home-page',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink
],
  templateUrl: './home-page.html',
  styleUrl: './home-page.css'
})
export class HomePage implements OnInit, OnDestroy {
  readonly shipping = inject(ShippingService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly destroyRef = inject(DestroyRef);
  private featuredRequest?: Subscription;
  private languageInterval?: ReturnType<typeof setInterval>;
  private countdownInterval?: ReturnType<typeof setInterval>;
  private readonly apiOrigin = new URL(environment.apiUrl).origin;

  private readonly handleStorageChange = (event: StorageEvent) => {
    if (event.key === 'language') {
      this.applyLanguage(event.newValue);
    }
  };

  private applyLanguage(language: string | null): void {
    if ((language === 'ar' || language === 'en') && language !== this.currentLanguage()) {
      this.currentLanguage.set(language);
      this.updateProductsLanguage();
    }
  }

  // Language management
  currentLanguage = signal<'ar' | 'en'>('ar');

  // Translations object - Simple translation system without libraries
  translations = {
    ar: {
      // Hero section
      trustedBy: 'موثوق به من قبل',
      activeUsers: 'مستخدم نشط',
      productsSold: 'منتج مباع',
      merchants: 'تاجر',
      satisfaction: 'رضا',
      scroll: 'انتقل',
      heroLabel: 'العروض والبانرات',
      prevBanner: 'البانر السابق',
      nextBanner: 'البانر التالي',
      goToBanner: 'اذهب إلى البانر',
      heroShippingFallback: 'توصيل لجميع مناطق الكويت',
      heroShippingSub: 'توصيل داخل الكويت',
      startShopping: 'ابدأ التسوق',
      heroDealsTitle: 'خصومات حتى 50%',
      heroDealsSub: 'على منتجات مختارة',
      shopByCategory: 'تسوّق حسب الفئة',
      allCategories: 'كل الفئات',
      categoriesLoadFailed: 'تعذر تحميل الفئات. تحقق من اتصالك.',
      // Featured section
      featuredCollection: 'مجموعة مميزة',
      handpickedProducts: 'منتجات مختارة بعناية',
      discoverProducts: 'اكتشف منتجاتنا المختارة بعناية، المختارة خصيصاً لك',
      viewAllProducts: 'عرض جميع المنتجات',
      addToCart: 'أضف إلى السلة',
      quickView: 'عرض سريع',
      save: 'وفر',
      // Stats
      totalProducts: 'إجمالي المنتجات',
      availableInStore: 'متوفر في متجرنا',
      qualityGuarantee: 'ضمان الجودة',
      satisfactionGuaranteed: 'رضا مضمون',
      support: 'الدعم',
      customerService: 'خدمة العملاء',
      // Special offers
      specialOffer: 'عرض خاص',
      specialOfferDesc: 'احصل على خصم يصل إلى 50% على المنتجات المحددة. عرض محدود الوقت! لا تفوت هذه الصفقات الرائعة.',
      shopSale: 'تسوق العروض',
      learnMore: 'اعرف المزيد',
      offerEndsIn: 'ينتهي العرض في',
      days: 'أيام',
      hours: 'ساعات',
      minutes: 'دقائق',
      seconds: 'ثواني',
      // Testimonials
      whatCustomersSay: 'ماذا يقول عملاؤنا',
      testimonialsDesc: 'لا تأخذ كلمتنا فقط. إليك ما يقوله عملاؤنا الراضون عن تجربة التسوق الخاصة بهم.',
      // Newsletter
      stayUpdated: 'ابق على اطلاع',
      newsletterDesc: 'اشترك في نشرتنا الإخبارية وكن أول من يعرف عن المنتجات الجديدة والعروض الحصرية والعروض الخاصة.',
      enterEmail: 'أدخل عنوان بريدك الإلكتروني',
      subscribe: 'اشترك',
      subscribed: 'تم الاشتراك!',
      privacyNote: 'نحترم خصوصيتك. يمكنك إلغاء الاشتراك في أي وقت.',
      // Features
      freeShipping: 'شحن مجاني',
      freeShippingDesc: 'شحن مجاني للطلبات أكثر من 20 دينار كويتي. توصيل سريع وموثوق إلى باب منزلك.',
      qualityGuaranteeTitle: 'ضمان الجودة',
      qualityGuaranteeDesc: 'منتجات أصلية 100% مع ضمان الجودة. تسوق بثقة.',
      support247: 'دعم 24/7',
      support247Desc: 'دعم العملاء على مدار الساعة لمساعدتك في أي أسئلة أو مخاوف.',
      // Wishlist
      myWishlist: 'قائمة الأمنيات',
      addToWishlist: 'أضف إلى قائمة الأمنيات',
      wishlistEmpty: 'قائمة الأمنيات فارغة',
      wishlistEmptyDesc: 'لم تقم بإضافة أي منتجات إلى قائمة الأمنيات بعد.',
      browseProducts: 'تصفح المنتجات',
      moveToCart: 'نقل إلى السلة',
      moveAllToCart: 'نقل الكل إلى السلة',
      removeFromWishlist: 'إزالة من قائمة الأمنيات',
      clearWishlist: 'مسح قائمة الأمنيات',
      clearWishlistConfirm: 'هل أنت متأكد من حذف جميع المنتجات من قائمة الأمنيات؟',
      addedToCart: 'تمت الإضافة إلى السلة',
      removedFromWishlist: 'تمت الإزالة من قائمة الأمنيات'
    },
    en: {
      // Hero section
      trustedBy: 'Trusted by',
      activeUsers: 'Active Users',
      productsSold: 'Products Sold',
      merchants: 'Merchants',
      satisfaction: 'Satisfaction',
      scroll: 'Scroll',
      heroLabel: 'Offers and banners',
      prevBanner: 'Previous banner',
      nextBanner: 'Next banner',
      goToBanner: 'Go to banner',
      heroShippingFallback: 'Delivery across Kuwait',
      heroShippingSub: 'Delivery within Kuwait',
      startShopping: 'Start shopping',
      heroDealsTitle: 'Up to 50% off',
      heroDealsSub: 'On selected products',
      shopByCategory: 'Shop by category',
      allCategories: 'All categories',
      categoriesLoadFailed: 'Unable to load categories. Check your connection.',
      // Featured section
      featuredCollection: 'Featured Collection',
      handpickedProducts: 'Handpicked Products',
      discoverProducts: 'Discover our carefully selected premium products, chosen just for you',
      viewAllProducts: 'View All Products',
      addToCart: 'Add to Cart',
      quickView: 'Quick View',
      save: 'Save',
      // Stats
      totalProducts: 'Total Products',
      availableInStore: 'Available in our store',
      qualityGuarantee: 'Quality Guarantee',
      satisfactionGuaranteed: 'Satisfaction guaranteed',
      support: 'Support',
      customerService: 'Customer service',
      // Special offers
      specialOffer: 'Special Offer',
      specialOfferDesc: 'Get up to 50% off on selected items. Limited time offer! Don\'t miss out on these amazing deals.',
      shopSale: 'Shop Sale',
      learnMore: 'Learn More',
      offerEndsIn: 'Offer Ends In',
      days: 'Days',
      hours: 'Hours',
      minutes: 'Minutes',
      seconds: 'Seconds',
      // Testimonials
      whatCustomersSay: 'What Our Customers Say',
      testimonialsDesc: 'Don\'t just take our word for it. Here\'s what our satisfied customers have to say about their shopping experience.',
      // Newsletter
      stayUpdated: 'Stay Updated',
      newsletterDesc: 'Subscribe to our newsletter and be the first to know about new products, exclusive deals, and special offers.',
      enterEmail: 'Enter your email address',
      subscribe: 'Subscribe',
      subscribed: 'Subscribed!',
      privacyNote: 'We respect your privacy. Unsubscribe at any time.',
      // Features
      freeShipping: 'Free Shipping',
      freeShippingDesc: 'Free shipping on orders over 15 KWD. Fast and reliable delivery to your doorstep.',
      qualityGuaranteeTitle: 'Quality Guarantee',
      qualityGuaranteeDesc: '100% authentic products with quality guarantee. Shop with confidence.',
      support247: '24/7 Support',
      support247Desc: 'Round-the-clock customer support to help you with any questions or concerns.',
      // Wishlist
      myWishlist: 'My Wishlist',
      addToWishlist: 'Add to Wishlist',
      wishlistEmpty: 'Your wishlist is empty',
      wishlistEmptyDesc: 'You haven\'t added any products to your wishlist yet.',
      browseProducts: 'Browse Products',
      moveToCart: 'Move to Cart',
      moveAllToCart: 'Move All to Cart',
      removeFromWishlist: 'Remove from Wishlist',
      clearWishlist: 'Clear Wishlist',
      clearWishlistConfirm: 'Are you sure you want to clear your wishlist?',
      addedToCart: 'Added to Cart',
      removedFromWishlist: 'Removed from Wishlist'
    }
  };

  // Helper method to get translation
  t(key: string): string {
    const lang = this.currentLanguage();
    return this.translations[lang][key as keyof typeof this.translations['ar']] || key;
  }

  private wishlistService = inject(WishlistService);
  private cartService = inject(CartService);
  private http = inject(HttpClient);

  constructor(
    private router: Router,
    private productService: ProductService
  ) {}

  // Loading states
  isLoadingCategories: boolean = false;
  isLoadingProducts: boolean = true;
  productsLoadFailed = false;
  categoriesLoadFailed = false;
  isLoadingStats: boolean = false;
  isLoadingReviews: boolean = false;

  // Newsletter subscription
  newsletterEmail: string = '';
  isNewsletterSubscribed: boolean = false;

  // Simple cache TTL: 5 minutes (in milliseconds)
  private readonly CACHE_TTL = 5 * 60 * 1000;

  // Featured Products
  featuredProducts: any[] = [];
  // Store original products from API to avoid re-fetching
  private originalProducts: ProductSummaryDto[] = [];

  // Mobile categories tiles (categories-with-images)
  categoriesWithImages: CategoryWithImageDto[] = [];

  // Stats & testimonials data from backend
  customerSatisfaction: CustomerSatisfactionDto | null = null;
  latestReviews: ProductRatingSummaryDto[] = [];

  // Wishlist
  wishlistItems = this.wishlistService.getWishlistItemsSignal();
  showWishlist = signal<boolean>(false);
  
  // Expose Math for template
  Math = Math;



  // Hero Carousel
  currentSlide = 0;
  private carouselInterval?: ReturnType<typeof setInterval>;
  isLoadingHero: boolean = false;
  
  // Banners are finished artworks (text baked in), so a slide is only an image, its alt text and a link.
  // Until the API answers, one image-less slide keeps the banner's space (shown as a branded placeholder).
  heroSlidesAr: HeroSlide[] = [this.toHeroSlide(1, 'الجوهرة', '', '/product')];
  heroSlidesEn: HeroSlide[] = [this.toHeroSlide(1, 'Aljawhara', '', '/product')];

  private readonly heroTrack = viewChild<ElementRef<HTMLElement>>('heroTrack');
  private readonly reducedMotion = this.isBrowser
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Get hero slides based on current language
  get heroSlides(): HeroSlide[] {
    return this.currentLanguage() === 'ar' ? this.heroSlidesAr : this.heroSlidesEn;
  }

  /** Free-shipping threshold for the hero tile's decorative number; null when unknown or free for all. */
  get freeShippingThreshold(): number | null {
    const threshold = this.shipping.settings()?.freeShippingThreshold;
    return threshold ? threshold : null;
  }

  /**
   * Admins paste full URLs (https://aljawharaplus.com/product?categoryId=4). Links to this site become
   * in-app routes; other http(s) sites open as external links; anything else falls back to the products page.
   */
  resolveSlideLink(raw?: string | null): HeroSlideLink {
    const fallback: HeroSlideLink = { path: '/product' };
    const value = raw?.trim();
    if (!value) return fallback;
    let url: URL;
    try {
      url = new URL(value, HERO_LINK_BASE);
    } catch {
      return fallback;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return fallback;
    const currentHost = this.isBrowser ? window.location.hostname : '';
    const internal = url.origin === HERO_LINK_BASE
      || SITE_HOSTS.includes(url.hostname)
      || (!!currentHost && url.hostname === currentHost);
    if (!internal) return { ...fallback, external: url.href };
    const params = [...url.searchParams.entries()];
    return {
      path: url.pathname || '/',
      queryParams: params.length ? Object.fromEntries(params) : undefined
    };
  }

  private toHeroSlide(id: number, fullTitle: string, image: string, productUrl: string): HeroSlide {
    return { id, alt: fullTitle, image, productUrl, link: this.resolveSlideLink(productUrl) };
  }

  // --------- Simple localStorage cache helpers ----------
  private readStorage(key: string): string | null {
    if (!this.isBrowser) return null;
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private removeStorage(key: string): void {
    if (!this.isBrowser) return;
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Storage may be unavailable or blocked by browser settings.
    }
  }

  private getCache<T>(key: string): T | null {
    try {
      const raw = this.readStorage(key);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as { timestamp: number; apiUrl: string; version: number; data: T };
      if (!parsed || !Number.isFinite(parsed.timestamp) || parsed.apiUrl !== environment.apiUrl || parsed.version !== 2) {
        this.removeStorage(key);
        return null;
      }
      const age = Date.now() - parsed.timestamp;
      const isExpired = age < 0 || age >= this.CACHE_TTL;
      if (isExpired) {
        this.removeStorage(key);
        return null;
      }
      return parsed.data;
    } catch {
      // In case of malformed JSON or access error, clear the key
      this.removeStorage(key);
      return null;
    }
  }

  private setCache<T>(key: string, data: T): void {
    if (!this.isBrowser) return;
    try {
      const wrapped = {
        timestamp: Date.now(),
        apiUrl: environment.apiUrl,
        version: 2,
        data
      };
      window.localStorage.setItem(key, JSON.stringify(wrapped));
    } catch {
      // Ignore storage errors (e.g. quota exceeded, private mode, etc.)
    }
  }

  // Countdown timer for special offer
  countdown = {
    days: 5,
    hours: 12,
    minutes: 45,
    seconds: 30
  };

  ngOnInit() {
    if (this.isBrowser) {
      // Retire only known legacy catalog snapshots. User-owned storage is untouched.
      ['home_featured_products', 'home_categories_with_images', 'home_customer_satisfaction', 'home_latest_reviews']
        .forEach(key => this.removeStorage(key));
      this.initializeBrowserState();
      this.startCountdown();
      this.startCarousel();
    }

    this.loadHeroSlides();
    this.loadCategoriesWithImages();
    this.loadFeaturedProducts();
    this.loadCustomerSatisfaction();
    this.loadLatestReviews();
  }

  private initializeBrowserState(): void {
    // Load saved language from localStorage
    const savedLang = this.readStorage('language');
    if (savedLang && (savedLang === 'ar' || savedLang === 'en')) {
      this.currentLanguage.set(savedLang);
    } else {
      // Default to Arabic
      this.currentLanguage.set('ar');
    }
    console.log('[HomePage] ngOnInit - currentLanguage =', this.currentLanguage());

    // Listen for language changes from localStorage (when changed in navbar)
    window.addEventListener('storage', this.handleStorageChange);

    // Also check periodically for language changes (for same-window updates)
    this.languageInterval = setInterval(() => {
      this.applyLanguage(this.readStorage('language'));
    }, 500);
    
    // Check if we should show wishlist (from route or query param)
    const showWishlistParam = this.readStorage('showWishlist');
    if (showWishlistParam === 'true') {
      this.showWishlist.set(true);
      this.removeStorage('showWishlist');
    }
  }

  // Load hero slides (carousel) from public API
  private loadHeroSlides() {
    this.isLoadingHero = true;

    // Try cache first
    const cachedSlides = this.getCache<{ heroSlidesAr: CachedHeroSlide[]; heroSlidesEn: CachedHeroSlide[] }>('home_hero_slides');
    if (cachedSlides) {
      // Older caches hold the earlier slide shape (split title, raw productUrl): rebuild each slide.
      const restore = (slides: CachedHeroSlide[] | undefined) => (slides || []).map((slide, index) =>
        this.toHeroSlide(slide.id ?? index + 1, slide.alt
          ?? [slide.title, slide.titleHighlight, slide.titleEnd].filter(Boolean).join(' '),
          slide.image ?? '', slide.productUrl ?? ''));
      this.heroSlidesAr = restore(cachedSlides.heroSlidesAr);
      this.heroSlidesEn = restore(cachedSlides.heroSlidesEn);
      this.isLoadingHero = false;
      return;
    }

    console.log('[HomePage] loadHeroSlides - calling API:', `${environment.apiUrl}Carousels`);

    this.http.get<CarouselDto[]>(`${environment.apiUrl}Carousels`)
      .pipe(finalize(() => this.changeDetector.markForCheck())).subscribe({
      next: (carousels) => {
        console.log('[HomePage] loadHeroSlides - API raw response:', carousels);

        const items = Array.isArray(carousels) ? carousels : [];

        // Map backend DTOs to hero slides for both languages
        this.heroSlidesAr = items.map((item, index) =>
          this.toHeroSlide(item.id ?? index + 1, item.titleAr || item.title, item.image, item.productUrl));
        this.heroSlidesEn = items.map((item, index) =>
          this.toHeroSlide(item.id ?? index + 1, item.title || item.titleAr, item.image, item.productUrl));
        this.resetHeroPosition();

        // Cache mapped slides for 5 minutes
        this.setCache('home_hero_slides', {
          heroSlidesAr: this.heroSlidesAr,
          heroSlidesEn: this.heroSlidesEn
        });

        console.log('[HomePage] heroSlidesAr final:', this.heroSlidesAr);
        console.log('[HomePage] heroSlidesEn final:', this.heroSlidesEn);

        this.isLoadingHero = false;
      },
      error: (error) => {
        console.error('[HomePage] Error loading hero carousels:', error);
        this.isLoadingHero = false;
      }
    });
  }

  private loadCategoriesWithImages() {
    this.isLoadingCategories = true;
    this.categoriesLoadFailed = false;
    this.categoriesWithImages = [];

    this.http.get<CategoryWithImageDto[]>(`${environment.apiUrl}Carousels/categories-with-images`)
      .pipe(finalize(() => this.changeDetector.markForCheck())).subscribe({
      next: (categories) => {
        this.categoriesWithImages = Array.isArray(categories) ? categories : [];
        this.isLoadingCategories = false;
      },
      error: (error) => {
        console.error('[HomePage] Error loading categories with images:', error);
        this.categoriesWithImages = [];
        this.categoriesLoadFailed = true;
        this.isLoadingCategories = false;
      }
    });
  }

  getCategoryTileTitle(category: CategoryWithImageDto): string {
    const isArabic = this.currentLanguage() === 'ar';
    return isArabic ? (category.nameAr || category.name) : category.name;
  }

  resolveCategoryTileImage(image?: string | null): string {
    const placeholder = 'https://via.placeholder.com/800x800?text=Category';
    if (!image) {
      return placeholder;
    }
    try {
      return new URL(image, this.apiOrigin).toString();
    } catch {
      return image;
    }
  }

  // Load customer satisfaction stats from public API
  private loadCustomerSatisfaction() {
    this.isLoadingStats = true;

    this.customerSatisfaction = null;

    this.http
      .get<CustomerSatisfactionDto>(`${environment.apiUrl}Carousels/customer-satisfaction`)
      .pipe(finalize(() => this.changeDetector.markForCheck()))
      .subscribe({
        next: (data) => {
          this.customerSatisfaction = data;
          this.isLoadingStats = false;
        },
        error: (error) => {
          console.error('[HomePage] Error loading customer satisfaction:', error);
          this.isLoadingStats = false;
        }
      });
  }

  // Load lates third of product reviews for testimonials section
  private loadLatestReviews() {
    this.isLoadingReviews = true;

    this.latestReviews = [];

    this.http
      .get<ProductRatingSummaryDto[]>(`${environment.apiUrl}Carousels/latest-third-reviews`)
      .pipe(finalize(() => this.changeDetector.markForCheck()))
      .subscribe({
        next: (reviews) => {
          this.latestReviews = Array.isArray(reviews) ? reviews : [];
          this.isLoadingReviews = false;
        },
        error: (error) => {
          console.error('[HomePage] Error loading latest reviews:', error);
          this.isLoadingReviews = false;
        }
      });
  }

  // Load featured products from API
  loadFeaturedProducts() {
    this.featuredRequest?.unsubscribe();
    this.isLoadingProducts = true;
    this.productsLoadFailed = false;
    this.originalProducts = [];
    this.updateProductsLanguage();

    this.featuredRequest = this.productService
      .getProducts({
        pageNumber: 1,
        pageSize: 8,
        sortBy: 'highRating' // Get highest rated products
      })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.changeDetector.markForCheck()))
      .subscribe({
        next: (response) => {
          const products = this.extractProducts(response);
          // Store original products for language switching
          this.originalProducts = products;
          this.updateProductsLanguage();
          this.isLoadingProducts = false;
        },
        error: (error) => {
          console.error('Error loading products:', error);
          this.productsLoadFailed = true;
          this.isLoadingProducts = false;
        }
      });
  }

  // Update products language when language changes (without re-fetching from API)
  private updateProductsLanguage() {
    this.featuredProducts = this.originalProducts.map(product => this.transformProduct(product));
  }

  // Extract products from response (handles both array and object responses)
  private extractProducts(response: ProductSummaryDto[] | ProductResponse): ProductSummaryDto[] {
    if (Array.isArray(response)) {
      return response;
    }
    return response.products ?? response.Products ?? [];
  }

  // Trim product descriptions so cards stay compact
  private shortenDescription(description: string, maxLength: number = 110): string {
    if (!description) {
      return '';
    }

    const clean = description.trim();
    if (clean.length <= maxLength) {
      return clean;
    }

    const truncated = clean.slice(0, maxLength);
    const lastSpace = truncated.lastIndexOf(' ');
    const safeCut = lastSpace > 0 ? truncated.slice(0, lastSpace) : truncated;
    return `${safeCut}...`;
  }

  // Transform API product to HTML expected format
  private transformProduct(product: ProductSummaryDto): any {
    const hasDiscount = product.oldPrice > product.newPrice;
    const discountPercentage = hasDiscount 
      ? Math.round(((product.oldPrice - product.newPrice) / product.oldPrice) * 100)
      : 0;

    // Use Arabic or English fields based on current language
    const isArabic = this.currentLanguage() === 'ar';
    const productName = isArabic ? (product.titleAr || product.title) : product.title;
    const productDescription = isArabic ? (product.descriptionAr || product.description) : product.description;

    return {
      id: product.id,
      name: productName,
      description: productDescription,
      shortDescription: this.shortenDescription(productDescription),
      price: product.newPrice,
      originalPrice: hasDiscount ? product.oldPrice : null,
      image: product.mainImage || 'https://via.placeholder.com/400x300?text=No+Image',
      rating: product.averageRating || 0,
      badge: hasDiscount ? 'SALE' : (!product.isInStock ? 'OUT OF STOCK' : null),
      discount: discountPercentage,
      isWishlisted: product.isInWishlist || false,
      isInStock: product.isInStock
    };
  }

  // Newsletter subscription
  subscribeNewsletter() {
    if (this.newsletterEmail && this.isValidEmail(this.newsletterEmail)) {
      this.isNewsletterSubscribed = true;
      console.log('Newsletter subscription:', this.newsletterEmail);
      // Here you would typically send the email to your backend
      setTimeout(() => {
        this.isNewsletterSubscribed = false;
        this.newsletterEmail = '';
      }, 3000);
    }
  }

  private isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  // Countdown timer
  startCountdown() {
    this.countdownInterval = setInterval(() => {
      // Defer update to next tick to avoid ExpressionChangedAfterItHasBeenCheckedError
      setTimeout(() => {
        if (this.countdown.seconds > 0) {
          this.countdown.seconds--;
        } else if (this.countdown.minutes > 0) {
          this.countdown.minutes--;
          this.countdown.seconds = 59;
        } else if (this.countdown.hours > 0) {
          this.countdown.hours--;
          this.countdown.minutes = 59;
          this.countdown.seconds = 59;
        } else if (this.countdown.days > 0) {
          this.countdown.days--;
          this.countdown.hours = 23;
          this.countdown.minutes = 59;
          this.countdown.seconds = 59;
        }
        this.changeDetector.markForCheck();
      }, 0);
    }, 1000);
  }

  ngOnDestroy() {
    if (this.isBrowser) {
      window.removeEventListener('storage', this.handleStorageChange);
    }
    if (this.languageInterval) {
      clearInterval(this.languageInterval);
    }
    if (this.countdownInterval) {
      clearInterval(this.countdownInterval);
    }
    this.stopCarousel();
  }

  // Product actions
  addToCart(product: any) {
    const cartItem = {
      productId: product.id,
      name: product.name,
      image: product.image,
      price: product.price,
      quantity: 1
    };
    this.cartService.addItem(cartItem);
    console.log('Added to cart:', product.name);
  }

  // Wishlist actions
  removeFromWishlist(itemId: number) {
    this.wishlistService.removeItem(itemId);
    // Update featured products if needed
    const product = this.featuredProducts.find(p => p.id === itemId);
    if (product) {
      product.isWishlisted = false;
    }
  }

  moveToCartFromWishlist(item: any) {
    const wishlistItem = this.wishlistService.getWishlistItems().find(w => w.id === item.id);
    if (wishlistItem) {
      this.wishlistService.moveToCart(wishlistItem);
      // Update featured products if needed
      const product = this.featuredProducts.find(p => p.id === item.id);
      if (product) {
        product.isWishlisted = false;
      }
    }
  }

  moveAllToCart() {
    this.wishlistService.moveAllToCart();
    // Update all featured products
    this.featuredProducts.forEach(product => {
      if (this.wishlistService.isProductInWishlist(product.id)) {
        product.isWishlisted = false;
      }
    });
  }

  clearWishlist() {
    if (confirm(this.t('clearWishlistConfirm'))) {
      this.wishlistService.clearWishlist();
      // Update all featured products
      this.featuredProducts.forEach(product => {
        product.isWishlisted = false;
      });
    }
  }

  // Toggle wishlist view
  toggleWishlistView() {
    this.showWishlist.set(!this.showWishlist());
  }

  addToWishlist(product: any) {
    // Find the original product from API
    const originalProduct = this.originalProducts.find(p => p.id === product.id);
    if (originalProduct) {
      const isAdded = this.wishlistService.toggleItem(originalProduct);
      product.isWishlisted = isAdded;
      console.log(isAdded ? 'Added to wishlist:' : 'Removed from wishlist:', product.name);
    }
  }

  // Navigation actions
  goToCategory(category: any) {
    console.log('Navigate to category:', category.name);
    // Implement navigation logic
  }

  goToCategoryTile(category: CategoryWithImageDto) {
    this.router.navigate(['/product'], {
      queryParams: { categoryId: category.id }
    });
  }

  goToProduct(product: any) {
    console.log('Navigate to product:', product.name);
    this.router.navigate(['/product', product.id]);
  }

  // Hero section actions
  shopNow() {
    console.log('Shop now clicked');
    // Implement navigation to products page
  }

  viewAllProducts() {
    console.log('View all products clicked');
    // Implement navigation to products page
  }

  viewAllCategories() {
    console.log('View all categories clicked');
    // Implement navigation to categories page
  }

  // CTA actions
  learnMore() {
    console.log('Learn more clicked');
    // Implement navigation to about page
  }

  shopSale() {
    console.log('Shop sale clicked');
    // Implement navigation to sale page
  }

  // Carousel controls. The banner track is a native scroll-snap strip (shoppers swipe it on phones);
  // these methods scroll it, and onHeroScroll keeps the dots in step with whatever moved it.
  startCarousel() {
    this.stopCarousel();
    if (!this.isBrowser || this.reducedMotion) return;
    this.carouselInterval = setInterval(() => {
      if (this.heroSlides.length > 1) this.nextSlide();
    }, 5000); // Auto-advance every 5 seconds
  }

  nextSlide() {
    this.showSlide(this.currentSlide + 1);
  }

  prevSlide() {
    this.showSlide(this.currentSlide - 1);
  }

  goToSlide(index: number) {
    this.showSlide(index);
    // Reset the auto-advance timer if it is running
    if (this.carouselInterval) this.startCarousel();
  }

  pauseCarousel() {
    this.stopCarousel();
  }

  resumeCarousel() {
    this.startCarousel();
  }

  /** Keeps the active dot on the banner nearest the track's centre while the shopper swipes. */
  onHeroScroll() {
    // A handful of slides, so measuring on every scroll event is cheap (and, unlike an animation frame,
    // still runs when the tab is in the background).
    const track = this.isBrowser ? this.heroTrack()?.nativeElement : undefined;
    if (!track) return;
    const box = track.getBoundingClientRect();
    const centre = box.left + box.width / 2;
    let nearest = 0;
    let nearestDistance = Infinity;
    Array.from(track.children).forEach((child, index) => {
      const slide = child.getBoundingClientRect();
      const distance = Math.abs(slide.left + slide.width / 2 - centre);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = index;
      }
    });
    if (nearest !== this.currentSlide) {
      this.currentSlide = nearest;
      this.changeDetector.markForCheck();
    }
  }

  private showSlide(index: number) {
    const count = this.heroSlides.length;
    if (!count) return;
    this.currentSlide = ((index % count) + count) % count;
    this.changeDetector.markForCheck();
    const track = this.heroTrack()?.nativeElement;
    const slide = track?.children.item(this.currentSlide);
    if (!track || !slide) return;
    // Centre the slide by its on-screen position, which works the same in RTL and LTR.
    const box = track.getBoundingClientRect();
    const target = slide.getBoundingClientRect();
    track.scrollBy({
      left: (target.left + target.width / 2) - (box.left + box.width / 2),
      behavior: this.reducedMotion ? 'auto' : 'smooth'
    });
  }

  private resetHeroPosition() {
    this.currentSlide = 0;
    // Server rendering has no layout (its DOM elements have no scroll methods).
    if (this.isBrowser) this.heroTrack()?.nativeElement.scrollTo({ left: 0 });
  }

  private stopCarousel() {
    if (this.carouselInterval) {
      clearInterval(this.carouselInterval);
      this.carouselInterval = undefined;
    }
  }
}
