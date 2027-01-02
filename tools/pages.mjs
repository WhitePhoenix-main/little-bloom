import assert from 'node:assert/strict'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { licenses } from './notices.mjs'

// Check the production entry as served from a repository subdirectory.
export async function verifyPages(dir = 'dist/pages/') {
  const index = await readFile(dir + 'index.html', 'utf8')
  const base = new URL('https://example.org/little-bloom/')
  const assets = new Set()
  for (const [, path] of index.matchAll(/\b(?:src|srcset|href)="([^"#]+)"/g)) {
    if (path.startsWith('data:image/')) continue
    const url = new URL(path, base)
    assert.ok(url.href.startsWith(base.href + 'assets/'), 'Invalid Pages URL: ' + path)
    const file = url.pathname.slice(base.pathname.length)
    assert.ok((await stat(dir + file)).isFile(), 'Missing file: ' + file)
    assets.add(file)
  }
  assert.ok(
    [...assets].some((file) => file.endsWith('.js')),
    'No game script',
  )
  assert.ok(
    [...assets].some((file) => file.endsWith('.css')),
    'No stylesheet',
  )
  await writeFile(dir + 'NOTICE.txt', licenses)
  console.log('Pages entry verified with', assets.size, 'assets')
}

if (import.meta.main) await verifyPages()
