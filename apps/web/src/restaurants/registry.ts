import { lazy, ComponentType } from 'react';

export interface RestaurantModule {
  StorefrontPage: ComponentType;
  QrPage: ComponentType;
}

const ShiivaayeStorefrontPage = lazy(() =>
  import('./shiivaaye-snack-hub/pages/ShiivaayeStorefrontPage').then((m) => ({
    default: m.ShiivaayeStorefrontPage,
  })),
);

const ShiivaayeQrPage = lazy(() =>
  import('./shiivaaye-snack-hub/pages/ShiivaayeQrPage').then((m) => ({
    default: m.ShiivaayeQrPage,
  })),
);

const GenericStorefrontPage = lazy(() =>
  import('../pages/customer/RestaurantStorefrontPage').then((m) => ({
    default: m.RestaurantStorefrontPage,
  })),
);

const GenericQrPage = lazy(() =>
  import('../pages/customer/CustomerQrPage').then((m) => ({
    default: m.CustomerQrPage,
  })),
);

const RESTAURANT_REGISTRY: Record<string, RestaurantModule> = {
  'shiivaaye-snack-hub': {
    StorefrontPage: ShiivaayeStorefrontPage,
    QrPage: ShiivaayeQrPage,
  },
  'shivaaye-snack-hub': {
    StorefrontPage: ShiivaayeStorefrontPage,
    QrPage: ShiivaayeQrPage,
  },
};

export function resolveRestaurantModule(slug?: string): RestaurantModule {
  if (slug && RESTAURANT_REGISTRY[slug]) {
    return RESTAURANT_REGISTRY[slug];
  }
  return {
    StorefrontPage: GenericStorefrontPage,
    QrPage: GenericQrPage,
  };
}
