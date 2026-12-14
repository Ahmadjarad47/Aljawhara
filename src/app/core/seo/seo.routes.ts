import { PageSeo } from './seo.service';

/**
 * Default SEO per route (Arabic first, English when the visitor switches).
 * Pages with loaded data (product, category) refine these with SeoService.set().
 * Titles stay under ~60 characters once " | الجوهرة" is added.
 */
export const SEO = {
  home: {
    fullTitle: true,
    title: {
      ar: 'الجوهرة | منتجات بلاستيكية وورقية ومنظفات في الكويت',
      en: 'Aljawhara | Plastic, Paper & Cleaning Supplies in Kuwait',
    },
    description: {
      ar: 'تسوّق أونلاين من الجوهرة في الكويت: صحون وأكواب بلاستيكية، منتجات ورقية، مطهرات، بخاخات ومنظفات أرضيات بأسعار منافسة وتوصيل سريع لكل المناطق.',
      en: 'Shop online at Aljawhara Kuwait: plastic plates and cups, paper products, disinfectants, sprays and floor cleaners at great prices with fast delivery.',
    },
  },
  products: {
    title: { ar: 'جميع المنتجات', en: 'All products' },
    description: {
      ar: 'تصفّح كل منتجات الجوهرة: منتجات بلاستيكية وورقية، مطهرات ومنظفات وأدوات منزلية، مع العروض والخصومات وتوصيل سريع داخل الكويت.',
      en: 'Browse every Aljawhara product: plastic and paper goods, disinfectants, cleaners and household supplies, with deals and fast delivery across Kuwait.',
    },
    dynamic: true,
  },
  productDetail: {
    title: { ar: 'تفاصيل المنتج', en: 'Product details' },
    type: 'product',
    dynamic: true,
  },
  about: {
    title: { ar: 'من نحن', en: 'About us' },
    description: {
      ar: 'تعرّف على الجوهرة: متجر كويتي متخصص في المنتجات البلاستيكية والورقية والمنظفات، نخدم البيوت والمطاعم والشركات بجودة عالية وأسعار منافسة.',
      en: 'Meet Aljawhara: a Kuwaiti store for plastic, paper and cleaning supplies serving homes, restaurants and businesses with quality products and fair prices.',
    },
  },
  contact: {
    title: { ar: 'تواصل معنا', en: 'Contact us' },
    description: {
      ar: 'تواصل مع متجر الجوهرة في الكويت عبر الهاتف أو واتساب ‎+965 67070814 أو نموذج التواصل. نسعد بخدمتك والرد على استفساراتك وطلبات الجملة.',
      en: 'Contact Aljawhara Kuwait by phone or WhatsApp at +965 67070814 or through our contact form. We are happy to help with questions and bulk orders.',
    },
  },
  privacy: {
    title: { ar: 'سياسة الخصوصية', en: 'Privacy policy' },
    description: {
      ar: 'كيف يجمع متجر الجوهرة بياناتك ويستخدمها ويحميها عند التسوق والطلب أونلاين.',
      en: 'How Aljawhara collects, uses and protects your data when you shop and order online.',
    },
  },
  terms: {
    title: { ar: 'الشروط والأحكام', en: 'Terms of service' },
    description: {
      ar: 'شروط استخدام متجر الجوهرة الإلكتروني: الطلبات، الدفع، التوصيل، والإرجاع والاستبدال.',
      en: 'Terms for using the Aljawhara online store: orders, payment, delivery, returns and exchanges.',
    },
  },
  cookies: {
    title: { ar: 'سياسة ملفات الارتباط', en: 'Cookie policy' },
    description: {
      ar: 'ما ملفات الارتباط (الكوكيز) التي يستخدمها متجر الجوهرة ولماذا، وكيف تتحكم بها.',
      en: 'Which cookies the Aljawhara store uses, why, and how you can control them.',
    },
  },
  wishlist: { title: { ar: 'قائمة الأمنيات', en: 'Wishlist' }, noindex: true },
  cart: { title: { ar: 'سلة التسوق', en: 'Shopping cart' }, noindex: true },
  checkout: { title: { ar: 'إتمام الطلب', en: 'Checkout' }, noindex: true },
  auth: { title: { ar: 'حسابي', en: 'My account' }, noindex: true },
  private: { noindex: true },
  notFound: { title: { ar: 'الصفحة غير موجودة', en: 'Page not found' }, noindex: true, canonical: null },
} satisfies Record<string, PageSeo>;
