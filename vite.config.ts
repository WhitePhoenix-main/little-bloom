import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  // Keep the default development origin stable for local saves.
  server: { host: '127.0.0.1', port: 5174 },
  build: {
    assetsInlineLimit: 30000,
    // One entry, including Three.js, for the offline double-click edition.
    rolldownOptions: { output: { codeSplitting: false } },
    // Both locations and the renderer ship together, including in file:// builds.
    chunkSizeWarningLimit: 720,
  },
})
