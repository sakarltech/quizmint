import type { NextConfig } from 'next';
import path from 'node:path';
import { contentSecurityPolicy } from './lib/request-security.mjs';
const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: { cpus: 1 },
  async headers() {
    if (process.env.NODE_ENV !== 'production') return [];
    return [{ source: '/:path*', headers: [
      { key: 'Content-Security-Policy', value: contentSecurityPolicy },
      { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
    ] }];
  },
  webpack(config, { webpack }) {
    // The namecheap commands explicitly select webpack. Replace the Workers
    // scheme before module loading, keeping legacy Vinext builds unchanged.
    config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^cloudflare:workers$/, path.resolve(process.cwd(), 'lib/runtime-namecheap.ts')));
    return config;
  },
};
export default nextConfig;
