import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [react()],
  base: '/',
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  optimizeDeps: {
    include: ['lucide-react']
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      output: {
        // Every lazy-loaded page still pulls in the same handful of big
        // libraries (react/react-dom, supabase-js, framer-motion), so
        // without this Rollup hoists them all into the one shared entry
        // chunk every page loads up front. Splitting them into their own
        // vendor chunk means they're fetched once and cached across
        // navigations instead of bundled into app code that changes far
        // more often.
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-supabase': ['@supabase/supabase-js'],
          'vendor-motion': ['framer-motion'],
        },
      },
    },
  }
})