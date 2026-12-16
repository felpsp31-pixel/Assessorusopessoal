import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  build: { chunkSizeWarningLimit: 700 },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      workbox: { cleanupOutdatedCaches: true, clientsClaim: true, skipWaiting: true },
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Assessor',
        short_name: 'Assessor',
        description: 'Finanças, metas e demandas num lugar só',
        lang: 'pt-BR',
        theme_color: '#0F1311',
        background_color: '#0F1311',
        display: 'standalone',
        start_url: '/',
        shortcuts: [
          { name: 'Lançar por áudio', short_name: 'Áudio', url: '/lancar?audio=1', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Foto do recibo', short_name: 'Recibo', url: '/lancar?foto=1', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Novo lançamento', short_name: 'Lançar', url: '/lancar', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
        ],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
