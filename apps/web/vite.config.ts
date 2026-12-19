import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const cdnBase = (process.env.VITE_CDN_URL || '').replace(/\/$/, '');

/**
 * Rewrites absolute `/art/...` and `/sfx/...` references to a CloudFront CDN
 * origin at build time when `VITE_CDN_URL` is configured (no-op in dev/E2E).
 */
function cdnAssetPrefix(): Plugin {
  return {
    name: 'meepletable-cdn-prefix',
    enforce: 'pre',
    transform(code, id) {
      if (!cdnBase) return null;
      if (id.includes('node_modules')) return null;
      if (!/\.(ts|tsx|js|jsx|css|html)$/.test(id)) return null;
      const next = code.replace(/(["'`(])\/(art|sfx)\//g, `$1${cdnBase}/$2/`);
      return next === code ? null : next;
    },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        if (!cdnBase) return html;
        // Keep PWA manifest & icon same-origin (proxied by Caddy from CloudFront)
        return html
          .replace(`href="${cdnBase}/manifest.json"`, 'href="/manifest.json"')
          .replace(`href="${cdnBase}/icon.svg"`, 'href="/icon.svg"');
      },
    },
  };
}

export default defineConfig({
  base: cdnBase ? `${cdnBase}/` : '/',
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
