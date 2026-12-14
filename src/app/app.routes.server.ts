import { RenderMode, ServerRoute } from '@angular/ssr';
import { environment } from '../environments/environment';

export const serverRoutes: ServerRoute[] = environment.maintenance.enabled ? [
  {
    path: '**',
    // Authentication is stored in localStorage. Check access in the browser so
    // signed-in administrators can enter without receiving a cached 503 page.
    renderMode: RenderMode.Client,
    headers: {
      'Cache-Control': 'no-store',
    },
  },
] : [
  // Catalog HTML must be rendered from the current API, never frozen at build time.
  { path: '', renderMode: RenderMode.Server, headers: { 'Cache-Control': 'no-store' } },
  { path: 'product', renderMode: RenderMode.Server, headers: { 'Cache-Control': 'no-store' } },
  { path: 'checkout/success', renderMode: RenderMode.Client },
  { path: 'checkout/failed', renderMode: RenderMode.Client },
  { path: 'admin/monitoring', renderMode: RenderMode.Client, headers: { 'Cache-Control': 'no-store' } },
  {
    path: 'checkout',
    // Checkout restores the customer's cart and saved delivery details in the browser.
    renderMode: RenderMode.Client
  },
  {
    path: 'product/:id',
    renderMode: RenderMode.Server,
    headers: { 'Cache-Control': 'no-store' }
  },
  // Static content pages: prerendered HTML with their own title, canonical and JSON-LD.
  ...['about', 'contact', 'privacy', 'terms', 'cookies'].map(path => ({ path, renderMode: RenderMode.Prerender } as const)),
  // Private or per-visitor pages: nothing for crawlers, rendered in the browser.
  ...['cart', 'wishlist', 'maintenance', 'auth', 'auth/**', 'user', 'user/**', 'admin', 'admin/**'].map(path => ({ path, renderMode: RenderMode.Client } as const)),
  {
    // Anything else is the not-found page: rendered on the server so it can answer 404.
    path: '**',
    renderMode: RenderMode.Server,
    headers: { 'Cache-Control': 'no-store' }
  }
];
