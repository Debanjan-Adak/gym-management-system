import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// The pages whose links get shared. Preview crawlers run no JavaScript, so each needs its tags in its own HTML file.
const sharePages: Record<string, [title: string, description: string]> = {
  plans: ['Plans', 'Membership plans and prices.'],
  trainers: ['Trainers', 'Our trainers, their experience and what they teach.'],
  equipment: ['Equipment', 'The equipment on our gym floor.'],
  offers: ['Offers', 'Current offers and how long they are valid.'],
  privacy: ['Privacy policy', 'How your personal data is used.'],
  login: ['Log in', 'Log in to your gym account.'],
  register: ['Join your gym', 'Open the link and fill in your details to join.'],
}

function linkPreviews(): Plugin {
  let site = ''
  const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const swap = (html: string, tag: RegExp, next: string) => {
    if (!tag.test(html)) throw new Error(`link previews: ${tag} not found in index.html`)
    return html.replace(tag, () => next)
  }
  const meta = (html: string, name: string, value: string) =>
    swap(html, new RegExp(`(?<=<meta (?:name|property)="${name}" content=")[^"]*`), escape(value))

  return {
    name: 'link-previews',
    enforce: 'post',
    configResolved({ env }) {
      const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL
      site = (env.VITE_APP_URL || (vercel ? `https://${vercel}` : 'https://markr-taupe.vercel.app')).replace(/\/+$/, '')
    },
    transformIndexHtml: { order: 'pre', handler: (html) => html.replaceAll('%SITE_URL%', escape(site)) },
    generateBundle(_, bundle) {
      const index = bundle['index.html']
      if (index?.type !== 'asset') throw new Error('link previews: index.html not built')
      for (const [page, [name, description]] of Object.entries(sharePages)) {
        const title = `${name} | markr.`
        const register = page === 'register'
        const image = `${site}/${register ? 'og-join' : 'og-image'}.png`
        let html = swap(String(index.source), /<title>[^<]*<\/title>/, `<title>${escape(title)}</title>`)
        for (const tag of ['description', 'og:description', 'twitter:description']) html = meta(html, tag, description)
        for (const tag of ['og:title', 'twitter:title']) html = meta(html, tag, title)
        for (const tag of ['og:image', 'twitter:image']) html = meta(html, tag, image)
        // A register address carries the invite token, so it is never printed, and the page stays out of search.
        html = register
          ? swap(html, /<meta property="og:url"[^>]*>/, '<meta name="robots" content="noindex, nofollow" />')
          : meta(html, 'og:url', `${site}/${page}`)
        this.emitFile({ type: 'asset', fileName: `share/${page}.html`, source: html })
      }
    },
  }
}

export default defineConfig({
  // Marks what each build saves on the device, so the next one drops it (src/lib/offline/saved.ts).
  define: { __BUILD__: JSON.stringify(Date.now().toString(36)) },
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  // Packages only some lazy pages use are bundled at startup, so the dev server never re-bundles them mid-session
  // (that left Invitations failing with "504 Outdated Optimize Dep" for qrcode.react).
  optimizeDeps: { include: ['qrcode.react'] },
  plugins: [
    react(),
    tailwindcss(),
    linkPreviews(),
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
        // The push part of the worker (public/push-sw.js).
        importScripts: ['push-sw.js'],
        // App shell only. Supabase API/auth responses are never cached by the service worker.
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        globIgnores: ['**/node_modules/**/*', 'share/**'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/functions\//, /^\/rest\//, /^\/auth\//, /^\/(sitemap\.xml|robots\.txt)$/],
      },
    }),
  ],
})
