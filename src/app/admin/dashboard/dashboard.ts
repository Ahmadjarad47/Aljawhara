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
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { NavigationEnd, Router, RouterModule, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { ServiceAuth } from '../../auth/service-auth';
import { UserResponseDto } from '../../auth/auth.models';
import { AdminUiService, isTypingTarget } from '../admin-ui.service';

interface NavItem {
  group: string;
  path: string;
  key: string;
  /** Second key of the `g` + key navigation chord. */
  hotkey: string;
  icon: string;
}

@Component({
  selector: 'app-dashboard',
  imports: [RouterOutlet, RouterModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'onKeydown($event)',
  },
})
export class Dashboard implements OnInit {
  private readonly authService = inject(ServiceAuth);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly ui = inject(AdminUiService);

  readonly currentUser = signal<UserResponseDto | null>(null);
  readonly isLoggingOut = signal(false);
  readonly currentLanguage = signal<'ar' | 'en'>('ar');
  readonly currentPath = signal('');

  /** Set after `g` is pressed; the next key picks a page. */
  readonly chordPending = signal(false);
  private chordTimer: ReturnType<typeof setTimeout> | undefined;

  private readonly shortcutsDialog = viewChild<ElementRef<HTMLDialogElement>>('shortcutsDialog');

  readonly translations = {
    ar: {
      adminDashboard: 'لوحة تحكم الإدارة',
      welcomeBack: 'مرحباً بعودتك',
      administrator: 'المدير',
      dashboard: 'لوحة التحكم',
      categories: 'الفئات',
      subCategories: 'الفئات الفرعية',
      products: 'المنتجات',
      carousels: 'العروض المتحركة',
      coupons: 'الكوبونات',
      shipping: 'إعدادات الشحن',
      transactions: 'المعاملات',
      orders: 'الطلبات',
      userManagement: 'إدارة المستخدمين',
      health: 'الصحة',
      monitoring: 'مراقبة النظام',
      english: 'English',
      arabic: 'العربية',
      logout: 'تسجيل الخروج',
      loggingOut: 'جاري تسجيل الخروج...',
      open: 'توسيع / طي القائمة',
      darkMode: 'الوضع الداكن',
      lightMode: 'الوضع الفاتح',
      shortcuts: 'اختصارات لوحة المفاتيح',
      viewStore: 'عرض المتجر',
      close: 'إغلاق',
      general: 'عام',
      navigation: 'التنقل',
      dashboardPage: 'صفحة لوحة التحكم',
      showShortcuts: 'عرض هذه القائمة',
      toggleSidebar: 'توسيع / طي القائمة الجانبية',
      toggleTheme: 'تبديل الوضع الفاتح / الداكن',
      goTo: 'الانتقال إلى',
      refreshData: 'تحديث البيانات',
      exportCsv: 'تصدير CSV',
      print: 'طباعة',
      choosePeriod: 'اختيار الفترة الزمنية',
      then: 'ثم',
      waitingKey: 'اضغط حرف الصفحة…',
      brandName: 'الجوهرة',
      brandSub: 'لوحة الإدارة',
      groupMain: 'الرئيسية',
      groupCatalog: 'الكتالوج',
      groupSales: 'المبيعات',
      groupSystem: 'النظام',
      footNote: 'اضغط ? في أي صفحة لعرض اختصارات لوحة المفاتيح.',
      language: 'اللغة',
    },
    en: {
      adminDashboard: 'Admin Dashboard',
      welcomeBack: 'Welcome back',
      administrator: 'Administrator',
      dashboard: 'Dashboard',
      categories: 'Categories',
      subCategories: 'Sub-Categories',
      products: 'Products',
      carousels: 'Carousels',
      coupons: 'Coupons',
      shipping: 'Shipping settings',
      transactions: 'Transactions',
      orders: 'Orders',
      userManagement: 'User Management',
      health: 'Health',
      monitoring: 'System monitoring',
      english: 'English',
      arabic: 'العربية',
      logout: 'Logout',
      loggingOut: 'Logging out...',
      open: 'Expand / collapse menu',
      darkMode: 'Dark mode',
      lightMode: 'Light mode',
      shortcuts: 'Keyboard shortcuts',
      viewStore: 'View store',
      close: 'Close',
      general: 'General',
      navigation: 'Navigation',
      dashboardPage: 'Dashboard page',
      showShortcuts: 'Show this list',
      toggleSidebar: 'Expand / collapse the sidebar',
      toggleTheme: 'Toggle light / dark mode',
      goTo: 'Go to',
      refreshData: 'Refresh data',
      exportCsv: 'Export CSV',
      print: 'Print',
      choosePeriod: 'Pick the date range',
      then: 'then',
      waitingKey: 'Press a page key…',
      brandName: 'Aljawhara',
      brandSub: 'Admin console',
      groupMain: 'Main',
      groupCatalog: 'Catalog',
      groupSales: 'Sales',
      groupSystem: 'System',
      footNote: 'Press ? on any page to see the keyboard shortcuts.',
      language: 'Language',
    },
  } as const;

  /** Lucide line icons (stroke 1.9), grouped the way the Raad sidebar groups its links. */
  readonly navItems: readonly NavItem[] = [
    { group: 'groupMain', path: 'dashboard', key: 'dashboard', hotkey: 'd', icon: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z' },
    { group: 'groupCatalog', path: 'product', key: 'products', hotkey: 'p', icon: 'M11 21.73a2 2 0 002 0l7-4A2 2 0 0021 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73zM12 22V12M3.3 7L12 12l8.7-5M7.5 4.27l9 5.15' },
    { group: 'groupCatalog', path: 'category', key: 'categories', hotkey: 'c', icon: 'M12.59 2.59A2 2 0 0011.17 2H4a2 2 0 00-2 2v7.17a2 2 0 00.59 1.42l8.7 8.7a2.43 2.43 0 003.42 0l6.58-6.58a2.43 2.43 0 000-3.42zM7.5 7.5h.01' },
    { group: 'groupCatalog', path: 'sub-category', key: 'subCategories', hotkey: 's', icon: 'M21 12h-8M21 6H8M21 18h-8M3 6v4a2 2 0 002 2h3M3 10v6a2 2 0 002 2h3' },
    { group: 'groupCatalog', path: 'carousel', key: 'carousels', hotkey: 'a', icon: 'M2 3v18M22 3v18M6 6h12v12H6z' },
    { group: 'groupSales', path: 'order', key: 'orders', hotkey: 'o', icon: 'M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4zM3 6h18M16 10a4 4 0 01-8 0' },
    { group: 'groupSales', path: 'transaction', key: 'transactions', hotkey: 't', icon: 'M4 5h16a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2V7a2 2 0 012-2zM2 10h20' },
    { group: 'groupSales', path: 'coupons', key: 'coupons', hotkey: 'k', icon: 'M2 9a3 3 0 010 6v2a2 2 0 002 2h16a2 2 0 002-2v-2a3 3 0 010-6V7a2 2 0 00-2-2H4a2 2 0 00-2 2zM9 9h.01M15 15h.01M15 9l-6 6' },
    { group: 'groupSales', path: 'shipping', key: 'shipping', hotkey: 'i', icon: 'M14 18V6a2 2 0 00-2-2H4a2 2 0 00-2 2v11a1 1 0 001 1h2M15 18H9M19 18h2a1 1 0 001-1v-3.65a1 1 0 00-.22-.62l-3.48-4.35A1 1 0 0017.52 8H14M5 18a2 2 0 104 0 2 2 0 10-4 0M15 18a2 2 0 104 0 2 2 0 10-4 0' },
    { group: 'groupSystem', path: 'user-management', key: 'userManagement', hotkey: 'u', icon: 'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M5 7a4 4 0 108 0 4 4 0 10-8 0M22 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75' },
    { group: 'groupSystem', path: 'monitoring', key: 'monitoring', hotkey: 'm', icon: 'M22 12h-4l-3 9L9 3l-3 9H2' },
    { group: 'groupSystem', path: 'health', key: 'health', hotkey: 'h', icon: 'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0016.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 002 8.5c0 2.3 1.5 4.05 3 5.5l7 7zM3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27' },
  ];

  readonly navGroups: readonly { key: string; items: readonly NavItem[] }[] = [
    'groupMain',
    'groupCatalog',
    'groupSales',
    'groupSystem',
  ].map((key) => ({ key, items: this.navItems.filter((n) => n.group === key) }));

  /** Today's date for the top bar, in the active language. */
  readonly todayLabel = computed(() =>
    new Date().toLocaleDateString(this.currentLanguage() === 'ar' ? 'ar-u-nu-latn' : 'en-US', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
  );

  /** Title of the page currently open, shown in the top bar. */
  readonly pageTitle = computed(() => {
    const path = this.currentPath();
    const item = this.navItems.find((n) => path.includes(`/admin/${n.path}`));
    return item ? this.t(item.key) : this.t('adminDashboard');
  });

  t(key: string): string {
    const dict = this.translations[this.currentLanguage()] as Record<string, string>;
    return dict[key] ?? key;
  }

  constructor() {
    // The shortcuts dialog is a native <dialog>; keep it in step with the signal.
    effect(() => {
      const dialog = this.shortcutsDialog()?.nativeElement;
      if (!dialog) return;
      if (this.ui.shortcutsOpen() && !dialog.open) dialog.showModal();
      if (!this.ui.shortcutsOpen() && dialog.open) dialog.close();
    });
  }

  ngOnInit(): void {
    this.authService.currentUser$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((user) => this.currentUser.set(user));

    this.currentPath.set(this.router.url);
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((e) => this.currentPath.set(e.urlAfterRedirects));

    this.checkLanguage();
    this.watchLanguage();
    this.loadFont();
  }

  /** IBM Plex Sans Arabic (Raad's typeface), loaded only when the admin opens. */
  private loadFont(): void {
    if (!this.isBrowser || document.getElementById('raad-font')) return;
    const link = document.createElement('link');
    link.id = 'raad-font';
    link.rel = 'stylesheet';
    link.href =
      'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap';
    document.head.appendChild(link);
  }

  /**
   * Replaces the old 1-second polling interval. That interval re-wrote `dir`
   * on <html> every second, and every page observing <html> (the dashboard
   * charts included) treated each write as a change and redrew itself.
   */
  private watchLanguage(): void {
    if (!this.isBrowser) return;
    const observer = new MutationObserver(() => this.checkLanguage());
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  private checkLanguage(): void {
    if (!this.isBrowser) return;
    const html = document.documentElement;
    const lang = html.lang === 'ar' || html.dir === 'rtl' ? 'ar' : 'en';
    this.currentLanguage.set(lang);
    const dir = lang === 'ar' ? 'rtl' : 'ltr';
    // Only write when it actually differs: a same-value write still notifies observers.
    if (html.dir !== dir) html.dir = dir;
  }

  switchLanguage(lang: 'ar' | 'en'): void {
    if (!this.isBrowser) return;
    this.currentLanguage.set(lang);
    const html = document.documentElement;
    if (html.lang !== lang) html.lang = lang;
    const dir = lang === 'ar' ? 'rtl' : 'ltr';
    if (html.dir !== dir) html.dir = dir;
    (document.activeElement as HTMLElement | null)?.blur();
  }

  onSidebarToggle(event: Event): void {
    this.ui.setSidebarExpanded((event.target as HTMLInputElement).checked);
  }

  closeShortcuts(): void {
    this.ui.shortcutsOpen.set(false);
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event)) return;
    // Some layouts report Shift+/ as key "/" rather than "?".
    const isHelpKey = event.key === '?' || (event.shiftKey && event.code === 'Slash');
    if (isHelpKey) {
      event.preventDefault();
      this.ui.shortcutsOpen.update((open) => !open);
      return;
    }
    if (this.ui.shortcutsOpen()) return;

    if (this.chordPending()) {
      // Consume the key either way so page-level shortcuts (e.g. `p` = print)
      // never fire as the second half of a `g` chord.
      event.preventDefault();
      this.clearChord();
      // `code` is the physical key, so this also works on an Arabic layout.
      const item = this.navItems.find((n) => event.code === `Key${n.hotkey.toUpperCase()}`);
      if (item) this.router.navigate(['/admin', item.path]);
      return;
    }

    if (event.code === 'BracketLeft' && !event.shiftKey) {
      event.preventDefault();
      this.ui.toggleSidebar();
    } else if (event.code === 'KeyD' && event.shiftKey) {
      // Shift+D: plain `d` is part of the `g d` chord.
      event.preventDefault();
      this.ui.toggleTheme();
    } else if (event.code === 'KeyG' && !event.shiftKey) {
      event.preventDefault();
      this.chordPending.set(true);
      this.chordTimer = setTimeout(() => this.clearChord(), 1500);
    }
  }

  private clearChord(): void {
    clearTimeout(this.chordTimer);
    this.chordPending.set(false);
  }

  logout(): void {
    if (this.isLoggingOut()) return;
    this.isLoggingOut.set(true);
    this.authService.logout().subscribe({
      next: () => this.router.navigate(['/auth/login']),
      // Local session data is already cleared, so leave even if the API call fails.
      error: () => {
        this.isLoggingOut.set(false);
        this.router.navigate(['/auth/login']);
      },
      complete: () => this.isLoggingOut.set(false),
    });
  }

  getUserInitials(): string {
    const user = this.currentUser();
    if (!user) return 'A';
    const username = user.username || '';
    if (username.length >= 2) return username.substring(0, 2).toUpperCase();
    if (username.length === 1) return username.charAt(0).toUpperCase();
    if (user.email) return user.email.charAt(0).toUpperCase();
    return 'A';
  }

  getUserDisplayName(): string {
    const user = this.currentUser();
    return user?.username || user?.email || 'Admin User';
  }

  getUserRole(): string {
    return this.t('administrator');
  }
}
