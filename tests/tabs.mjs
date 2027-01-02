import { createServer } from './legacy-server.mjs'
import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import balance from '../BALANCE.json' with { type: 'json' }
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

// This test intentionally uses a separate Chrome instance without Playwright's
// automatic focus emulation. The game gets native visibilitychange events.
const test = `<!doctype html>
<iframe src="/?qa" width="1024" height="768"></iframe>
<script>
window.onerror=(msg)=>fetch('/trace?'+encodeURIComponent(msg))
document.querySelector('iframe').onload=async function(){
  const {game,profile,advance}=this.contentWindow.qa
  const states=[]
  game.plant(0)
  for(let i=0;i<60 && game.bear.phase!=='give';++i) advance(.2)
  const before=game.time
  const phase=game.bear.phase
  const page=this.contentDocument
  page.addEventListener('visibilitychange',()=>{
    advance(0)
    states.push([page.visibilityState,game.paused])
    if(page.hidden){
      advance(10)
    }else{
      const elapsed=game.time-before, frozenCoins=game.coins, frozenStock=profile.shift.state.stock[0]
      advance(4)
      const stock=profile.shift.state.stock[0]
      fetch('/tab-result',{method:'POST',body:JSON.stringify({states,phase,elapsed,frozenCoins,frozenStock,stock,coins:game.coins})})
    }
  })
  fetch('/trace?'+phase+'-'+page.visibilityState)
  window.open('/cover','_blank')
}
</script>`
const { promise, resolve, reject } = Promise.withResolvers()
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, open: false },
  plugins: [
    {
      name: 'native-tabs',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url.startsWith('/trace') || req.url === '/cover' || req.url === '/tabs')
            console.log(req.url)
          if (req.url === '/tab-result') {
            let data = ''
            req.on('data', (chunk) => (data += chunk))
            req.on('end', () => {
              res.end('ok')
              resolve(JSON.parse(data))
            })
          } else if (req.url === '/tabs' || req.url === '/cover') {
            res.setHeader('Content-Type', 'text/html')
            res.end(
              req.url === '/tabs'
                ? test
                : '<!doctype html><script>setTimeout(()=>window.close(),950)</script>',
            )
          } else next()
        })
      },
    },
  ],
})
await server.listen()
const dir = await mkdtemp(join(tmpdir(), 'bloom-test-'))
const chrome =
  process.env.CHROME_PATH || join(process.env.ProgramFiles || '', 'Google/Chrome/Application/chrome.exe')
const child = spawn(
  chrome,
  [
    '--user-data-dir=' + dir,
    '--no-first-run',
    '--disable-popup-blocking',
    '--no-default-browser-check',
    '--disable-extensions',
    '--headless',
    'http://127.0.0.1:' + server.httpServer.address().port + '/tabs',
  ],
  { windowsHide: true, stdio: 'inherit' },
)
child.on('error', reject)
child.on('close', (code) => reject(new Error('Chrome closed ' + code)))
const timeout = setTimeout(() => reject(new Error('Native tab test timed out')), 17000)
try {
  const result = await promise
  console.log(result)
  assert.deepEqual(result, {
    states: [
      ['hidden', true],
      ['visible', false],
    ],
    phase: 'give',
    elapsed: 0,
    frozenCoins: 0,
    frozenStock: balance.shifts.stemsAtHarvest,
    stock: balance.shifts.stemsAtHarvest,
    coins: 0,
  })
} finally {
  clearTimeout(timeout)
  child.kill()
  await server.close()
  if (dir.startsWith(join(tmpdir(), 'bloom-test-')))
    await rm(dir, { recursive: true, force: true, maxRetries: 6 })
}
