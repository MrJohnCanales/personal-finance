import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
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
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    test: { environment: 'jsdom', setupFiles: ['./src/tests/setup.ts'] },
  }
})
