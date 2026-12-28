import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'
import { isPublicSupabaseKey } from './src/lib/supabase-key.ts'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (key && !isPublicSupabaseKey(key)) {
    throw new Error(
      'VITE_SUPABASE_PUBLISHABLE_KEY must contain a publishable or legacy anon key.',
    )
  }
  return {
    plugins: [
      react(),
      tailwindcss(),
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
