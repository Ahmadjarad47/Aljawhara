import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../../services/language.service';
import { SeoService } from '../../core/seo/seo.service';

/** Real 404 instead of redirecting unknown URLs to the home page (a "soft 404" for Google). */
@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="not-found" [attr.dir]="ar() ? 'rtl' : 'ltr'">
      <p class="code" aria-hidden="true">404</p>
      <h1>{{ ar() ? 'الصفحة غير موجودة' : 'Page not found' }}</h1>
      <p class="lead">
        {{ ar()
          ? 'الرابط الذي فتحته غير موجود أو تم نقله. تصفّح منتجاتنا أو ارجع للصفحة الرئيسية.'
          : 'The link you opened does not exist or has moved. Browse our products or go back home.' }}
      </p>
      <nav class="actions" [attr.aria-label]="ar() ? 'روابط مفيدة' : 'Helpful links'">
        <a routerLink="/product" class="btn btn-primary">{{ ar() ? 'تصفّح المنتجات' : 'Browse products' }}</a>
        <a routerLink="/" class="btn btn-ghost">{{ ar() ? 'الصفحة الرئيسية' : 'Home page' }}</a>
      </nav>
    </main>
  `,
  styles: `
    .not-found { min-height: 60vh; display: grid; place-content: center; text-align: center; gap: 1rem; padding: 4rem 1.25rem; }
    .code { font-size: clamp(4rem, 14vw, 8rem); font-weight: 800; line-height: 1; color: #054239; opacity: .15; margin: 0; }
    h1 { font-size: clamp(1.5rem, 4vw, 2.25rem); font-weight: 700; color: #054239; margin: 0; }
    .lead { max-width: 34rem; margin: 0 auto; opacity: .75; line-height: 1.8; }
    .actions { display: flex; gap: .75rem; justify-content: center; flex-wrap: wrap; margin-top: .5rem; }
    .actions .btn-primary { background: #054239; border-color: #054239; color: #fff; }
  `,
})
export class NotFound {
  private readonly language = inject(LanguageService);
  protected readonly ar = computed(() => this.language.current() === 'ar');

  constructor() {
    inject(SeoService).setStatus(404);
  }
}
