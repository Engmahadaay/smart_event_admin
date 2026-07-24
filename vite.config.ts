import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return

          if (id.includes('recharts') || id.includes('d3-') || id.includes('victory-vendor')) {
            return 'charts'
          }
          if (id.includes('html5-qrcode')) {
            return 'qr-scanner'
          }
          if (id.includes('qrcode.react') || id.includes('/qrcode/')) {
            return 'qr-code'
          }
          if (id.includes('@supabase')) {
            return 'supabase'
          }
          if (id.includes('@tanstack')) {
            return 'query'
          }
          if (
            id.includes('react-dom') ||
            id.includes('react-router') ||
            id.includes('/react/') ||
            id.includes('\\react\\')
          ) {
            return 'react-vendor'
          }
          if (id.includes('lucide-react')) {
            return 'icons'
          }
          if (id.includes('framer-motion')) {
            return 'motion'
          }

          return 'vendor'
        },
      },
    },
  },
})
