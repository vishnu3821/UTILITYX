import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: [
    'sharp',
    'pdfjs-dist',
    '@napi-rs/canvas',
    'exceljs',
    'mammoth',
    'pptxgenjs',
    'docx',
    'terser',
    'clean-css',
    'pdf-lib',
  ],
  experimental: {
    serverActions: { bodySizeLimit: '25mb' },
  },
  outputFileTracingIncludes: {
    '/api/**/*': [
      './node_modules/pdfjs-dist/legacy/build/**/*',
      './node_modules/pdfjs-dist/standard_fonts/**/*',
    ],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=()' },
        ],
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ];
  },
};

export default nextConfig;
