import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export type AdminTheme = 'light' | 'dark';

const THEME_KEY = 'admin.theme';
const SIDEBAR_KEY = 'admin.sidebarExpanded';

/**
 * Admin-shell UI state shared between the layout and its pages: theme and
 * sidebar width. Persisted per browser so the admin opens the way it was left.
 */
@Injectable({ providedIn: 'root' })
export class AdminUiService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly theme = signal<AdminTheme>(this.initialTheme());
  readonly sidebarExpanded = signal<boolean>(this.read(SIDEBAR_KEY) !== 'false');
  readonly shortcutsOpen = signal(false);

  toggleTheme(): void {
    this.theme.update((t) => (t === 'dark' ? 'light' : 'dark'));
    this.write(THEME_KEY, this.theme());
  }

  setSidebarExpanded(expanded: boolean): void {
    this.sidebarExpanded.set(expanded);
    this.write(SIDEBAR_KEY, String(expanded));
  }

  toggleSidebar(): void {
    this.setSidebarExpanded(!this.sidebarExpanded());
  }

  private initialTheme(): AdminTheme {
    const saved = this.read(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    if (this.isBrowser && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  }

  read(key: string): string | null {
    if (!this.isBrowser) return null;
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  write(key: string, value: string): void {
    if (!this.isBrowser) return;
    try {
      localStorage.setItem(key, value);
    } catch {
      /* storage full or blocked: preference just won't persist */
    }
  }
}

/** True when a keyboard event comes from a place where typing must win over shortcuts. */
export function isTypingTarget(event: KeyboardEvent): boolean {
  const el = event.target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return (
    el.isContentEditable ||
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT'
  );
}
