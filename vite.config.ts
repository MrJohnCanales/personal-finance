import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'
import { isPublicSupabaseKey } from './src/lib/supabase-key.ts'
import { isLocalSupabaseUrl, parseSupabaseUrl } from './src/lib/supabase-url.ts'
import {
  cloudflareHeaders,
  productionHeaders,
} from './scripts/production-headers.ts'

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const allowedVariables = [
    'VITE_SUPABASE_URL',
    'VITE_SUPABASE_PUBLISHABLE_KEY',
  ]
  if (Object.keys(env).some((name) => !allowedVariables.includes(name))) {
    throw new Error(
      'Only public Supabase configuration may use the VITE_ prefix.',
    )
  }
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
  const url = parseSupabaseUrl(env.VITE_SUPABASE_URL)
  if (key && !isPublicSupabaseKey(key)) {
    throw new Error(
      'VITE_SUPABASE_PUBLISHABLE_KEY must contain a publishable or legacy anon key.',
    )
  }
  if (env.VITE_SUPABASE_URL && !url) {
    throw new Error('VITE_SUPABASE_URL must be a valid Supabase origin.')
  }
  const hosted = mode === 'production-hosted' || process.env.CF_PAGES === '1'
  if (
    command === 'build' &&
    hosted &&
    (!url || url.protocol !== 'https:' || isLocalSupabaseUrl(url) || !key)
  ) {
    throw new Error(
      'Hosted builds require an HTTPS Supabase origin and a public API key.',
    )
  }
  const headers = productionHeaders(url?.origin)
  return {
    preview: { headers },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'cloudflare-security-headers',
        apply: 'build',
        generateBundle() {
          this.emitFile({
            type: 'asset',
            fileName: '_headers',
            source: cloudflareHeaders(headers),
          })
        },
      },
      VitePWA({
        registerType: 'prompt',
        injectRegister: 'script-defer',
        includeManifestIcons: false,
        manifest: {
          id: '/',
          name: 'Personal Finance',
          short_name: 'Finance',
          lang: 'en',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          background_color: '#ffffff',
          theme_color: '#166b58',
          icons: [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
            {
              src: '/icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['assets/*.{js,css}', 'favicon.svg', 'icon-*.png'],
          navigateFallback: null,
          runtimeCaching: [],
          ignoreURLParametersMatching: [],
          cleanupOutdatedCaches: true,
        },
      }),
    ],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    test: { environment: 'jsdom', setupFiles: ['./src/tests/setup.ts'] },
  }
})
