import { Component, OnInit, OnDestroy, DestroyRef, PLATFORM_ID, inject, signal, computed, effect } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, ActivatedRoute, RouterLink, Params } from '@angular/router';
import { ProductService, ProductFilters, ProductResponse } from './product-service';
import { CategoryDto, ProductSummaryDto, SubCategoryDto } from './product.models';
import { Observable, map, catchError, of, Subscription, tap, Subject, debounceTime, switchMap } from 'rxjs';
import { SeoService } from '../../core/seo/seo.service';
import { breadcrumbList, productItemList, webPage } from '../../core/seo/seo.schema';
import { SITE, absoluteUrl } from '../../core/seo/seo.config';
import { CartService } from '../../core/service/cart-service';
import { WishlistService } from '../../core/service/wishlist-service';
import { ToastService } from '../../services/toast.service';
import { ToastComponent } from '../../core/components/toast/toast.component';
import { ProductCard } from '../../core/components/product-card/product-card';

export interface PriceRange {
  min: number | null;
  max: number | null;
}

export interface Filters {
  inStock: boolean;
  onSale: boolean;
  newArrival: boolean;
}

/** Sorts the server supports (ProductRepository.GetProductsAsync); anything else falls back to newest. */
export type ProductSort = 'newest' | 'bestDiscount' | 'priceAsc' | 'priceDesc' | 'highRating' | 'oldest';
const SORTS: readonly ProductSort[] = ['newest', 'bestDiscount', 'priceAsc', 'priceDesc', 'highRating', 'oldest'];
/** Older links still in the wild (header, shared URLs) mapped to the closest supported sort. */
const SORT_ALIASES: Record<string, ProductSort> = { mostRating: 'highRating' };

export type FilterToggle = keyof Filters;

/** Everything the phone filter sheet edits before "show results" applies it. */
export interface SheetDraft extends Filters {
  categoryId: number | null;
  min: number | null;
  max: number | null;
  sortBy: ProductSort;
}

/** A filter shown above the results, with the query-string change that removes it. */
export interface AppliedFilter {
  id: string;
  label: string;
  clear: Params;
}

export const PRICE_PRESETS: ReadonlyArray<PriceRange> = [
  { min: null, max: 0.5 },
  { min: 0.5, max: 1 },
  { min: 1, max: 3 },
  { min: 3, max: null },
];


@Component({
  selector: 'app-product',
  imports: [CommonModule, ToastComponent, RouterLink, ProductCard],
  templateUrl: './product.html',
  styleUrl: './product.css'
})
export class Product implements OnInit, OnDestroy {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly destroyRef = inject(DestroyRef);
  private productsRequest?: Subscription;
  public productService = inject(ProductService);
  private router = inject(Router);
  private activatedRoute = inject(ActivatedRoute);
  private cartService = inject(CartService);
  public toastService = inject(ToastService);
  private wishlistService = inject(WishlistService);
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

  // Translations object - Simple translation system without libraries
  translations = {
    ar: {
      // Header
      products: 'المنتجات',
      discoverProducts: 'اكتشف منتجات رائعة مصممة خصيصاً لك',
      subCategories: 'الأقسام الفرعية',
      searchProducts: 'ابحث عن المنتجات...',
      // Filters
      filters: 'الفلاتر',
      categories: 'الفئات',
      subcategories: 'الفئات الفرعية',
      priceRange: 'نطاق السعر',
      min: 'الحد الأدنى',
      max: 'الحد الأقصى',
      to: 'إلى',
      apply: 'تطبيق',
      clear: 'مسح',
      rating: 'التقييم',
      andUp: 'فأكثر',
      availability: 'التوفر',
      inStock: 'متوفر',
      onSale: 'عرض',
      newArrivals: 'وصل حديثاً',
      sortBy: 'ترتيب حسب',
      clearAllFilters: 'مسح جميع الفلاتر',
      // Filter bar
      home: 'الرئيسية',
      category: 'الفئة',
      allCategories: 'كل الفئات',
      all: 'الكل',
      price: 'السعر',
      kwd: 'د.ك',
      from: 'من',
      under: 'أقل من',
      over: 'أكثر من',
      discounted: 'عليه خصم',
      newOnly: 'جديد',
      searchFor: 'بحث',
      clearAll: 'مسح الكل',
      removeFilter: 'إزالة',
      filter: 'فلترة',
      filterAndSort: 'فلترة وترتيب',
      availabilityOffers: 'التوفر والعروض',
      newLast30: 'جديد (آخر 30 يوم)',
      cancel: 'إلغاء',
      show: 'عرض',
      productUnit: 'منتج',
      previousPage: 'الصفحة السابقة',
      nextPage: 'الصفحة التالية',
      sort_newest: 'الأحدث',
      sort_bestDiscount: 'أكبر خصم',
      sort_highRating: 'الأعلى تقييماً',
      sort_oldest: 'الأقدم',
      sort_priceAsc: 'السعر: من الأقل',
      sort_priceDesc: 'السعر: من الأعلى',
      // Sort options
      newestFirst: 'الأحدث أولاً',
      oldestFirst: 'الأقدم أولاً',
      ratingHighToLow: 'التقييم من الأعلى للأقل',
      ratingLowToHigh: 'التقييم من الأقل للأعلى',
      priceLowToHigh: 'السعر من الأقل للأعلى',
      priceHighToLow: 'السعر من الأعلى للأقل',
      nameAZ: 'الاسم أ-ي',
      nameZA: 'الاسم ي-أ',
      // Results
      productsFound: 'منتج موجود',
      categoriesSelected: 'فئة',
      subcategoriesSelected: 'فئة فرعية',
      stars: 'نجمة',
      showing: 'عرض',
      of: 'من',
      // Stock limit
      stockLimit: 'حد المخزون',
      onlyAvailable: 'متوفر فقط',
      itemsAvailable: 'عناصر متاحة',
      // Product actions
      active: 'نشط',
      sale: 'عرض',
      addToWishlist: 'أضف إلى المفضلة',
      removeFromWishlist: 'إزالة من المفضلة',
      addedToWishlist: 'تمت إضافة المنتج إلى المفضلة',
      removedFromWishlist: 'تمت إزالة المنتج من المفضلة',
      inStockCount: 'متوفر',
      outOfStock: 'غير متوفر',
      details: 'التفاصيل',
      addToCart: 'أضف إلى السلة',
      viewDetails: 'عرض التفاصيل',
      // No results
      noProductsFound: 'لم يتم العثور على منتجات',
      tryAdjustingFilters: 'حاول تعديل الفلاتر أو مصطلحات البحث',
      // Errors
      failedToLoadProducts: 'فشل تحميل المنتجات',
      // Toast messages
      addedToCart: 'تمت الإضافة إلى السلة',
      hasBeenAdded: 'تمت إضافته إلى سلة التسوق الخاصة بك',
      error: 'خطأ',
      failedToAddToCart: 'فشل إضافة المنتج إلى السلة'
    },
    en: {
      // Header
      products: 'Products',
      discoverProducts: 'Discover amazing products tailored for you',
      subCategories: 'Subcategories',
      searchProducts: 'Search products...',
      // Filters
      filters: 'Filters',
      categories: 'Categories',
      subcategories: 'Subcategories',
      priceRange: 'Price Range',
      min: 'Min',
      max: 'Max',
      to: 'to',
      apply: 'Apply',
      clear: 'Clear',
      rating: 'Rating',
      andUp: '& up',
      availability: 'Availability',
      inStock: 'In Stock',
      onSale: 'On Sale',
      newArrivals: 'New Arrivals',
      sortBy: 'Sort By',
      clearAllFilters: 'Clear All Filters',
      // Filter bar
      home: 'Home',
      category: 'Category',
      allCategories: 'All categories',
      all: 'All',
      price: 'Price',
      kwd: 'KWD',
      from: 'From',
      under: 'Under',
      over: 'Over',
      discounted: 'Discounted',
      newOnly: 'New',
      searchFor: 'Search',
      clearAll: 'Clear all',
      removeFilter: 'Remove',
      filter: 'Filter',
      filterAndSort: 'Filter & sort',
      availabilityOffers: 'Availability & offers',
      newLast30: 'New (last 30 days)',
      cancel: 'Cancel',
      show: 'Show',
      productUnit: 'products',
      previousPage: 'Previous page',
      nextPage: 'Next page',
      sort_newest: 'Newest',
      sort_bestDiscount: 'Biggest discount',
      sort_highRating: 'Top rated',
      sort_oldest: 'Oldest',
      sort_priceAsc: 'Price: low to high',
      sort_priceDesc: 'Price: high to low',
      // Sort options
      newestFirst: 'Newest First',
      oldestFirst: 'Oldest First',
      ratingHighToLow: 'Rating High to Low',
      ratingLowToHigh: 'Rating Low to High',
      priceLowToHigh: 'Price Low to High',
      priceHighToLow: 'Price High to Low',
      nameAZ: 'Name A-Z',
      nameZA: 'Name Z-A',
      // Results
      productsFound: 'Products Found',
      categoriesSelected: 'Categories',
      subcategoriesSelected: 'Subcategories',
      stars: 'Stars',
      showing: 'Showing',
      of: 'of',
      // Stock limit
      stockLimit: 'Stock Limit',
      onlyAvailable: 'Only',
      itemsAvailable: 'items available',
      // Product actions
      active: 'Active',
      sale: 'Sale',
      addToWishlist: 'Add to wishlist',
      removeFromWishlist: 'Remove from wishlist',
      addedToWishlist: 'Added to wishlist',
      removedFromWishlist: 'Removed from wishlist',
      inStockCount: 'In Stock',
      outOfStock: 'Out of Stock',
      details: 'Details',
      addToCart: 'Add to Cart',
      viewDetails: 'View details',
      // No results
      noProductsFound: 'No products found',
      tryAdjustingFilters: 'Try adjusting your filters or search terms',
      // Errors
      failedToLoadProducts: 'Failed to load products',
      // Toast messages
      addedToCart: 'Added to Cart',
      hasBeenAdded: 'has been added to your cart',
      error: 'Error',
      failedToAddToCart: 'Failed to add product to cart'
    }
  };

  // Helper method to get translation
  t(key: string): string {
    const lang = this.currentLanguage();
    return this.translations[lang][key as keyof typeof this.translations['ar']] || key;
  }

  // Get product display name based on current language
  getProductName(product: ProductSummaryDto): string {
    const isArabic = this.currentLanguage() === 'ar';
    return isArabic ? (product.titleAr || product.title) : product.title;
  }

  // Get product description based on current language
  getProductDescription(product: ProductSummaryDto): string {
    const isArabic = this.currentLanguage() === 'ar';
    return isArabic ? (product.descriptionAr || product.description || 'لا يوجد وصف متاح') : (product.description || 'No description available');
  }

  // Get category name based on current language
  getCategoryName(category: CategoryDto | SubCategoryDto): string {
    const isArabic = this.currentLanguage() === 'ar';
    return isArabic ? (category.nameAr || category.name) : category.name;
  }
  
  // Signals for reactive state management
  isLoading = signal(false);
  errorMessage = signal('');
  categoriesError = signal(false);
  
  // Pagination signals
  currentPage = signal(1);
  pageSize = signal(20);
  totalCount = signal(0);
  
  // Search and filter state. The page address is the single source of truth: the UI writes
  // changes into the query string (updateQuery) and applyQueryParams() reads them back here.
  searchQuery = signal('');
  selectedCategories = signal<number[]>([]);
  selectedSubCategories = signal<number[]>([]);
  priceRange = signal<PriceRange>({ min: null, max: null });
  sortBy = signal<ProductSort>('newest');
  filters = signal<Filters>({
    inStock: false,
    onSale: false,
    newArrival: false
  });
  bestDiscount = signal(false);

  readonly sorts = SORTS;
  readonly pricePresets = PRICE_PRESETS;

  // Desktop panels and the phone sheet edit drafts; nothing reaches the address until applied.
  isCategoryMenuOpen = signal(false);
  isPricePanelOpen = signal(false);
  priceDraft = signal<PriceRange>({ min: null, max: null });
  isSheetOpen = signal(false);
  sheetDraft = signal<SheetDraft>(this.emptyDraft());
  /** Number of results the open panel or sheet would show; null while unknown. */
  previewCount = signal<number | null>(null);
  private readonly previewRequests = new Subject<ProductFilters | null>();

  /** "Discounted" covers both the toggle (onSale) and the header's Offers link (bestDiscount). */
  readonly isDiscounted = computed(() => this.filters().onSale || this.bestDiscount());

  /** Categories offered in the bar and the sheet: active ones that have products. */
  readonly shopCategories = computed(() =>
    this.categoryList().filter(category => category.isActive !== false && category.productCount > 0));

  readonly selectedCategory = computed(() => {
    const id = this.selectedCategories()[0] ?? this.currentSubCategory()?.parent.id;
    return id === undefined ? undefined : this.categoryList().find(category => category.id === id);
  });

  /** Filters shown above the results by name, each removable on its own. */
  readonly appliedFilters = computed<AppliedFilter[]>(() => {
    const applied: AppliedFilter[] = [];
    const search = this.searchQuery().trim();
    if (search) applied.push({ id: 'search', label: `${this.t('searchFor')}: ${search}`, clear: { search: null } });
    const price = this.priceRange();
    if (price.min !== null || price.max !== null) {
      applied.push({ id: 'price', label: `${this.t('price')}: ${this.priceLabel(price)}`, clear: { minPrice: null, maxPrice: null } });
    }
    if (this.filters().inStock) applied.push({ id: 'inStock', label: this.t('inStock'), clear: { inStock: null } });
    if (this.isDiscounted()) applied.push({ id: 'onSale', label: this.t('discounted'), clear: { onSale: null, bestDiscount: null } });
    if (this.filters().newArrival) applied.push({ id: 'newArrival', label: this.t('newOnly'), clear: { newArrival: null } });
    return applied;
  });
  
  // Data observables
  products$: Observable<ProductSummaryDto[]> = new Observable();
  categories$: Observable<CategoryDto[]> = new Observable();
  /** Loaded categories and products, kept for SEO (titles, ItemList). */
  private readonly categoryList = signal<CategoryDto[]>([]);
  private readonly shownProducts = signal<ProductSummaryDto[]>([]);
  private readonly seo = inject(SeoService);
  subCategories$: Observable<SubCategoryDto[]> = new Observable();
  
  // Computed filters observable
  filters$ = computed(() => ({
    pageNumber: this.currentPage(),
    pageSize: this.pageSize(),
    searchTerm: this.searchQuery() || undefined,
    categoryId: this.selectedCategories().length === 1 ? this.selectedCategories()[0] : undefined,
    subCategoryId: this.selectedSubCategories().length === 1 ? this.selectedSubCategories()[0] : undefined,
    minPrice: this.priceRange().min ?? undefined,
    maxPrice: this.priceRange().max ?? undefined,
    sortBy: this.sortBy(),
    inStock: this.filters().inStock || undefined,
    onSale: this.filters().onSale || undefined,
    newArrival: this.filters().newArrival || undefined,
    bestDiscount: this.bestDiscount() || undefined
  }));
  
  // Computed properties
  totalPages$ = computed(() => Math.ceil(this.totalCount() / this.pageSize()));

  // Toast data
  get toasts() {
    return this.toastService.toasts$();
  }

  constructor() {
    // Set up reactive data loading
    effect(() => {
      const filters = this.filters$();
      this.loadProducts(filters);
    });

    effect(() => this.applySeo());

    // Result count for the open price panel or phone sheet: one tiny request, after typing stops.
    this.previewRequests.pipe(
      debounceTime(400),
      switchMap(filters => filters
        ? this.productService.getProducts({ ...filters, pageNumber: 1, pageSize: 1 }).pipe(
            map(response => Array.isArray(response) ? response.length : (response.totalCount ?? response.TotalCount ?? 0)),
            catchError(() => of(null)))
        : of(null)),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(count => this.previewCount.set(count));
  }

  /** True when the view is exactly one category or one subcategory, with no other filter. */
  private readonly isLandingView = computed(() => {
    const categories = this.selectedCategories();
    const sub = this.selectedSubCategories();
    const f = this.filters();
    const price = this.priceRange();
    const refined = !!this.searchQuery().trim()
      || this.sortBy() !== 'newest' || this.bestDiscount() || f.inStock || f.onSale || f.newArrival
      || price.min != null || price.max != null;
    const single = (categories.length === 1 && sub.length === 0)
      || (sub.length === 1 && categories.length === 0)
      || (categories.length === 0 && sub.length === 0);
    return !refined && single;
  });

  /** The single category shown, when the view is one category. */
  readonly currentCategory = computed(() => {
    const ids = this.selectedCategories();
    return ids.length === 1 && this.selectedSubCategories().length === 0
      ? this.categoryList().find(c => c.id === ids[0])
      : undefined;
  });

  /** The single subcategory shown, with its parent category. */
  readonly currentSubCategory = computed(() => {
    const ids = this.selectedSubCategories();
    if (ids.length !== 1 || this.selectedCategories().length > 0) return undefined;
    for (const parent of this.categoryList()) {
      const sub = parent.subCategories?.find(s => s.id === ids[0]);
      if (sub) return { sub, parent };
    }
    return undefined;
  });

  /** Subcategory links to show as crawlable navigation under the heading. */
  readonly subCategoryLinks = computed(() => {
    const parent = this.currentCategory() ?? this.currentSubCategory()?.parent;
    return (parent?.subCategories ?? []).filter(s => s.productCount > 0);
  });

  /** Visible h1: the category or subcategory name, so it matches what people search for. */
  readonly pageHeading = computed(() => {
    const ar = this.currentLanguage() === 'ar';
    const sub = this.currentSubCategory()?.sub;
    const category = this.currentCategory();
    if (sub) return ar ? (sub.nameAr || sub.name) : (sub.name || sub.nameAr);
    if (category) return ar ? (category.nameAr || category.name) : (category.name || category.nameAr);
    return this.t('products');
  });

  readonly pageIntro = computed(() => {
    const ar = this.currentLanguage() === 'ar';
    const current = this.currentSubCategory();
    const item = current?.sub ?? this.currentCategory();
    if (!item) return this.t('discoverProducts');
    const own = ar ? (item.descriptionAr || item.description) : (item.description || item.descriptionAr);
    const parent = current?.parent;
    const fallback = parent ? (ar ? (parent.descriptionAr || parent.description) : (parent.description || parent.descriptionAr)) : '';
    const text = (own && own.trim() !== this.pageHeading().trim() ? own : fallback) || '';
    return text.trim() || this.t('discoverProducts');
  });

  /**
   * The plain catalog, single-category and single-subcategory views are
   * indexable landing pages, each with its own canonical. Search results,
   * sorting and combined filters are thin duplicates: kept out of the index
   * but their links still followed.
   */
  private applySeo(): void {
    const search = this.searchQuery().trim();
    const category = this.currentCategory();
    const current = this.currentSubCategory();
    const products = this.shownProducts();

    if (search) {
      this.seo.set({
        title: { ar: `نتائج البحث عن "${search}"`, en: `Search results for "${search}"` },
        noindex: true,
      });
      return;
    }
    if (!this.isLandingView()) {
      this.seo.set({ noindex: true });
      return;
    }
    if (current) {
      const { sub, parent } = current;
      const path = `/product?subCategoryId=${sub.id}`;
      const url = absoluteUrl(path);
      const nameAr = sub.nameAr || sub.name;
      const nameEn = sub.name || sub.nameAr;
      const parentAr = parent.nameAr || parent.name;
      const parentEn = parent.name || parent.nameAr;
      const intro = this.pageIntro();
      const descAr = [sub.descriptionAr, sub.description, parent.descriptionAr].find(d => d && d.trim() && d.trim() !== nameAr.trim()) || '';
      const descEn = [sub.description, sub.descriptionAr, parent.description].find(d => d && d.trim() && d.trim() !== nameEn.trim()) || '';
      this.seo.set({
        title: { ar: `${nameAr} | ${parentAr} في الكويت`, en: `${nameEn} | ${parentEn} in Kuwait` },
        description: {
          ar: `تسوّق ${nameAr} أونلاين من الجوهرة في الكويت${descAr ? `: ${descAr}` : ''}. ${sub.productCount ? `${sub.productCount} منتج ` : ''}ضمن قسم ${parentAr} بأسعار منافسة وتوصيل سريع.`,
          en: `Shop ${nameEn} online at Aljawhara Kuwait${descEn ? `: ${descEn}` : ''}. ${sub.productCount ? `${sub.productCount} products ` : ''}in ${parentEn} at great prices with fast delivery.`,
        },
        canonical: path,
        image: products[0]?.mainImage,
        jsonLd: [
          webPage('CollectionPage', url, nameAr, intro || nameAr, 'ar', { breadcrumb: { '@id': `${url}#breadcrumb` }, mainEntity: { '@id': `${url}#itemlist` } }),
          breadcrumbList([
            { name: 'الرئيسية', path: '/' },
            { name: 'المنتجات', path: '/product' },
            { name: parentAr, path: `/product?categoryId=${parent.id}` },
            { name: nameAr },
          ], url),
          productItemList(products, url, 'ar'),
        ],
      });
      return;
    }
    const path = category ? `/product?categoryId=${category.id}` : '/product';
    const url = absoluteUrl(path);
    if (category) {
      const nameAr = category.nameAr || category.name;
      const nameEn = category.name || category.nameAr;
      const descAr = category.descriptionAr || category.description || '';
      const descEn = category.description || category.descriptionAr || '';
      this.seo.set({
        title: { ar: `${nameAr} - تسوّق أونلاين في الكويت`, en: `${nameEn} - Shop online in Kuwait` },
        description: {
          ar: `تسوّق ${nameAr} من الجوهرة${descAr ? `: ${descAr}` : ''}. ${category.productCount ? `${category.productCount} منتج ` : ''}بأسعار منافسة وتوصيل سريع داخل الكويت.`,
          en: `Shop ${nameEn} at Aljawhara${descEn ? `: ${descEn}` : ''}. ${category.productCount ? `${category.productCount} products ` : ''}at great prices with fast delivery across Kuwait.`,
        },
        canonical: path,
        image: products[0]?.mainImage,
        jsonLd: [
          webPage('CollectionPage', url, nameAr, descAr || nameAr, 'ar', { breadcrumb: { '@id': `${url}#breadcrumb` }, mainEntity: { '@id': `${url}#itemlist` } }),
          breadcrumbList([{ name: 'الرئيسية', path: '/' }, { name: 'المنتجات', path: '/product' }, { name: nameAr }], url),
          productItemList(products, url, 'ar'),
        ],
      });
      return;
    }
    // Plain catalog: route defaults for the text, plus the listing graph.
    this.seo.set({
      canonical: path,
      jsonLd: [
        webPage('CollectionPage', url, 'جميع المنتجات', SITE.description.ar, 'ar', { breadcrumb: { '@id': `${url}#breadcrumb` }, mainEntity: { '@id': `${url}#itemlist` } }),
        breadcrumbList([{ name: 'الرئيسية', path: '/' }, { name: 'المنتجات' }], url),
        productItemList(products, url, 'ar'),
      ],
    });
  }

  ngOnInit() {
    if (this.isBrowser) {
      this.updateLanguage();
      window.addEventListener('storage', this.handleStorageChange);
      this.languageCheckInterval = setInterval(this.updateLanguage, 500);
    }

    this.loadCategories();
    this.loadSubCategories();
    
    // The address is the source of truth for every filter (shareable, back button, crawlable).
    this.activatedRoute.queryParams.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => this.applyQueryParams(params));
  }

  /** The address as last read, and the address requested but not arrived yet (see updateQuery). */
  private currentQuery: Params = {};
  private pendingQuery: Params | null = null;

  /** Sets every filter from the query string; anything the address no longer has goes back to its default. */
  private applyQueryParams(params: Params): void {
    this.currentQuery = this.normalizeQuery(params);
    if (this.pendingQuery && this.sameQuery(this.pendingQuery, this.currentQuery)) this.pendingQuery = null;
    const number = (key: string): number | null => {
      const value = parseFloat(params[key]);
      return Number.isFinite(value) ? value : null;
    };
    const id = (key: string): number | null => {
      const value = parseInt(params[key], 10);
      return Number.isNaN(value) ? null : value;
    };
    const flag = (key: string) => params[key] === 'true' || params[key] === true;

    this.searchQuery.set(typeof params['search'] === 'string' ? params['search'] : '');
    // Category / subcategory give each view its own indexable address (/product?categoryId=7).
    const categoryId = id('categoryId');
    const subCategoryId = id('subCategoryId');
    this.selectedSubCategories.set(subCategoryId === null ? [] : [subCategoryId]);
    this.selectedCategories.set(categoryId === null ? [] : [categoryId]);
    this.priceRange.set({ min: number('minPrice'), max: number('maxPrice') });
    this.filters.set({ inStock: flag('inStock'), onSale: flag('onSale'), newArrival: flag('newArrival') });
    this.bestDiscount.set(flag('bestDiscount'));
    const sort = String(params['sortBy'] ?? '');
    this.sortBy.set(SORT_ALIASES[sort] ?? (SORTS.includes(sort as ProductSort) ? sort as ProductSort : 'newest'));
    const pageNumber = id('page');
    this.currentPage.set(pageNumber !== null && pageNumber > 1 ? pageNumber : 1);
  }

  /**
   * Writes filter changes into the address; null removes a key. Filter changes start again at page 1.
   * Each change builds on the newest address requested, not only the one already arrived: two quick
   * clicks would otherwise both start from the old address and the second would drop the first.
   */
  updateQuery(patch: Params, resetPage = true): void {
    const base = this.pendingQuery ?? this.currentQuery;
    this.navigateToQuery({ ...base, ...patch, ...(resetPage ? { page: null } : {}) });
  }

  private navigateToQuery(query: Params): void {
    const next = this.normalizeQuery(query);
    this.pendingQuery = next;
    this.router.navigate([], { relativeTo: this.activatedRoute, queryParams: next })
      .then(done => { if (!done && this.pendingQuery === next) this.pendingQuery = null; },
            () => { if (this.pendingQuery === next) this.pendingQuery = null; });
  }

  /** Query values as the address holds them: strings only, empty/null/false dropped. */
  private normalizeQuery(query: Params): Params {
    const normalized: Params = {};
    for (const [key, value] of Object.entries(query)) {
      if (value === null || value === undefined || value === '' || value === false) continue;
      normalized[key] = String(value);
    }
    return normalized;
  }

  private sameQuery(a: Params, b: Params): boolean {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(key => a[key] === b[key]);
  }

  setToggle(toggle: FilterToggle, on: boolean): void {
    // The header's Offers link uses bestDiscount; switching "discounted" off clears both.
    this.updateQuery(toggle === 'onSale' && !on ? { onSale: null, bestDiscount: null } : { [toggle]: on ? true : null });
  }

  setSort(sort: ProductSort): void {
    this.updateQuery({ sortBy: sort === 'newest' ? null : sort });
  }

  selectCategory(categoryId: number | null): void {
    this.isCategoryMenuOpen.set(false);
    this.updateQuery({ categoryId, subCategoryId: null });
  }

  removeFilter(filter: AppliedFilter): void {
    this.updateQuery(filter.clear);
  }

  toggleCategoryMenu(): void {
    this.isCategoryMenuOpen.update(open => !open);
    this.isPricePanelOpen.set(false);
  }

  /** Closes whichever filter-bar panel is open (outside click, Escape). */
  closePanels(): void {
    this.isCategoryMenuOpen.set(false);
    this.isPricePanelOpen.set(false);
    this.previewRequests.next(null);
  }

  editSheetPrice(field: 'min' | 'max', value: string): void {
    const parsed = parseFloat(value);
    this.editSheet({ [field]: Number.isFinite(parsed) && parsed >= 0 ? parsed : null });
  }

  // Desktop price panel
  togglePricePanel(): void {
    const open = !this.isPricePanelOpen();
    this.isPricePanelOpen.set(open);
    this.isCategoryMenuOpen.set(false);
    if (open) {
      this.priceDraft.set({ ...this.priceRange() });
      this.requestPreview({ min: this.priceRange().min, max: this.priceRange().max });
    }
  }

  setPriceDraft(field: keyof PriceRange, value: string): void {
    const parsed = parseFloat(value);
    this.priceDraft.update(draft => ({ ...draft, [field]: Number.isFinite(parsed) && parsed >= 0 ? parsed : null }));
    this.requestPreview(this.priceDraft());
  }

  choosePricePreset(preset: PriceRange): void {
    this.priceDraft.set({ ...preset });
    this.requestPreview(preset);
  }

  applyPriceDraft(): void {
    const { min, max } = this.orderedPrice(this.priceDraft());
    this.isPricePanelOpen.set(false);
    this.updateQuery({ minPrice: min, maxPrice: max });
  }

  clearPrice(): void {
    this.isPricePanelOpen.set(false);
    this.updateQuery({ minPrice: null, maxPrice: null });
  }

  // Phone filter sheet: a draft of everything, applied by "show results"
  openSheet(): void {
    const price = this.priceRange();
    this.sheetDraft.set({
      ...this.filters(),
      onSale: this.isDiscounted(),
      categoryId: this.selectedCategory()?.id ?? null,
      min: price.min,
      max: price.max,
      sortBy: this.sortBy(),
    });
    this.isSheetOpen.set(true);
    this.requestPreview(this.sheetDraft());
  }

  closeSheet(): void {
    this.isSheetOpen.set(false);
    this.previewRequests.next(null);
  }

  editSheet(patch: Partial<SheetDraft>): void {
    this.sheetDraft.update(draft => ({ ...draft, ...patch }));
    this.requestPreview(this.sheetDraft());
  }

  resetSheet(): void {
    this.editSheet({ ...this.emptyDraft(), categoryId: this.sheetDraft().categoryId });
  }

  applySheet(): void {
    const draft = this.sheetDraft();
    const { min, max } = this.orderedPrice(draft);
    const categoryChanged = draft.categoryId !== (this.selectedCategory()?.id ?? null);
    this.isSheetOpen.set(false);
    this.updateQuery({
      ...(categoryChanged ? { categoryId: draft.categoryId, subCategoryId: null } : {}),
      minPrice: min,
      maxPrice: max,
      inStock: draft.inStock || null,
      onSale: draft.onSale || null,
      bestDiscount: null,
      newArrival: draft.newArrival || null,
      sortBy: draft.sortBy === 'newest' ? null : draft.sortBy,
    });
  }

  /** Shows "N products" for a draft: the current view with the draft's changes on top. */
  private requestPreview(draft: Partial<SheetDraft> & PriceRange): void {
    if (!this.isBrowser) return;
    const { min, max } = this.orderedPrice(draft);
    const base = this.filters$();
    this.previewCount.set(null);
    this.previewRequests.next({
      ...base,
      categoryId: 'categoryId' in draft ? (draft.categoryId ?? undefined) : base.categoryId,
      subCategoryId: 'categoryId' in draft && draft.categoryId !== (this.selectedCategory()?.id ?? null) ? undefined : base.subCategoryId,
      minPrice: min ?? undefined,
      maxPrice: max ?? undefined,
      inStock: 'inStock' in draft ? (draft.inStock || undefined) : base.inStock,
      onSale: 'onSale' in draft ? (draft.onSale || undefined) : base.onSale,
      bestDiscount: 'onSale' in draft ? undefined : base.bestDiscount,
      newArrival: 'newArrival' in draft ? (draft.newArrival || undefined) : base.newArrival,
    });
  }

  private emptyDraft(): SheetDraft {
    return { categoryId: null, min: null, max: null, inStock: false, onSale: false, newArrival: false, sortBy: 'newest' };
  }

  /** Swaps a reversed range so "from 3 to 1" still means 1–3. */
  private orderedPrice(range: PriceRange): PriceRange {
    const { min, max } = range;
    return min !== null && max !== null && min > max ? { min: max, max: min } : { min, max };
  }

  isPresetActive(preset: PriceRange, range: PriceRange): boolean {
    return preset.min === range.min && preset.max === range.max;
  }

  /** Kuwaiti dinar with its three decimals: 0.5 → "0.500". */
  formatPrice(value: number): string {
    return value.toFixed(3);
  }

  priceLabel(range: PriceRange): string {
    const { min, max } = range;
    const kwd = this.t('kwd');
    if (min !== null && max !== null) return `${this.formatPrice(min)} – ${this.formatPrice(max)} ${kwd}`;
    if (min !== null) return `${this.t('over')} ${this.formatPrice(min)} ${kwd}`;
    if (max !== null) return `${this.t('under')} ${this.formatPrice(max)} ${kwd}`;
    return '';
  }

  sortLabel(sort: ProductSort): string {
    return this.t(`sort_${sort}`);
  }

  discountPercent(product: ProductSummaryDto): number {
    return product.oldPrice > product.newPrice && product.oldPrice > 0
      ? Math.round((1 - product.newPrice / product.oldPrice) * 100)
      : 0;
  }

  loadProducts(filters: ProductFilters) {
    this.productsRequest?.unsubscribe();
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.products$ = of([]);
    this.totalCount.set(0);
    
    this.productsRequest = this.productService.getProducts(filters).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        const wishlistIds = new Set(
          this.wishlistService.getWishlistItems().map(item => item.id)
        );

        if (Array.isArray(response)) {
          // Simple array response
          const products = response.map(p => ({
            ...p,
            isInWishlist: wishlistIds.has(p.id)
          }));
          this.products$ = of(products);
          this.shownProducts.set(products);
          this.totalCount.set(products.length);
        } else {
          // Paginated response - backend returns { Products, TotalCount, PageNumber, PageSize }
          const productsRaw = response.products ?? response.Products ?? [];
          const totalCount = response.totalCount ?? response.TotalCount ?? 0;
          const products = productsRaw.map((p: ProductSummaryDto) => ({
            ...p,
            isInWishlist: wishlistIds.has(p.id)
          }));
          this.products$ = of(products);
          this.shownProducts.set(products);
          this.totalCount.set(totalCount);
        }
        this.isLoading.set(false);
      },
      error: (error) => {
        this.errorMessage.set(this.t('failedToLoadProducts'));
        this.isLoading.set(false);
        console.error('Error loading products:', error);
      }
    });
  }

  loadCategories() {
    this.categoriesError.set(false);
    this.categories$ = this.productService.getCategories().pipe(
      tap(categories => this.categoryList.set(Array.isArray(categories) ? categories : [])),
      catchError(error => {
        this.categoriesError.set(true);
        console.error('Error loading categories:', error);
        return of([]);
      })
    );
  }

  loadSubCategories() {
    // Subcategories are loaded with categories, so we'll extract them from categories
    this.subCategories$ = this.categories$.pipe(
      map(categories => {
        const subCategories: SubCategoryDto[] = [];
        categories.forEach(category => {
          if (category.subCategories) {
            subCategories.push(...category.subCategories);
          }
        });
        return subCategories;
      })
    );
  }

  // Pagination (the page number lives in the address, so back/forward and shared links keep it)
  goToPage(page: number) {
    const totalPages = this.totalPages$();
    if (page < 1 || page > totalPages || page === this.currentPage()) return;
    this.updateQuery({ page: page > 1 ? page : null }, false);
    if (this.isBrowser) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  getPageNumbers(): (number | string)[] {
    const totalPages = this.totalPages$();
    const currentPage = this.currentPage();
    const pages: (number | string)[] = [];
    const maxVisiblePages = 5;

    if (totalPages <= maxVisiblePages) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (currentPage <= 3) {
        for (let i = 1; i <= 4; i++) {
          pages.push(i);
        }
        pages.push('...');
        pages.push(totalPages);
      } else if (currentPage >= totalPages - 2) {
        pages.push(1);
        pages.push('...');
        for (let i = totalPages - 3; i <= totalPages; i++) {
          pages.push(i);
        }
      } else {
        pages.push(1);
        pages.push('...');
        for (let i = currentPage - 1; i <= currentPage + 1; i++) {
          pages.push(i);
        }
        pages.push('...');
        pages.push(totalPages);
      }
    }

    return pages;
  }

  /** Removes every filter and the search, keeping the category or subcategory being browsed. */
  clearAllFilters() {
    this.navigateToQuery({
      categoryId: this.selectedCategories()[0] ?? null,
      subCategoryId: this.selectedSubCategories()[0] ?? null,
    });
  }

  // Product actions
  addToCart(product: ProductSummaryDto) {
    try {
      const productName = this.getProductName(product);
      const existingItem = this.cartService.getItemByProductId(product.id);
      const existingQty = existingItem ? existingItem.quantity : 0;

      // Prevent adding more than in stock
      if (existingQty >= product.totalInStock) {
        this.toastService.warning(
          this.t('stockLimit'),
          `${this.t('onlyAvailable')} ${product.totalInStock} ${this.t('itemsAvailable')}`
        );
        return;
      }

      const cartItem = {
        productId: product.id,
        name: productName,
        image: product.mainImage,
        price: product.newPrice,
        quantity: 1
      };

      this.cartService.addItem(cartItem);
      
      this.toastService.success(
        this.t('addedToCart'),
        `${productName} ${this.t('hasBeenAdded')}`
      );
    } catch (error) {
      this.toastService.error(
        this.t('error'),
        this.t('failedToAddToCart')
      );
      console.error('Error adding to cart:', error);
    }
  }

  toggleWishlist(product: ProductSummaryDto) {
    const nowInWishlist = this.wishlistService.toggleItem(product);
    product.isInWishlist = nowInWishlist;

    const productName = this.getProductName(product);
    if (nowInWishlist) {
      this.toastService.success(
        this.t('addedToWishlist'),
        productName
      );
    } else {
      this.toastService.success(
        this.t('removedFromWishlist'),
        productName
      );
    }
  }

  viewProductDetails(productId: number) {
    this.router.navigate(['/product', productId]);
  }

  // Note: trackBy function removed as we're using @for with inline tracking

  // Helper methods for template
  getCurrentPage(): number {
    return this.currentPage();
  }

  getTotalPages(): number {
    return this.totalPages$();
  }

  getProductsLength(): number {
    return this.totalCount();
  }

  // Toast methods
  onToastClose(toastId: string) {
    this.toastService.removeToast(toastId);
  }

  ngOnDestroy() {
    if (this.isBrowser) window.removeEventListener('storage', this.handleStorageChange);
    if (this.languageCheckInterval) {
      clearInterval(this.languageCheckInterval);
    }
  }
}
