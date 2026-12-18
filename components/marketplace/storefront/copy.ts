// Track 3c storefront: fixed copy in one place for the copy-rule test.

export const STOREFRONT_COPY = {
  crumbs: 'Breadcrumb',
  shop: 'Shop',
  share: 'Share',
  shareShop: (name: string) => `Share ${name}`,
  copied: 'Link Copied',
  copyFailed: 'Copy the link from the address bar.',
  products: 'Products',
  services: 'Services',
  sortBy: 'Sort By',
  about: 'About This Shop',
  policies: 'Shop Policies',
  awayTitle: 'This Shop Is Away Right Now',
  awayFrom: (name: string) => `A Note From ${name}`,
  awayChip: 'Away Right Now',
  awayBuy: 'Buying opens when they’re back.',
  emptyTitle: 'Nothing for Sale Yet',
  emptyBody: (name: string) => `${name} hasn’t added products or services yet. Check back soon.`,
  back: 'Back to Shop',
} as const
