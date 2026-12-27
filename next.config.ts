import type { NextConfig } from 'next';

// Export estático: o Capacitor empacota a pasta out/ dentro do APK.
const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  eslint: { ignoreDuringBuilds: true },
  transpilePackages: ['motion'],
};

export default nextConfig;
