import { readFile, writeFile } from 'node:fs/promises'
import { zipSync, strToU8 } from 'fflate'

export const portalScripts = Object.freeze({
  yandex: '/sdk.js',
  'crazygames-basic': 'https://sdk.crazygames.com/crazygames-sdk-v3.js',
  crazygames: 'https://sdk.crazygames.com/crazygames-sdk-v3.js',
  poki: 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js',
})

export async function buildPortals(outDir = 'dist') {
  const source = await readFile(outDir + '/Little-Bloom.html', 'utf8')
  for (const [target, src] of Object.entries(portalScripts)) {
    const html = source
      .replace('<html lang="ru">', `<html lang="ru" data-portal="${target}">`)
      .replace('</head>', `<script async id="portal-sdk" src="${src}"></script></head>`)
    if (!html.includes('data-portal="' + target + '"') || !html.includes('id="portal-sdk"'))
      throw Error('Missing HTML markers')
    const archive = zipSync({ 'index.html': strToU8(html) }, { level: 9 })
    await writeFile(`${outDir}/Little-Bloom-${target}.zip`, archive)
    console.log(target, archive.length, 'bytes')
  }
}

if (import.meta.main) await buildPortals()
