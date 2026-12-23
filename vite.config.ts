import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  // Packages only some lazy pages use are bundled at startup, so the dev server never re-bundles them mid-session
  // (that left Invitations failing with "504 Outdated Optimize Dep" for qrcode.react).
  optimizeDeps: { include: ['qrcode.react'] },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/markr-favicon-32.png', 'icons/markr-favicon-64.png', 'icons/markr-favicon-180.png', 'og-image.png'],
      manifest: {
        name: 'markr.',
        short_name: 'markr.',
        description: 'Gym management app',
        start_url: '/',
        display: 'standalone',
        orientation: 'portrait',
        // Placeholder values; replace when brand colors are decided (see docs/md/UI.md).
        theme_color: '#000000',
        background_color: '#000000',
        icons: [
          { src: 'icons/markr-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/markr-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/markr-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // App shell only. Supabase API/auth responses are never cached by the service worker.
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/functions\//, /^\/rest\//, /^\/auth\//, /^\/(sitemap\.xml|robots\.txt)$/],
      },
    }),
  ],
})
