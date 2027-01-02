import { build } from 'vite'
import { licenses } from './notices.mjs'

// A separate HTML entry for file:// and the portals. Let Vite inline the
// very same artwork and fonts without affecting the cacheable web build.
function pack(bundle, entry) {
  const html = bundle[entry].source
  delete bundle[entry]
  const take = (pattern) => {
    const match = html.match(pattern)
    if (!match) throw new Error('Missing portable entry ' + pattern)
    const file = match[1]
    const asset = bundle[file]
    delete bundle[file]
    return [match[0], asset.type === 'chunk' ? asset.code : asset.source]
  }
  const [script, js] = take(/<script [^>]*src="\.\/([^"]+\.js)"[^>]*><\/script>/)
  const [link, css] = take(/<link [^>]*href="\.\/([^"]+\.css)"[^>]*>/)
  const [href, icon] = take(/href="\.\/([^"]+\.svg)"/)
  const extra = Object.keys(bundle)
  if (extra.length) throw new Error('Unpacked files in portable game: ' + extra.join(', '))
  const notice = '<!--\n' + licenses.replaceAll('--', '—') + '\n-->'
  return html
    .replace(script, '')
    .replace(
      '</body>',
      () => '<script type="module">' + js.replaceAll('</script', '<\\/script') + '</script>\n</body>',
    )
    .replace(link, () => '<style>' + css + '</style>')
    .replace(href, 'href="data:image/svg+xml;base64,' + Buffer.from(icon).toString('base64') + '"')
    .replace('</html>', () => notice + '\n</html>')
}

export async function buildStandalone({ entry = 'index.html', outDir = 'dist', plugins = [] } = {}) {
  await build({
    build: {
      outDir,
      emptyOutDir: false,
      assetsInlineLimit: () => true,
      rolldownOptions: { input: entry, output: { codeSplitting: false } },
    },
    plugins: [
      ...plugins,
      {
        name: 'portable-html',
        enforce: 'post',
        generateBundle: {
          order: 'post',
          handler(_, bundle) {
            this.emitFile({ type: 'asset', fileName: 'Little-Bloom.html', source: pack(bundle, entry) })
            this.emitFile({ type: 'asset', fileName: 'NOTICE.txt', source: licenses })
          },
        },
      },
    ],
  })
}

if (import.meta.main) await buildStandalone()
