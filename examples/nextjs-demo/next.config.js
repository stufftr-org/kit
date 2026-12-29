/** @type {import('next').NextConfig} */
const basePath = process.env.NOSTR_POST_BASE_PATH ?? '';

const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['react-demo'], // its page is TypeScript, used from its source
  output: 'export',
  basePath,
  assetPrefix: basePath || undefined,
  env: { NEXT_PUBLIC_BASE_PATH: basePath }, // for the link back to all examples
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
