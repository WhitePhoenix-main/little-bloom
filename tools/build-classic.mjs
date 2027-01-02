import { rename } from 'node:fs/promises'
import { build } from 'vite'
import { classicData, classicDist, classicEntry } from '../tests/legacy-server.mjs'
import { verifyPages } from './pages.mjs'
import { buildPortals } from './portals.mjs'
import { buildStandalone } from './standalone.mjs'

// Dedicated classic artifacts keep the release build and its archives intact.
const pages = classicDist + '/pages/'
await build({
  build: { outDir: pages, rolldownOptions: { input: classicEntry } },
  plugins: [classicData()],
})
await rename(pages + classicEntry, pages + 'index.html')
await verifyPages(pages)
await buildStandalone({ entry: classicEntry, outDir: classicDist, plugins: [classicData()] })
await buildPortals(classicDist)
