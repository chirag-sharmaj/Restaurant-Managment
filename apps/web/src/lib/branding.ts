export interface TenantBranding {
  id?: string;
  name: string;
  slug?: string;
  tagline?: string | null;
  brandColor?: string | null;
  accentColor?: string | null;
  surfaceColor?: string | null;
  fontHeading?: string | null;
  logoUrl?: string | null;
  faviconUrl?: string | null;
}

export function resolveTheme(tenant?: TenantBranding | null) {
  return {
    name: tenant?.name || 'Restaurant Menu',
    tagline: tenant?.tagline || 'Freshly prepared to order',
    primary: tenant?.brandColor || '#2D4230',
    accent: tenant?.accentColor || '#B85035',
    surface: tenant?.surfaceColor || '#FAF7F2',
    logoUrl: tenant?.logoUrl || null,
    faviconUrl: tenant?.faviconUrl || tenant?.logoUrl || null,
  };
}

export function applyDocumentBranding(tenant?: TenantBranding | null, subtitle?: string) {
  if (!tenant) return;
  document.title = subtitle ? `${tenant.name} — ${subtitle}` : tenant.name;

  const iconHref = tenant.faviconUrl || tenant.logoUrl;
  if (iconHref) {
    let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = iconHref;
  }
}
