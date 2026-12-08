import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { BaseChartDirective } from 'ng2-charts';
import type { ChartData, ChartDataset, ChartOptions } from 'chart.js';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Observable } from 'rxjs';
import { DashService } from './dash-service';
import {
  DashboardSummaryDto,
  OrderSummaryDto,
  Period,
  TimeSeriesPointDto,
  UserSummaryDto,
} from './dash.models';
import { AdminUiService, isTypingTarget } from '../admin-ui.service';

// Only the controllers/elements this dashboard actually draws.
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Filler,
  Tooltip,
  LineController,
  BarController
);

/** Series the performance card can switch between. */
export type Metric = 'revenue' | 'orders' | 'visitors';

interface ChartTheme {
  users: string;
  usersFill: string;
  revenue: string;
  orders: string;
  visitors: string;
  grid: string;
  tick: string;
  surface: string;
  tooltipBg: string;
  tooltipFg: string;
}

const CHART_THEME_FALLBACK: ChartTheme = {
  // Raad series order: primary, accent, forest-500, info.
  users: '#054239',
  usersFill: 'rgba(5, 66, 57, 0.10)',
  revenue: '#988561',
  orders: '#428177',
  visitors: '#33658a',
  grid: '#e4e0d3',
  tick: '#5f6662',
  surface: '#ffffff',
  tooltipBg: '#002623',
  tooltipFg: '#f7f6f1',
};

type LoadState = 'idle' | 'loading' | 'ready' | 'error';

const CHART_FONT = '"IBM Plex Sans Arabic", "Segoe UI", Tahoma, sans-serif';
const PERIOD_KEY = 'admin.dashboard.period';
const METRIC_KEY = 'admin.dashboard.metric';
const AUTO_REFRESH_KEY = 'admin.dashboard.autoRefresh';

/** A visit back to the tab after this long refreshes the data on its own. */
const STALE_AFTER_MS = 5 * 60_000;

/**
 * Same points => same value. Without this, every refetch hands ng2-charts a new
 * array and the chart replays its animation even when nothing changed.
 */
function sameSeries(a: readonly TimeSeriesPointDto[], b: readonly TimeSeriesPointDto[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  return a.every((p, i) => p.date === b[i].date && p.count === b[i].count);
}

function sameOrNull(a: TimeSeriesPointDto[] | null, b: TimeSeriesPointDto[] | null): boolean {
  if (a === null || b === null) return a === b;
  return sameSeries(a, b);
}

@Component({
  selector: 'app-dashboard-content',
  imports: [RouterLink, BaseChartDirective],
  templateUrl: './dashboard-content.html',
  styleUrl: './dashboard-content.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'onKeydown($event)',
    '(document:visibilitychange)': 'onVisibilityChange()',
  },
})
export class DashboardContent implements OnInit {
  private readonly dashService = inject(DashService);
  private readonly ui = inject(AdminUiService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  // ---------------------------------------------------------------- language

  readonly currentLanguage = signal<'ar' | 'en'>('ar');

  readonly translations = {
    ar: {
      dashboardOverview: 'نظرة عامة',
      goodMorning: 'صباح الخير',
      goodAfternoon: 'نهارك سعيد',
      goodEvening: 'مساء الخير',
      welcomeMessage: 'ملخص حالة المتجر والنشاط الأخير',
      lastUpdated: 'آخر تحديث',
      never: 'لم يتم التحديث بعد',
      exportReport: 'تصدير CSV',
      print: 'طباعة',
      refresh: 'تحديث',
      refreshing: 'جاري التحديث…',
      autoRefresh: 'تحديث تلقائي',
      off: 'إيقاف',
      everyMinute: 'كل دقيقة',
      every5: 'كل 5 دقائق',
      every15: 'كل 15 دقيقة',
      period: 'الفترة الزمنية',
      periodHint: 'تسري على كل الرسوم البيانية',
      totalUsers: 'إجمالي المستخدمين',
      totalOrders: 'إجمالي الطلبات',
      transactions: 'المعاملات',
      totalSales: 'إجمالي المبيعات',
      visitors: 'الزوار',
      avgOrderValue: 'متوسط قيمة الطلب',
      newLastMonth: 'جديد خلال الشهر الماضي',
      inLastMonth: 'خلال الشهر الماضي',
      visitsLastMonth: 'زيارة خلال الشهر الماضي',
      allTime: 'على كامل المدة',
      increase: 'ارتفاع',
      decrease: 'انخفاض',
      noChange: 'بدون تغيير',
      userGrowthAnalytics: 'نمو المستخدمين',
      trackUserRegistration: 'عدد المستخدمين التراكمي خلال الفترة المحددة',
      performance: 'أداء المتجر',
      performanceHint: 'اختر المؤشر المعروض',
      revenue: 'الإيرادات',
      orders: 'الطلبات',
      growth: 'نمو',
      recentRegistrations: 'أحدث التسجيلات',
      latestUserSignups: 'آخر المستخدمين المسجلين',
      noRecentUsers: 'لا يوجد مستخدمون جدد',
      noData: 'لا توجد بيانات لهذه الفترة',
      verified: 'موثق',
      pending: 'قيد الانتظار',
      viewAll: 'عرض الكل',
      recentOrder: 'أحدث الطلبات',
      latestOrders: 'آخر الطلبات الواردة',
      noRecentOrders: 'لا توجد طلبات حديثة',
      items: 'عنصر',
      newInRange: 'مستخدمون جدد',
      totalInRange: 'إجمالي الفترة',
      dailyAverage: 'المتوسط اليومي',
      peak: 'أعلى يوم',
      trend: 'الاتجاه',
      trendHint: 'النصف الثاني مقابل الأول',
      totalUsersLabel: 'المستخدمون',
      unknownUser: 'مستخدم غير معروف',
      unknown: 'غير معروف',
      pendingStatus: 'قيد الانتظار',
      processingStatus: 'قيد المعالجة',
      shippedStatus: 'تم الشحن',
      deliveredStatus: 'تم التسليم',
      cancelledStatus: 'ملغي',
      day: 'يوم',
      days: 'أيام',
      hour: 'ساعة',
      hours: 'ساعات',
      minute: 'دقيقة',
      minutes: 'دقائق',
      justNow: 'الآن',
      ago: 'منذ',
      loadFailed: 'تعذر تحميل البيانات',
      retry: 'إعادة المحاولة',
      loading: 'جاري التحميل',
      showTable: 'عرض كجدول',
      hideTable: 'إخفاء الجدول',
      expand: 'توسيع',
      collapse: 'تصغير',
      downloadPng: 'تنزيل كصورة',
      date: 'التاريخ',
      value: 'القيمة',
      chartSummaryUsers: 'رسم خطي لعدد المستخدمين التراكمي',
      chartSummaryMetric: 'رسم بياني لـ',
      order: 'طلب',
      quickActions: 'إجراءات سريعة',
      products: 'المنتجات',
      categories: 'الفئات',
      coupons: 'الكوبونات',
      carousels: 'العروض المتحركة',
      users: 'المستخدمون',
      monitoring: 'المراقبة',
      health: 'صحة النظام',
      shipping: 'الشحن',
      shortcutsHint: 'اضغط ? لعرض الاختصارات',
      heroEyebrow: 'لوحة إدارة متجر الجوهرة',
      heroLead1: 'خلال الشهر الماضي وصلك',
      heroLead2: 'طلب بقيمة',
      heroLead3: 'وانضم',
      heroLead4: 'مستخدم جديد.',
      analytics: 'التحليلات',
      activity: 'النشاط الأخير',
    },
    en: {
      dashboardOverview: 'Overview',
      goodMorning: 'Good morning',
      goodAfternoon: 'Good afternoon',
      goodEvening: 'Good evening',
      welcomeMessage: 'Store totals and the latest activity',
      lastUpdated: 'Last updated',
      never: 'Not loaded yet',
      exportReport: 'Export CSV',
      print: 'Print',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      autoRefresh: 'Auto refresh',
      off: 'Off',
      everyMinute: 'Every minute',
      every5: 'Every 5 minutes',
      every15: 'Every 15 minutes',
      period: 'Date range',
      periodHint: 'Applies to every chart',
      totalUsers: 'Total users',
      totalOrders: 'Total orders',
      transactions: 'Transactions',
      totalSales: 'Total sales',
      visitors: 'Visitors',
      avgOrderValue: 'Average order value',
      newLastMonth: 'new last month',
      inLastMonth: 'last month',
      visitsLastMonth: 'visits last month',
      allTime: 'all time',
      increase: 'up',
      decrease: 'down',
      noChange: 'no change',
      userGrowthAnalytics: 'User growth',
      trackUserRegistration: 'Cumulative users over the selected range',
      performance: 'Store performance',
      performanceHint: 'Pick the metric to chart',
      revenue: 'Revenue',
      orders: 'Orders',
      growth: 'growth',
      recentRegistrations: 'Recent registrations',
      latestUserSignups: 'Newest registered users',
      noRecentUsers: 'No new users',
      noData: 'No data for this range',
      verified: 'Verified',
      pending: 'Pending',
      viewAll: 'View all',
      recentOrder: 'Recent orders',
      latestOrders: 'Latest incoming orders',
      noRecentOrders: 'No recent orders',
      items: 'items',
      newInRange: 'New users',
      totalInRange: 'Range total',
      dailyAverage: 'Daily average',
      peak: 'Best day',
      trend: 'Trend',
      trendHint: '2nd half vs 1st',
      totalUsersLabel: 'Users',
      unknownUser: 'Unknown user',
      unknown: 'Unknown',
      pendingStatus: 'Pending',
      processingStatus: 'Processing',
      shippedStatus: 'Shipped',
      deliveredStatus: 'Delivered',
      cancelledStatus: 'Cancelled',
      day: 'day',
      days: 'days',
      hour: 'hour',
      hours: 'hours',
      minute: 'minute',
      minutes: 'minutes',
      justNow: 'just now',
      ago: 'ago',
      loadFailed: 'Could not load this data',
      retry: 'Retry',
      loading: 'Loading',
      showTable: 'Show as table',
      hideTable: 'Hide table',
      expand: 'Expand',
      collapse: 'Collapse',
      downloadPng: 'Download as image',
      date: 'Date',
      value: 'Value',
      chartSummaryUsers: 'Line chart of cumulative users',
      chartSummaryMetric: 'Chart of',
      order: 'Order',
      quickActions: 'Quick actions',
      products: 'Products',
      categories: 'Categories',
      coupons: 'Coupons',
      carousels: 'Carousels',
      users: 'Users',
      monitoring: 'Monitoring',
      health: 'System health',
      shipping: 'Shipping',
      shortcutsHint: 'Press ? for shortcuts',
      heroEyebrow: 'Aljawhara store admin',
      heroLead1: 'Last month you received',
      heroLead2: 'orders worth',
      heroLead3: 'and',
      heroLead4: 'new users joined.',
      analytics: 'Analytics',
      activity: 'Recent activity',
    },
  } as const;

  t(key: string): string {
    const dict = this.translations[this.currentLanguage()] as Record<string, string>;
    return dict[key] ?? key;
  }

  /** Arabic month names with Latin digits, matching the metrics. */
  private get locale(): string {
    return this.currentLanguage() === 'ar' ? 'ar-u-nu-latn' : 'en-US';
  }

  // ------------------------------------------------------------------- state

  readonly summary = signal<DashboardSummaryDto | null>(null);
  readonly lastOrders = signal<OrderSummaryDto[]>([]);
  readonly lastUsers = signal<UserSummaryDto[]>([]);
  readonly usersSeries = signal<TimeSeriesPointDto[]>([], { equal: sameSeries });
  readonly metricSeries = {
    revenue: signal<TimeSeriesPointDto[] | null>(null, { equal: sameOrNull }),
    orders: signal<TimeSeriesPointDto[] | null>(null, { equal: sameOrNull }),
    visitors: signal<TimeSeriesPointDto[] | null>(null, { equal: sameOrNull }),
  };
  readonly metricStates = {
    revenue: signal<LoadState>('idle'),
    orders: signal<LoadState>('idle'),
    visitors: signal<LoadState>('idle'),
  };

  readonly selectedPeriod = signal<Period>(this.initialPeriod());
  readonly activeMetric = signal<Metric>(this.initialMetric());
  readonly autoRefreshMinutes = signal<number>(this.initialAutoRefresh());
  readonly lastUpdatedAt = signal<Date | null>(null);
  /** Ticks every 30s so relative times stay current without touching the charts. */
  readonly now = signal(Date.now());

  readonly summaryState = signal<LoadState>('loading');
  readonly usersChartState = signal<LoadState>('loading');
  readonly recentUsersState = signal<LoadState>('loading');
  readonly recentOrdersState = signal<LoadState>('loading');

  /** True once real data has rendered; later refetches dim instead of flashing skeletons. */
  readonly hasRendered = signal(false);

  readonly metricState = computed(() => this.metricStates[this.activeMetric()]());
  readonly activeSeries = computed(() => this.metricSeries[this.activeMetric()]() ?? []);
  readonly activeSeriesLoaded = computed(() => this.metricSeries[this.activeMetric()]() !== null);

  readonly isBusy = computed(
    () =>
      this.summaryState() === 'loading' ||
      this.usersChartState() === 'loading' ||
      this.metricState() === 'loading'
  );

  readonly displayPeriods: readonly Period[] = ['7d', '30d', '90d', '180d', '1y'];
  readonly metrics: readonly Metric[] = ['revenue', 'orders', 'visitors'];
  readonly autoRefreshOptions: readonly { minutes: number; key: string }[] = [
    { minutes: 0, key: 'off' },
    { minutes: 1, key: 'everyMinute' },
    { minutes: 5, key: 'every5' },
    { minutes: 15, key: 'every15' },
  ];

  readonly quickActions: readonly { link: string; key: string; icon: string }[] = [
    { link: '/admin/product', key: 'products', icon: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4' },
    { link: '/admin/order', key: 'orders', icon: 'M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z' },
    { link: '/admin/category', key: 'categories', icon: 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z' },
    { link: '/admin/coupons', key: 'coupons', icon: 'M9 14l6-6M9.5 8.5h.01M14.5 13.5h.01M5 7a2 2 0 012-2h10a2 2 0 012 2v3a2 2 0 000 4v3a2 2 0 01-2 2H7a2 2 0 01-2-2v-3a2 2 0 000-4V7z' },
    { link: '/admin/carousel', key: 'carousels', icon: 'M4 5h16a1 1 0 0 1 1 1v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a1 1 0 0 1 1-1zM8 5v14m8-14v14' },
    { link: '/admin/user-management', key: 'users', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
    { link: '/admin/shipping', key: 'shipping', icon: 'M3 7h11v10H3zM14 10h4l3 4v3h-7M5 19a2 2 0 104 0 2 2 0 00-4 0zm11 0a2 2 0 104 0 2 2 0 00-4 0z' },
    { link: '/admin/monitoring', key: 'monitoring', icon: 'M3 12h4l3-8 4 16 3-8h4' },
  ];

  readonly kpiSkeletons: readonly number[] = [1, 2, 3, 4, 5, 6];
  readonly rowSkeletons: readonly number[] = [1, 2, 3, 4, 5];

  readonly showUsersTable = signal(false);
  readonly showMetricTable = signal(false);
  readonly usersExpanded = signal(false);
  readonly metricExpanded = signal(false);

  private readonly prefersReducedMotion = signal(false);
  private autoRefreshTimer: ReturnType<typeof setInterval> | undefined;

  private readonly charts = viewChildren(BaseChartDirective);
  private readonly usersChart = viewChild('usersChart', { read: BaseChartDirective });
  private readonly metricChart = viewChild('metricChart', { read: BaseChartDirective });

  constructor() {
    // (Re)arm the auto-refresh timer whenever its interval changes.
    effect((onCleanup) => {
      const minutes = this.autoRefreshMinutes();
      if (!this.isBrowser || minutes <= 0) return;
      const timer = setInterval(() => {
        // Skip while the tab is in the background; visibilitychange catches up.
        if (!document.hidden) this.refreshData();
      }, minutes * 60_000);
      onCleanup(() => clearInterval(timer));
    });

    // A card spanning two columns needs Chart.js to re-measure once the grid settles.
    effect(() => {
      this.usersExpanded();
      this.metricExpanded();
      this.resizeChartsNextFrame();
    });
  }

  ngOnInit(): void {
    this.detectLanguage();
    this.watchLanguage();
    this.watchReducedMotion();
    this.startClock();
    this.loadAll();
  }

  // ---------------------------------------------------------------- watchers

  /**
   * Only `lang` matters here. The old observer also listened to `dir`, `class`
   * and `data-theme` and bumped a theme counter on every write; the admin shell
   * re-wrote `dir` once a second, so both charts were rebuilt and re-animated
   * every second - the "refreshes on its own" bug.
   */
  private watchLanguage(): void {
    if (!this.isBrowser) return;
    const observer = new MutationObserver(() => this.detectLanguage());
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  private detectLanguage(): void {
    if (!this.isBrowser) return;
    const html = document.documentElement;
    this.currentLanguage.set(html.lang === 'ar' || html.dir === 'rtl' ? 'ar' : 'en');
  }

  private watchReducedMotion(): void {
    if (!this.isBrowser || typeof window.matchMedia !== 'function') return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotion = () => this.prefersReducedMotion.set(motion.matches);
    onMotion();
    motion.addEventListener('change', onMotion);
    this.destroyRef.onDestroy(() => motion.removeEventListener('change', onMotion));
  }

  private startClock(): void {
    if (!this.isBrowser) return;
    const timer = setInterval(() => this.now.set(Date.now()), 30_000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  private resizeChartsNextFrame(): void {
    if (!this.isBrowser) return;
    requestAnimationFrame(() => {
      for (const chart of this.charts()) chart.chart?.resize();
    });
  }

  onVisibilityChange(): void {
    if (!this.isBrowser || document.hidden) return;
    const at = this.lastUpdatedAt();
    const autoMs = this.autoRefreshMinutes() * 60_000;
    const staleAfter = autoMs > 0 ? Math.min(autoMs, STALE_AFTER_MS) : STALE_AFTER_MS;
    if (at && Date.now() - at.getTime() > staleAfter) this.refreshData();
  }

  // --------------------------------------------------------------- shortcuts

  onKeydown(event: KeyboardEvent): void {
    if (
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      this.ui.shortcutsOpen() ||
      isTypingTarget(event)
    ) {
      return;
    }

    // Physical keys (`code`), so shortcuts also work on an Arabic keyboard layout.
    const code = event.code;
    const digit = /^(Digit|Numpad)([1-9])$/.exec(code);
    const periodIndex = digit ? Number(digit[2]) - 1 : -1;
    if (event.shiftKey) return;

    if (code === 'KeyR') {
      event.preventDefault();
      if (!this.isBusy()) this.refreshData();
    } else if (code === 'KeyE') {
      event.preventDefault();
      if (this.hasRendered()) this.exportReport();
    } else if (code === 'KeyP') {
      event.preventDefault();
      this.print();
    } else if (periodIndex >= 0 && periodIndex < this.displayPeriods.length) {
      event.preventDefault();
      this.onPeriodChange(this.displayPeriods[periodIndex]);
    }
  }

  // ------------------------------------------------------------ preferences

  private initialPeriod(): Period {
    const saved = this.ui.read(PERIOD_KEY) as Period | null;
    return saved && ['7d', '30d', '90d', '180d', '1y'].includes(saved) ? saved : '30d';
  }

  private initialMetric(): Metric {
    const saved = this.ui.read(METRIC_KEY) as Metric | null;
    return saved && ['revenue', 'orders', 'visitors'].includes(saved) ? saved : 'revenue';
  }

  private initialAutoRefresh(): number {
    const saved = Number(this.ui.read(AUTO_REFRESH_KEY));
    return [1, 5, 15].includes(saved) ? saved : 0;
  }

  setAutoRefresh(minutes: number): void {
    this.autoRefreshMinutes.set(minutes);
    this.ui.write(AUTO_REFRESH_KEY, String(minutes));
    (document.activeElement as HTMLElement | null)?.blur();
  }

  // ------------------------------------------------------------- data loading

  loadAll(): void {
    this.loadSummary();
    this.loadRecentUsers();
    this.loadRecentOrders();
    this.loadCharts();
  }

  loadSummary(): void {
    this.summaryState.set('loading');
    this.dashService
      .getSummary()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.summary.set(data);
          this.summaryState.set('ready');
          this.hasRendered.set(true);
          this.lastUpdatedAt.set(new Date());
          this.now.set(Date.now());
        },
        error: () => this.summaryState.set('error'),
      });
  }

  loadRecentUsers(): void {
    this.recentUsersState.set('loading');
    this.dashService
      .getLastUsers(6)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.lastUsers.set(data);
          this.recentUsersState.set('ready');
        },
        error: () => this.recentUsersState.set('error'),
      });
  }

  loadRecentOrders(): void {
    this.recentOrdersState.set('loading');
    this.dashService
      .getLastOrders(6)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.lastOrders.set(data);
          this.recentOrdersState.set('ready');
        },
        error: () => this.recentOrdersState.set('error'),
      });
  }

  /** Users chart plus the active metric; inactive metrics load when picked. */
  loadCharts(): void {
    this.loadUsersChart();
    // Other metrics were fetched for an older range or time: drop them.
    for (const metric of this.metrics) {
      if (metric !== this.activeMetric()) {
        this.metricSeries[metric].set(null);
        this.metricStates[metric].set('idle');
      }
    }
    this.loadMetric(this.activeMetric());
  }

  loadUsersChart(): void {
    const period = this.selectedPeriod();
    this.usersChartState.set('loading');
    this.dashService
      .getUsersChart(period)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          if (period !== this.selectedPeriod()) return;
          this.usersSeries.set(data);
          this.usersChartState.set('ready');
        },
        error: () => this.usersChartState.set('error'),
      });
  }

  loadMetric(metric: Metric): void {
    const period = this.selectedPeriod();
    const request: Observable<TimeSeriesPointDto[]> =
      metric === 'revenue'
        ? this.dashService.getTransactionsChart(period)
        : metric === 'orders'
          ? this.dashService.getOrdersChart(period)
          : this.dashService.getVisitorsChart(period);

    this.metricStates[metric].set('loading');
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => {
        // Ignore a late answer for a range the user already left.
        if (period !== this.selectedPeriod()) return;
        this.metricSeries[metric].set(data);
        this.metricStates[metric].set('ready');
      },
      error: () => this.metricStates[metric].set('error'),
    });
  }

  onPeriodChange(period: Period): void {
    if (this.selectedPeriod() === period) return;
    this.selectedPeriod.set(period);
    this.ui.write(PERIOD_KEY, period);
    this.loadCharts();
  }

  onMetricChange(metric: Metric): void {
    if (this.activeMetric() === metric) return;
    this.activeMetric.set(metric);
    this.ui.write(METRIC_KEY, metric);
    if (this.metricStates[metric]() === 'idle' || this.metricStates[metric]() === 'error') {
      this.loadMetric(metric);
    }
  }

  refreshData(): void {
    this.loadAll();
  }

  print(): void {
    if (this.isBrowser) window.print();
  }

  // ------------------------------------------------------------------- header

  readonly greeting = computed(() => {
    const hour = new Date(this.now()).getHours();
    if (hour < 12) return this.t('goodMorning');
    if (hour < 18) return this.t('goodAfternoon');
    return this.t('goodEvening');
  });

  readonly todayLabel = computed(() =>
    new Date(this.now()).toLocaleDateString(this.locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
  );

  readonly lastUpdatedLabel = computed(() => {
    const at = this.lastUpdatedAt();
    if (!at) return this.t('never');
    return this.timeAgo(at.getTime());
  });

  readonly lastUpdatedExact = computed(() => {
    const at = this.lastUpdatedAt();
    return at ? at.toLocaleString(this.locale) : '';
  });

  // --------------------------------------------------------------------- KPIs

  /**
   * `total` is all-time and `lastMonth` counts only last calendar month, so the
   * pair cannot produce a month-over-month rate; tiles state last month's
   * figure plainly instead of implying a trend.
   */
  readonly kpis = computed(() => {
    const s = this.summary();
    const since = this.t('newLastMonth');
    const orders = s?.orders.total ?? 0;
    const sales = s?.sales.total ?? 0;
    const lastMonthOrders = s?.orders.lastMonth ?? 0;
    const lastMonthSales = s?.sales.lastMonth ?? 0;

    return [
      {
        key: 'sales',
        tone: 'accent',
        label: this.t('totalSales'),
        value: this.formatCurrency(sales),
        sub: `${this.formatCurrency(lastMonthSales)} ${this.t('inLastMonth')}`,
        link: '/admin/transaction',
        icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
      },
      {
        key: 'orders',
        tone: 'primary',
        label: this.t('totalOrders'),
        value: this.formatNumber(orders),
        sub: `${this.formatNumber(lastMonthOrders)} ${since}`,
        link: '/admin/order',
        icon: 'M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z',
      },
      {
        key: 'aov',
        tone: 'info',
        label: this.t('avgOrderValue'),
        value: this.formatCurrency(orders ? sales / orders : 0, 2),
        sub: `${this.formatCurrency(lastMonthOrders ? lastMonthSales / lastMonthOrders : 0, 2)} ${this.t('inLastMonth')}`,
        link: '/admin/order',
        icon: 'M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z',
      },
      {
        key: 'users',
        tone: 'success',
        label: this.t('totalUsers'),
        value: this.formatNumber(s?.users.total ?? 0),
        sub: `${this.formatNumber(s?.users.lastMonth ?? 0)} ${since}`,
        link: '/admin/user-management',
        icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
      },
      {
        key: 'transactions',
        tone: 'warning',
        label: this.t('transactions'),
        value: this.formatNumber(s?.transactions.total ?? 0),
        sub: `${this.formatNumber(s?.transactions.lastMonth ?? 0)} ${since}`,
        link: '/admin/transaction',
        icon: 'M3 10h18M7 15h2m4 0h4M5 5h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2z',
      },
      {
        key: 'visitors',
        tone: 'danger',
        label: this.t('visitors'),
        value: this.formatNumber(s?.visitors?.total ?? 0),
        sub: `${this.formatNumber(s?.visitors?.lastMonth ?? 0)} ${this.t('visitsLastMonth')}`,
        link: '/admin/monitoring',
        icon: 'M15 12a3 3 0 11-6 0 3 3 0 016 0zM2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z',
      },
    ];
  });

  /** Last month's headline numbers for the hero sentence. */
  readonly heroStats = computed(() => {
    const s = this.summary();
    return {
      orders: this.formatNumber(s?.orders.lastMonth ?? 0),
      sales: this.formatCurrency(s?.sales.lastMonth ?? 0),
      users: this.formatNumber(s?.users.lastMonth ?? 0),
    };
  });

  // ------------------------------------------------------------ chart summary

  private readonly usersCumulative = computed(() => {
    let running = 0;
    return this.usersSeries().map((point) => (running += point.count));
  });

  /** Second half of the range against the first half: stable, and answers "is it picking up?". */
  private halfOverHalf(values: readonly number[]): number {
    if (values.length < 4) return 0;
    const mid = Math.floor(values.length / 2);
    const sum = (slice: readonly number[]) => slice.reduce((a, b) => a + b, 0);
    const first = sum(values.slice(0, mid));
    if (first === 0) return 0;
    return Math.round(((sum(values.slice(mid)) - first) / first) * 100);
  }

  readonly usersNewInRange = computed(() => {
    const values = this.usersCumulative();
    return values.length ? values[values.length - 1] : 0;
  });

  readonly usersTrend = computed(() =>
    this.halfOverHalf(this.usersSeries().map((point) => point.count))
  );

  readonly metricTotal = computed(() =>
    this.activeSeries().reduce((sum, point) => sum + point.count, 0)
  );

  readonly metricDailyAverage = computed(() => {
    const series = this.activeSeries();
    return series.length ? this.metricTotal() / series.length : 0;
  });

  readonly metricPeak = computed(() => {
    const series = this.activeSeries();
    if (!series.length) return null;
    return series.reduce((best, p) => (p.count > best.count ? p : best), series[0]);
  });

  readonly metricTrend = computed(() =>
    this.halfOverHalf(this.activeSeries().map((point) => point.count))
  );

  /** Revenue reads as money; orders and visitors are counts. */
  formatMetric(value: number, metric: Metric = this.activeMetric()): string {
    return metric === 'revenue' ? this.formatCurrency(value) : this.formatNumber(Math.round(value));
  }

  readonly usersTableRows = computed(() => {
    const cumulative = this.usersCumulative();
    return this.usersSeries().map((point, i) => ({
      date: this.formatDate(point.date),
      value: this.formatNumber(cumulative[i]),
    }));
  });

  readonly metricTableRows = computed(() =>
    this.activeSeries().map((point) => ({
      date: this.formatDate(point.date),
      value: this.formatMetric(point.count),
    }))
  );

  // -------------------------------------------------------------- chart theme

  /**
   * The palette follows the admin theme toggle directly. The old code measured
   * the card's pixel colour, which needed a DOM probe and an attribute observer
   * - the observer is what turned the shell's per-second `dir` write into a
   * per-second chart rebuild.
   */
  private readonly chartTheme = computed<ChartTheme>(() => {
    const suffix = this.ui.theme() === 'dark' ? '-dark' : '-light';
    if (!this.isBrowser) return CHART_THEME_FALLBACK;
    const styles = getComputedStyle(this.host.nativeElement);
    const read = (name: keyof ChartTheme, cssName: string) =>
      styles.getPropertyValue(`${cssName}${suffix}`).trim() || CHART_THEME_FALLBACK[name];

    return {
      users: read('users', '--chart-users'),
      usersFill: read('usersFill', '--chart-users-fill'),
      revenue: read('revenue', '--chart-revenue'),
      orders: read('orders', '--chart-orders'),
      visitors: read('visitors', '--chart-visitors'),
      grid: read('grid', '--chart-grid'),
      tick: read('tick', '--chart-tick'),
      surface: read('surface', '--chart-surface'),
      tooltipBg: read('tooltipBg', '--chart-tooltip-bg'),
      tooltipFg: read('tooltipFg', '--chart-tooltip-fg'),
    };
  });

  private readonly animationDuration = computed(() => (this.prefersReducedMotion() ? 0 : 420));

  readonly usersColor = computed(() => this.chartTheme().users);
  readonly metricColor = computed(() => this.chartTheme()[this.activeMetric()]);

  private baseOptions(theme: ChartTheme, formatTick: (value: number) => string): ChartOptions {
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false, axis: 'x' },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: theme.tooltipBg,
          titleColor: theme.tooltipFg,
          bodyColor: theme.tooltipFg,
          borderWidth: 0,
          cornerRadius: 8,
          padding: 10,
          displayColors: false,
          titleFont: { size: 12, weight: 'normal', family: CHART_FONT },
          bodyFont: { size: 13, weight: 'bold', family: CHART_FONT },
          rtl: this.currentLanguage() === 'ar',
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          border: { display: false },
          grid: { color: theme.grid, drawTicks: false },
          ticks: {
            color: theme.tick,
            font: { size: 11, family: CHART_FONT },
            padding: 8,
            maxTicksLimit: 5,
            callback: (value) => formatTick(Number(value)),
          },
        },
        x: {
          border: { display: false },
          grid: { display: false },
          ticks: {
            color: theme.tick,
            font: { size: 11, family: CHART_FONT },
            padding: 8,
            autoSkip: true,
            maxTicksLimit: 8,
            maxRotation: 0,
          },
        },
      },
      animation: { duration: this.animationDuration() },
    };
  }

  readonly usersChartOptions = computed<ChartOptions<'line'>>(() => {
    const options = this.baseOptions(this.chartTheme(), (v) =>
      this.formatCompact(v)
    ) as ChartOptions<'line'>;
    const label = this.t('totalUsersLabel');
    options.plugins!.tooltip!.callbacks = {
      label: (ctx) => `${label}: ${this.formatNumber(Number(ctx.parsed.y))}`,
    };
    return options;
  });

  readonly usersChartData = computed<ChartData<'line'>>(() => {
    const theme = this.chartTheme();
    return {
      labels: this.usersSeries().map((point) => this.formatDate(point.date)),
      datasets: [
        {
          data: this.usersCumulative(),
          label: this.t('totalUsersLabel'),
          borderColor: theme.users,
          backgroundColor: theme.usersFill,
          borderWidth: 2,
          tension: 0.32,
          fill: true,
          pointRadius: 0,
          pointHoverRadius: 5,
          pointHitRadius: 14,
          pointBackgroundColor: theme.users,
          pointHoverBorderColor: theme.surface,
          pointHoverBorderWidth: 2,
          pointHoverBackgroundColor: theme.users,
        },
      ],
    };
  });

  /** Bars read well for a month; past ~31 points they turn to noise, so long ranges draw a line. */
  readonly metricChartType = computed<'bar' | 'line'>(() =>
    this.activeSeries().length > 31 ? 'line' : 'bar'
  );

  readonly metricChartOptions = computed<ChartOptions<'bar' | 'line'>>(() => {
    const metric = this.activeMetric();
    const options = this.baseOptions(this.chartTheme(), (v) => this.formatCompact(v)) as ChartOptions<'bar' | 'line'>;
    const label = this.t(metric);
    options.plugins!.tooltip!.callbacks = {
      label: (ctx) => `${label}: ${this.formatMetric(Number(ctx.parsed.y), metric)}`,
    };
    return options;
  });

  readonly metricChartData = computed<ChartData<'bar' | 'line'>>(() => {
    const color = this.metricColor();
    const theme = this.chartTheme();
    const series = this.activeSeries();
    const labels = series.map((point) => this.formatDate(point.date));
    const data = series.map((point) => point.count);
    const label = this.t(this.activeMetric());

    if (this.metricChartType() === 'line') {
      const dataset: ChartDataset<'line'> = {
        type: 'line',
        data,
        label,
        borderColor: color,
        backgroundColor: color + '1F',
        borderWidth: 2,
        tension: 0.32,
        fill: true,
        pointRadius: 0,
        pointHoverRadius: 5,
        pointHitRadius: 14,
        pointBackgroundColor: color,
        pointHoverBorderColor: theme.surface,
        pointHoverBorderWidth: 2,
      };
      return { labels, datasets: [dataset] };
    }

    const dataset: ChartDataset<'bar'> = {
      type: 'bar',
      data,
      label,
      backgroundColor: color,
      hoverBackgroundColor: color + 'CC',
      borderWidth: 0,
      borderRadius: 4,
      borderSkipped: 'bottom',
      categoryPercentage: 0.78,
      barPercentage: 0.82,
      maxBarThickness: 28,
    };
    return { labels, datasets: [dataset] };
  });

  private range(series: readonly TimeSeriesPointDto[]): string {
    return `${this.formatDate(series[0].date)} – ${this.formatDate(series[series.length - 1].date)}`;
  }

  readonly usersChartAria = computed(() => {
    const series = this.usersSeries();
    if (!series.length) return this.t('chartSummaryUsers');
    return `${this.t('chartSummaryUsers')}. ${this.range(series)}. ${this.t('newInRange')}: ${this.formatNumber(
      this.usersNewInRange()
    )}. ${this.t('trend')}: ${this.usersTrend()}%.`;
  });

  readonly metricChartAria = computed(() => {
    const series = this.activeSeries();
    const name = `${this.t('chartSummaryMetric')} ${this.t(this.activeMetric())}`;
    if (!series.length) return name;
    return `${name}. ${this.range(series)}. ${this.t('totalInRange')}: ${this.formatMetric(
      this.metricTotal()
    )}. ${this.t('dailyAverage')}: ${this.formatMetric(this.metricDailyAverage())}. ${this.t(
      'trend'
    )}: ${this.metricTrend()}%.`;
  });

  /** Saves the chart as a PNG on the card's own background, so it isn't transparent. */
  downloadChart(which: 'users' | 'metric'): void {
    const chart = (which === 'users' ? this.usersChart() : this.metricChart())?.chart;
    if (!chart || !this.isBrowser) return;

    const source = chart.canvas;
    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = this.chartTheme().surface;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0);

    const name = which === 'users' ? 'users' : this.activeMetric();
    this.download(canvas.toDataURL('image/png'), `${name}-${this.selectedPeriod()}-${this.today()}.png`);
  }

  // --------------------------------------------------------------- formatting

  formatNumber(value: number): string {
    return new Intl.NumberFormat(this.locale).format(value ?? 0);
  }

  formatCompact(value: number): string {
    return new Intl.NumberFormat(this.locale, {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(value ?? 0);
  }

  formatCurrency(value: number, fractionDigits = 0): string {
    return new Intl.NumberFormat(this.locale, {
      style: 'currency',
      currency: 'KWD',
      minimumFractionDigits: 0,
      maximumFractionDigits: fractionDigits,
    }).format(value ?? 0);
  }

  formatDate(value: string): string {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleDateString(this.locale, { month: 'short', day: 'numeric' });
  }

  private timeAgo(past: number): string {
    const minutes = Math.floor((this.now() - past) / 60000);
    if (minutes < 1) return this.t('justNow');
    if (minutes < 60) {
      return `${this.t('ago')} ${minutes} ${this.t(minutes === 1 ? 'minute' : 'minutes')}`;
    }
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${this.t('ago')} ${hours} ${this.t(hours === 1 ? 'hour' : 'hours')}`;
    const days = Math.floor(hours / 24);
    return `${this.t('ago')} ${days} ${this.t(days === 1 ? 'day' : 'days')}`;
  }

  getTimeAgo(date: string): string {
    const past = new Date(date).getTime();
    return Number.isNaN(past) ? this.t('unknown') : this.timeAgo(past);
  }

  getInitials(user: UserSummaryDto): string {
    const source = user.username || user.email || 'U';
    return source.slice(0, 2).toUpperCase();
  }

  /** A stable hue per user so avatars are easy to tell apart at a glance. */
  avatarHue(user: UserSummaryDto): number {
    const source = user.id || user.email || user.username || '';
    let hash = 0;
    for (let i = 0; i < source.length; i++) hash = (hash * 31 + source.charCodeAt(i)) % 360;
    return hash;
  }

  getOrderStatusBadgeClass(status: number): string {
    switch (status) {
      case 0:
        return 'r-badge--warning';
      case 1:
        return 'r-badge--info';
      case 2:
        return 'r-badge--primary';
      case 3:
        return 'r-badge--success';
      case 4:
        return 'r-badge--danger';
      default:
        return '';
    }
  }

  getOrderStatusText(status: number): string {
    switch (status) {
      case 0:
        return this.t('pendingStatus');
      case 1:
        return this.t('processingStatus');
      case 2:
        return this.t('shippedStatus');
      case 3:
        return this.t('deliveredStatus');
      case 4:
        return this.t('cancelledStatus');
      default:
        return this.t('unknown');
    }
  }

  deltaLabel(delta: number): string {
    if (delta > 0) return this.t('increase');
    if (delta < 0) return this.t('decrease');
    return this.t('noChange');
  }

  // -------------------------------------------------------------------- export

  /** Downloads the data currently on screen - no server round trip. */
  exportReport(): void {
    if (!this.isBrowser) return;
    const s = this.summary();

    const rows: string[][] = [
      ['metric', 'date', 'value'],
      ['total_users', '', String(s?.users.total ?? 0)],
      ['total_orders', '', String(s?.orders.total ?? 0)],
      ['total_transactions', '', String(s?.transactions.total ?? 0)],
      ['total_sales', '', String(s?.sales.total ?? 0)],
      ['total_visitors', '', String(s?.visitors?.total ?? 0)],
      ...this.usersSeries().map((p, i) => ['users_cumulative', p.date, String(this.usersCumulative()[i])]),
    ];
    for (const metric of this.metrics) {
      for (const p of this.metricSeries[metric]() ?? []) rows.push([metric, p.date, String(p.count)]);
    }

    const csv = rows
      .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\r\n');

    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    this.download(url, `dashboard-${this.selectedPeriod()}-${this.today()}.csv`);
    URL.revokeObjectURL(url);
  }

  private download(href: string, filename: string): void {
    const link = document.createElement('a');
    link.href = href;
    link.download = filename;
    link.click();
  }

  private today(): string {
    return new Date().toISOString().slice(0, 10);
  }
}
