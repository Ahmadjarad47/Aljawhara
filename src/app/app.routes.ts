import { Routes } from '@angular/router';
import { adminGuard } from './core/guards/auth.guard';
import { maintenanceAuthGuard, maintenanceGuard, maintenancePageGuard } from './core/guards/maintenance.guard';
import { SEO } from './core/seo/seo.routes';

const siteRoutes: Routes = [
    {
        path: '',
        data: { seo: SEO.home },
        loadComponent: () => import('./home/home-page/home-page').then(m => m.HomePage)
    },
    {
        path: 'product',
        data: { seo: SEO.products },
        loadComponent: () => import('./home/product/product').then(m => m.Product)
    },
    {
        path: 'product/:id',
        data: { seo: SEO.productDetail },
        loadComponent: () => import('./home/product-detail/product-detail').then(m => m.ProductDetail)
    },
    {
        path: 'about',
        data: { seo: SEO.about },
        loadComponent: () => import('./home/about/about').then(m => m.About)
    },
    {
        path: 'contact',
        data: { seo: SEO.contact },
        loadComponent: () => import('./home/contact/contact').then(m => m.Contact)
    },
    {
        path: 'privacy',
        data: { seo: SEO.privacy },
        loadComponent: () => import('./home/privacy-policy/privacy-policy').then(m => m.PrivacyPolicy)
    },
    {
        path: 'terms',
        data: { seo: SEO.terms },
        loadComponent: () => import('./home/terms-of-service/terms-of-service').then(m => m.TermsOfService)
    },
    {
        path: 'cookies',
        data: { seo: SEO.cookies },
        loadComponent: () => import('./home/cookie-policy/cookie-policy').then(m => m.CookiePolicy)
    },
    {
        path: 'wishlist',
        data: { seo: SEO.wishlist },
        loadComponent: () => import('./home/wishlist/wishlist').then(m => m.Wishlist)
    },
    {
        path: 'cart',
        data: { seo: SEO.cart },
        loadComponent: () => import('./core/components/cart/cart').then(m => m.Cart)
    },
    {
        path: 'checkout',
        data: { seo: SEO.checkout },
        loadComponent: () => import('./core/stepper/stepper').then(m => m.StepperComponent)
    },
    {
        path: 'checkout/success',
        data: { seo: SEO.checkout },
        loadComponent: () => import('./core/components/checkout-success/checkout-success').then(m => m.CheckoutSuccessComponent)
    },
    {
        path: 'checkout/failed',
        data: { seo: SEO.checkout },
        loadComponent: () => import('./core/components/checkout-success/checkout-success').then(m => m.CheckoutSuccessComponent)
    },
    {
        path: 'admin',
        data: { seo: SEO.private },
        canActivate:[adminGuard],
        loadChildren: () => import('./admin/admin.routes').then(m => m.adminRoutes)
    },
    {
        path: 'user',
        data: { seo: SEO.private },
        loadChildren: () => import('./user/user.routes').then(m => m.userRoutes)
    },
    {
        // Unknown URLs get a real 404 page instead of a redirect to the home page.
        path: '**',
        data: { seo: SEO.notFound },
        loadComponent: () => import('./home/not-found/not-found').then(m => m.NotFound)
    }
];

export const routes: Routes = [
    {
        path: 'maintenance',
        data: { seo: SEO.private },
        canActivate: [maintenancePageGuard],
        loadComponent: () => import('./core/components/maintenance/maintenance').then(m => m.Maintenance)
    },
    {
        path: 'auth',
        data: { seo: SEO.auth },
        canActivateChild: [maintenanceAuthGuard],
        loadChildren: () => import('./auth/auth.routes').then(m => m.authRoutes)
    },
    {
        path: '',
        canActivateChild: [maintenanceGuard],
        children: siteRoutes
    }
];
