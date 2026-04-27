/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  images: { remotePatterns: [{ protocol: 'https', hostname: '**' }] },
  experimental: {
    missingSuspenseWithCSRBailout: false,
  },
};

// Force all routes to be dynamic (no static prerendering)
nextConfig.headers = async () => [];
module.exports = nextConfig;
