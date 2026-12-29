/** @type {import('next').NextConfig} */
const basePath = process.env.NOSTR_POST_BASE_PATH ?? '';

const nextConfig = {
  reactStrictMode: true,
  output: 'export',
  basePath,
  assetPrefix: basePath || undefined,
  // Sync's database loads SQLite's wasm from the main CDN where this site's copy doesn't load
  // (an nsite whose servers refuse .wasm files, #504)
  turbopack: {
    rules: { 'Sqlite.js': { loaders: [require.resolve('@stufftr/local/build/loader')] } },
  },
  // nsites (previews, main): fewer, larger files, as relays refuse a site with too many (#845)
  ...(process.env.NSITE_PACKED && {
    experimental: {
      turbopackChunking: {
        maxChunkCountPerGroup: 4,
        minChunkSize: 200_000,
        requestCost: 1_000_000,
        maxMergeChunkSize: 2_000_000,
      },
    },
  }),
  images: {
    unoptimized: true,
  },
};

module.exports = nextConfig;