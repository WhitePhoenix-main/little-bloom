import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { licenses } from './notices.mjs'

const read = (file) => readFile(file, 'utf8')
let html = await read('dist/index.html')
const bundled = async (pattern) => {
  const match = html.match(pattern)
  if (!match) throw new Error('Missing Vite entry ' + pattern)
  return [match[0], await read(join('dist', match[1]))]
}
const [script, js] = await bundled(/<script [^>]*src="([^"]+\.js)"[^>]*><\/script>/)
const [link, css] = await bundled(/<link [^>]*href="([^"]+\.css)"[^>]*>/)
const icon = await readFile('bloom.svg')
const notice = '<!--\n' + licenses.replaceAll('--', '—') + '\n-->'
html = html
  .replace(script, () => '<script type="module">' + js.replaceAll('</script', '<\\/script') + '</script>')
  .replace(link, () => '<style>' + css + '</style>')
  .replace(/href="[^"]+\.svg"/, 'href="data:image/svg+xml;base64,' + icon.toString('base64') + '"')
  .replace('</html>', () => notice + '\n</html>')
await writeFile('dist/Little-Bloom.html', html)
await writeFile('dist/NOTICE.txt', licenses)
console.log('Portable game saved to dist/Little-Bloom.html')
