// ChatVault v2.0 Payment & Store Configuration
// After creating your $2.99 Lifetime Pro product on https://www.creem.io,
// replace CHECKOUT_URL with your Creem Checkout link and (optional) VERIFY_ENDPOINT
// with your deployed Cloudflare Worker URL (see cloudflare-worker/creem-verify.js).

export const CHATVAULT_CONFIG = {
  version: '2.0.0',
  freeVaultLimit: 10,
  proPriceDisplay: '$2.99',
  // Fallback points to official ChatVault pricing section until you paste your Creem checkout URL
  checkoutUrl: 'https://simple-25csgod.github.io/chatvault-extension/#pricing',
  // Optional Cloudflare Worker endpoint forwarding POST { licenseKey, instanceName } to Creem API
  verifyEndpoint: '',
  websiteUrl: 'https://simple-25csgod.github.io/chatvault-extension/',
  storeUrl: 'https://chromewebstore.google.com/detail/naagipbcnhfdbdhmbdhiejgpfcealkfk',
}
