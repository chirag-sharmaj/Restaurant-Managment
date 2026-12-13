import { useEffect, useState } from 'react';
import { MapPin, Phone, Clock, QrCode, Sparkles, AlertTriangle } from 'lucide-react';
import { apiFetch } from '../../../lib/api';
import { applyDocumentBranding } from '../../../lib/branding';
import { DietaryBadge } from '../../../components/DietaryBadge';
import { SHIIVAAYE_CONFIG } from '../config/restaurant.config';
import storefrontImg from '../assets/storefront.webp';
import interiorImg from '../assets/interior.webp';
import '../theme/tokens.css';

export function ShiivaayeStorefrontPage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    setLoading(true);
    apiFetch<any>(`/api/sessions/storefront/${SHIIVAAYE_CONFIG.slug}`)
      .then((res) => {
        setData(res);
        applyDocumentBranding(res.tenant, SHIIVAAYE_CONFIG.location);
      })
      .catch((err) => setError(err.message || 'Restaurant storefront not found'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] p-6">
        <div className="max-w-5xl mx-auto space-y-6 animate-pulse">
          <div className="h-64 bg-[#EAE4D9] rounded-lg" />
          <div className="h-72 bg-[#EAE4D9] rounded-lg" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="bg-white border border-[#DFD8CC] rounded-lg p-8 max-w-md text-center space-y-3">
          <AlertTriangle aria-hidden="true" className="w-8 h-8 text-[#B8332A] mx-auto" />
          <h1 className="font-editorial text-xl font-semibold text-stone-900">Storefront unavailable</h1>
          <p className="text-sm text-stone-600">{error}</p>
        </div>
      </div>
    );
  }

  const filteredCategories = data.categories
    .map((cat: any) => ({
      ...cat,
      items: cat.items.filter(
        (it: any) =>
          !search ||
          it.name.toLowerCase().includes(search.toLowerCase()) ||
          cat.name.toLowerCase().includes(search.toLowerCase()),
      ),
    }))
    .filter((cat: any) => cat.items.length > 0);

  return (
    <div className="theme-shiivaaye min-h-screen bg-[var(--rest-surface)] text-[var(--rest-ink)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-md focus:bg-[#1F6E6A] focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to menu
      </a>

      {/* Cafe Masthead */}
      <header className="border-b border-[#DFD8CC] bg-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img
              src={SHIIVAAYE_CONFIG.logoUrl}
              alt={SHIIVAAYE_CONFIG.name}
              width={44}
              height={44}
              className="w-11 h-11 rounded-full object-contain border border-[#DFD8CC] bg-[#FAF8F5]"
            />
            <div>
              <h1 className="font-editorial text-xl sm:text-2xl font-bold tracking-tight text-[#1F6E6A]">
                {SHIIVAAYE_CONFIG.name}
              </h1>
              <p className="text-xs font-medium text-[#B8332A]">{SHIIVAAYE_CONFIG.tagline}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-stone-700">
            <span className="inline-flex items-center gap-1.5">
              <Clock aria-hidden="true" className="w-3.5 h-3.5 text-[#1F6E6A]" />
              {SHIIVAAYE_CONFIG.hours}
            </span>
            <a
              href={`tel:${SHIIVAAYE_CONFIG.phone.replace(/\s+/g, '')}`}
              className="df-link inline-flex items-center gap-1.5 font-semibold text-stone-900"
            >
              <Phone aria-hidden="true" className="w-3.5 h-3.5 text-[#B8332A]" />
              {SHIIVAAYE_CONFIG.phone}
            </a>
          </div>
        </div>
      </header>

      {/* Authentic Cafe Hero with Real Storefront & Interior Photography */}
      <section className="border-b border-[#DFD8CC] bg-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-11 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-6 space-y-4">
            <h2 className="df-enter font-editorial text-3xl sm:text-4xl font-bold text-[#1F2421] leading-[1.12]">
              Cafe &amp; Fast Food in Mansarovar, Jaipur
            </h2>
            <p className="df-enter-delay-1 text-sm text-stone-600 leading-relaxed flex items-start gap-2">
              <MapPin aria-hidden="true" className="w-4 h-4 text-[#B8332A] shrink-0 mt-0.5" />
              <span>{SHIIVAAYE_CONFIG.address}</span>
            </p>
            <div className="df-enter-delay-2 flex flex-wrap gap-2.5 pt-1">
              <div className="inline-flex items-center gap-2 text-xs font-semibold px-3.5 py-2.5 rounded-md bg-[#E6F2F1] text-[#1F6E6A] border border-[#1F6E6A]/20">
                <QrCode aria-hidden="true" className="w-4 h-4 shrink-0" />
                <span>Scan your table QR code to order at your table</span>
              </div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold px-3.5 py-2.5 rounded-md bg-[#FAF8F5] text-[#B8332A] border border-[#DFD8CC]">
                <Sparkles aria-hidden="true" className="w-4 h-4 shrink-0" />
                <span>{SHIIVAAYE_CONFIG.celebrationsNote}</span>
              </div>
            </div>
          </div>

          <div className="md:col-span-6 df-enter-delay-1">
            <div className="relative">
              <div className="df-photo-frame aspect-[4/3] rounded-md border border-[#DFD8CC] bg-stone-100">
                <img
                  src={storefrontImg}
                  alt="Shiivaaye Snack Hub cafe storefront in Mansarovar, Jaipur"
                  width={640}
                  height={480}
                  fetchPriority="high"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="hidden sm:block df-photo-frame absolute -bottom-4 -left-4 w-36 h-28 rounded-md border-2 border-white shadow-md bg-stone-100">
                <img
                  src={interiorImg}
                  alt="Shiivaaye Snack Hub indoor seating booth"
                  width={144}
                  height={112}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Sticky Course Jump & Search Bar */}
      <nav
        aria-label="Menu categories"
        className="sticky top-0 z-20 border-b border-[#DFD8CC] bg-[#FAF8F5]/95 backdrop-blur-xs"
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-5 overflow-x-auto no-scrollbar flex-1 py-1">
            {data.categories.map((cat: any) => (
              <a
                key={cat.id}
                href={`#course-${cat.id}`}
                className="df-link text-xs font-semibold text-stone-700 hover:text-[#1F6E6A] whitespace-nowrap py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E6A] rounded-xs"
              >
                {cat.name}
              </a>
            ))}
          </div>
          <label htmlFor="storefront-search" className="sr-only">
            Search menu
          </label>
          <input
            id="storefront-search"
            type="search"
            autoComplete="off"
            placeholder="Search menu…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-52 bg-white px-3 py-1.5 rounded-md border border-[#DFD8CC] text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E6A]"
          />
        </div>
      </nav>

      {/* Complete Cafe Menu */}
      <main id="main-content" className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-10">
        {filteredCategories.length === 0 ? (
          <div className="bg-white border border-[#DFD8CC] rounded-lg p-8 text-center text-sm text-stone-600">
            No menu items match "{search}".
          </div>
        ) : (
          filteredCategories.map((cat: any) => (
            <section key={cat.id} id={`course-${cat.id}`} className="scroll-mt-24 space-y-3">
              <div className="flex items-baseline justify-between border-b-2 border-[#1F6E6A] pb-2">
                <div>
                  <h2 className="font-editorial text-xl sm:text-2xl font-bold text-[#1F2421]">{cat.name}</h2>
                  {cat.description && <p className="text-xs text-stone-500 mt-0.5">{cat.description}</p>}
                </div>
                <span className="text-xs text-stone-500 shrink-0">
                  {cat.items.length} {cat.items.length === 1 ? 'item' : 'items'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 divide-y divide-[#DFD8CC] md:divide-y-0">
                {cat.items.map((item: any) => (
                  <article
                    key={item.id}
                    className={`py-3.5 md:border-b md:border-[#DFD8CC] flex gap-3.5 items-start ${
                      !item.isAvailable ? 'opacity-55' : ''
                    }`}
                  >
                    {item.imageUrl && (
                      <div className="df-photo-frame w-20 h-20 rounded-md shrink-0 bg-stone-100 border border-[#DFD8CC]">
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          width={80}
                          height={80}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="font-semibold text-stone-900 text-sm leading-snug">{item.name}</h3>
                        <span className="font-bold text-sm text-[#1F6E6A] tabular-nums shrink-0">
                          ₹{item.price}
                        </span>
                      </div>
                      {item.description && (
                        <p className="text-xs text-stone-600 mt-0.5 leading-relaxed">{item.description}</p>
                      )}
                      <div className="flex items-center justify-between gap-2 mt-2">
                        <div className="flex items-center gap-3">
                          <DietaryBadge dietary={item.dietary} />
                          <span className="text-[11px] text-stone-500">~{item.prepTimeMin} min</span>
                        </div>
                        {!item.isAvailable && (
                          <span className="text-[11px] font-semibold text-[#B8332A]">Unavailable</span>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))
        )}
      </main>

      <footer className="border-t border-[#DFD8CC] bg-white py-6 px-4 sm:px-6 text-center text-xs text-stone-500 space-y-1.5">
        <div className="font-semibold text-stone-800">
          {SHIIVAAYE_CONFIG.name} · {SHIIVAAYE_CONFIG.location}
        </div>
        <div>{SHIIVAAYE_CONFIG.imageDisclosure}</div>
        <div>
          <a href="/login" className="text-stone-500 hover:text-stone-800 underline underline-offset-2">
            Staff &amp; Owner Login
          </a>
        </div>
      </footer>
    </div>
  );
}
