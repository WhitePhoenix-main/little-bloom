import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import balance from './BALANCE.json' with { type: 'json' }

export default defineConfig({
  base: './',
  // The splash needs its styles and initial value even before the game module arrives.
  plugins: [
    {
      name: 'forest-client-data',
      enforce: 'pre',
      apply: 'build',
      transform(code, id) {
        if (!id.endsWith('/BALANCE.json')) return
        const data = JSON.parse(code)
        for (const level of data.campaign.forest.levels) {
          delete level.focus
          delete level.tactic
          delete level.acceptance
        }
        return JSON.stringify(data)
      },
    },
    {
      name: 'loading-screen',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          const { loading } = balance
          const times = {
            'sway-time': loading.swayMs,
            'glint-time': loading.glintMs,
            'frame-limit': loading.maxFrameMs,
            'bear-blink': loading.bearBlinkMs,
            'bear-delay': loading.bearBlinkDelayMs,
            'bear-rock': loading.bearRockMs,
            'bear-breath': loading.bearBreathMs,
            'bouquet-lag': loading.bouquetLagMs,
            'flower-lag': loading.flowerLagMs,
            'ribbon-wave': loading.ribbonWaveMs,
            'ribbon-lag': loading.ribbonLagMs,
            'bunny-blink': loading.bunnyBlinkMs,
            'bunny-delay': loading.bunnyBlinkDelayMs,
            'bunny-rock': loading.bunnyRockMs,
            'bunny-ear': loading.bunnyEarMs,
            'drift-time': loading.driftMs,
          }
          return html
            .replace(
              /\/\* (rotate\.css|loading(?:-drift)?\.css|loading-motion\.js|lb10\/launch\.(?:css|js)) \*\//g,
              (_, file) => readFileSync(new URL('./src/' + file, import.meta.url), 'utf8'),
            )
            .replace(/<!-- ((?:loading-[a-z]+|rotate)\.svg) -->/g, (_, file) =>
              readFileSync(new URL('./src/art/' + file, import.meta.url), 'utf8'),
            )
            .replace('__ROTATE_MS__', String(loading.rotateMs))
            .replaceAll('__LOADING_START__', String(loading.start))
            .replace(
              '__LOADING_TIMES__',
              [
                `--rock-angle: ${loading.bearRockDeg}deg`,
                `--breath-height: ${loading.bearBreathPx}`,
                `--bouquet-angle: ${loading.bouquetRockDeg}deg`,
                `--tulip-sway: ${loading.tulipSwayDeg}deg`,
                `--lavender-sway: ${loading.lavenderSwayDeg}deg`,
                `--daisy-sway: ${loading.daisySwayDeg}deg`,
                `--ribbon-lift: ${loading.ribbonLiftPx}`,
                `--ribbon-swing: ${loading.ribbonSwingPx}`,
                `--bunny-angle: ${loading.bunnyRockDeg}deg`,
                `--ear-angle: ${loading.bunnyEarDeg}deg`,
                ...Object.entries(times).map(([key, ms]) => `--${key}: ${ms}ms`),
              ].join('; '),
            )
        },
      },
    },
  ],
  // Keep the default development origin stable for local saves.
  server: { host: '127.0.0.1', port: 5174 },
  build: {
    // Keep the renderer cacheable across game updates. The portable build
    // packs its own copy of the renderer and images in a single HTML file.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /[\\/]node_modules[\\/]three[\\/]/ },
            // Tuning the game need not evict the terrain renderer or UI.
            { name: 'balance', test: /[\\/]BALANCE\.json$/ },
            // These fixed rules validate older local saves. Cache them
            // independently from both the live game and its balance data.
            { name: 'archive', test: /[\\/]lb10[\\/]legacy-(?:early-|pilot\.json)/ },
          ],
        },
      },
    },
    chunkSizeWarningLimit: 720,
  },
})
