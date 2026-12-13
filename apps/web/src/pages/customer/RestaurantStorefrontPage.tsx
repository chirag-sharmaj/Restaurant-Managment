import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { MapPin, Phone, QrCode, AlertTriangle } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { applyDocumentBranding, resolveTheme } from '../../lib/branding';
import { DietaryBadge } from '../../components/DietaryBadge';

export function RestaurantStorefrontPage() {
  const { slug } = useParams<{ slug: string }>();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    apiFetch<any>(`/api/sessions/storefront/${slug}`)
      .then((res) => {
        setData(res);
        applyDocumentBranding(res.tenant, res.outlet.name);
      })
      .catch((err) => setError(err.message || 'Restaurant storefront not found'))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] p-6">
        <div className="max-w-5xl mx-auto space-y-6 animate-pulse">
          <div className="h-64 bg-[#EFE8DC] rounded-lg" />
          <div className="h-64 bg-[#EFE8DC] rounded-lg" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E4DDD1] rounded-lg p-8 max-w-md text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-amber-800 mx-auto" />
          <h1 className="font-editorial text-xl font-semibold text-stone-900">Storefront unavailable</h1>
          <p className="text-sm text-stone-600">{error}</p>
        </div>
      </div>
    );
  }

  const theme = resolveTheme(data.tenant);
  const photoItems = data.categories.flatMap((c: any) => c.items).filter((i: any) => i.imageUrl);
  const heroMain = photoItems[2] || photoItems[0];
  const heroSecondary = photoItems[0] !== heroMain ? photoItems[0] : photoItems[1];

  return (
    <div className="min-h-screen text-stone-900" style={{ backgroundColor: theme.surface }}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-md focus:bg-stone-900 focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to menu
      </a>
      {/* Editorial Hospitality Header */}
      <header className="border-b border-[#E4DDD1]" style={{ backgroundColor: theme.surface }}>
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {theme.logoUrl && (
              <img
                src={theme.logoUrl}
                alt={theme.name}
                className="w-10 h-10 rounded-md object-cover border border-[#E4DDD1]"
              />
            )}
            <div>
              <h1
                className="font-editorial text-xl sm:text-2xl font-semibold tracking-tight"
                style={{ color: theme.primary }}
              >
                {theme.name}
              </h1>
              <p className="text-xs text-stone-600">{data.outlet.name}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-stone-600">
            <span className="inline-flex items-center gap-1.5">
              <MapPin aria-hidden="true" className="w-3.5 h-3.5 text-stone-500" />
              {data.outlet.address}
            </span>
            {data.outlet.phone && (
              <span className="inline-flex items-center gap-1.5">
                <Phone aria-hidden="true" className="w-3.5 h-3.5 text-stone-500" />
                {data.outlet.phone}
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Asymmetric Photo-Led Opening (Orchestrated Entrance) */}
      <section className="border-b border-[#E4DDD1] bg-white/75">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-6 space-y-4">
            <h2 className="df-enter font-editorial text-3xl sm:text-4xl font-semibold text-stone-900 leading-[1.12] max-w-md">
              {theme.tagline}
            </h2>
            <p className="df-enter-delay-1 text-sm sm:text-base text-stone-600 leading-relaxed max-w-prose">
              Explore today's kitchen menu below. When seated, scan the QR code on your table to open your table session and order directly.
            </p>
            <div className="df-enter-delay-2 pt-1 inline-flex items-center gap-2.5 text-xs font-semibold px-4 py-2.5 rounded-md border border-[#D8CFC0] bg-[#FAF7F2] text-stone-900">
              <QrCode aria-hidden="true" className="w-4 h-4 shrink-0" style={{ color: theme.accent }} />
              <span>Scan your table QR code to begin ordering</span>
            </div>
          </div>

          {heroMain?.imageUrl && (
            <div className="md:col-span-6 df-enter-delay-1">
              <div className="relative">
                <div className="df-photo-frame aspect-[4/3] rounded-md border border-[#E4DDD1] bg-stone-100">
                  <img
                    src={heroMain.imageUrl}
                    alt={heroMain.name}
                    width={640}
                    height={480}
                    fetchPriority="high"
                    className="w-full h-full object-cover"
                  />
                </div>
                {heroSecondary?.imageUrl && (
                  <div className="hidden sm:block df-photo-frame absolute -bottom-4 -left-4 w-32 h-24 rounded-md border-2 border-[#FAF7F2] shadow-md bg-stone-100">
                    <img
                      src={heroSecondary.imageUrl}
                      alt={heroSecondary.name}
                      width={128}
                      height={96}
                      loading="eager"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Sticky Course Jump Bar */}
      <nav
        aria-label="Menu courses"
        className="sticky top-0 z-20 border-b border-[#E4DDD1] bg-[#FAF7F2]/95 backdrop-blur-xs"
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex items-center gap-6 overflow-x-auto no-scrollbar py-3">
          {data.categories.map((cat: any) => (
            <a
              key={cat.id}
              href={`#course-${cat.id}`}
              className="df-link text-xs sm:text-sm font-semibold text-stone-700 hover:text-stone-950 whitespace-nowrap py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-800 rounded-xs"
            >
              {cat.name}
            </a>
          ))}
        </div>
      </nav>

      {/* Editorial Printed Menu Courses */}
      <main id="main-content" className="max-w-5xl mx-auto px-4 sm:px-6 py-9 space-y-12">
        {data.categories.map((cat: any) => {
          const [leadItem, ...restItems] = cat.items;
          return (
            <section key={cat.id} id={`course-${cat.id}`} className="scroll-mt-16 space-y-5">
              <div
                className="flex items-baseline justify-between border-b-2 pb-2"
                style={{ borderColor: theme.primary }}
              >
                <h2 className="font-editorial text-2xl sm:text-[26px] font-semibold text-stone-900">
                  {cat.name}
                </h2>
                <span className="text-xs text-stone-500">
                  {cat.items.length} {cat.items.length === 1 ? 'dish' : 'dishes'}
                </span>
              </div>

              {leadItem && (
                <article
                  className={`grid grid-cols-1 md:grid-cols-12 gap-5 pb-5 border-b border-[#E4DDD1] items-center ${
                    !leadItem.isAvailable ? 'opacity-55' : ''
                  }`}
                >
                  {leadItem.imageUrl && (
                    <div className="md:col-span-5 df-photo-frame aspect-[16/10] rounded-md border border-[#E4DDD1] bg-stone-100">
                      <img
                        src={leadItem.imageUrl}
                        alt={leadItem.name}
                        width={480}
                        height={300}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className={leadItem.imageUrl ? 'md:col-span-7 space-y-2' : 'md:col-span-12 space-y-2'}>
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="font-editorial text-lg sm:text-xl font-semibold text-stone-900">
                        {leadItem.name}
                      </h3>
                      <span className="font-semibold text-base text-stone-900 tabular-nums shrink-0">
                        ₹{leadItem.price}
                      </span>
                    </div>
                    {leadItem.description && (
                      <p className="text-sm text-stone-600 leading-relaxed max-w-prose">{leadItem.description}</p>
                    )}
                    <div className="flex items-center justify-between pt-1">
                      <div className="flex items-center gap-3">
                        <DietaryBadge dietary={leadItem.dietary} />
                        <span className="text-xs text-stone-500">~{leadItem.prepTimeMin} min</span>
                      </div>
                      {!leadItem.isAvailable && (
                        <span className="text-xs font-semibold text-rose-700">Sold out</span>
                      )}
                    </div>
                  </div>
                </article>
              )}

              {restItems.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 divide-y divide-[#E4DDD1] md:divide-y-0">
                  {restItems.map((item: any) => (
                    <article
                      key={item.id}
                      className={`py-4 md:border-b md:border-[#E4DDD1] flex gap-4 items-start ${
                        !item.isAvailable ? 'opacity-55' : ''
                      }`}
                    >
                      {item.imageUrl && (
                        <div className="df-photo-frame w-20 h-20 sm:w-24 sm:h-24 rounded-md shrink-0 bg-stone-100 border border-[#E4DDD1]">
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            width={96}
                            height={96}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="font-editorial font-semibold text-stone-900 text-base leading-snug">
                            {item.name}
                          </h3>
                          <span className="font-semibold text-sm text-stone-900 tabular-nums shrink-0">
                            ₹{item.price}
                          </span>
                        </div>
                        {item.description && (
                          <p className="text-xs text-stone-600 mt-1 leading-relaxed line-clamp-2">
                            {item.description}
                          </p>
                        )}
                        <div className="flex items-center justify-between gap-2 mt-2">
                          <div className="flex items-center gap-3">
                            <DietaryBadge dietary={item.dietary} />
                            <span className="text-[11px] text-stone-500">~{item.prepTimeMin} min</span>
                          </div>
                          {!item.isAvailable && (
                            <span className="text-[11px] font-semibold text-rose-700">Sold out</span>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </main>
    </div>
  );
}
