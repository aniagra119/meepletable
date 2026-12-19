import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Rewrites absolute `/art/...` and `/sfx/...` references to a CloudFront CDN
 * origin at build time when `VITE_CDN_URL` is configured (no-op in dev/E2E).
 */
function cdnAssetPrefix(): Plugin {
  const cdn = (process.env.VITE_CDN_URL || '').replace(/\/$/, '');
  return {
    name: 'meepletable-cdn-prefix',
    enforce: 'pre',
    transform(code, id) {
      if (!cdn) return null;
      if (id.includes('node_modules')) return null;
      if (!/\.(ts|tsx|js|jsx|css|html)$/.test(id)) return null;
      const next = code
        .replace(/(["'`(])\/(art|sfx)\//g, `$1${cdn}/$2/`);
      return next === code ? null : next;
    },
  };
}

export default defineConfig({
  plugins: [cdnAssetPrefix(), react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:3001',
        ws: true,
      },
    },
  },
});
