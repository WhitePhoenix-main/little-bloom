// Read-only compatibility audit. Synthetic in-memory storage and repository fixtures.
// Never reads a browser profile or saves into the game.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { bloomSlots, encodeBloom, fileLimit, slots } from '../../src/journal'
import { fresh, restoreBloom, type Bloom } from '../../src/lb10/profile'
import { openBloom, importProfile } from '../../src/lb10/storage'
import { through } from '../../src/lb10/fixtures'
import { memory, stamp, forInvalidProfiles } from '../../tests/lb10-save-cases'
const wanted = new Set(process.argv.slice(2))
const rows: { id: string; journal: string; file: string; details: string }[] = []

function check(id: string, source: () => Bloom, edit: (p: Bloom) => void, then?: (p: Bloom) => unknown) {
  if (wanted.size && !wanted.has(id)) return
  const p = importProfile(encodeBloom(source(), 1, stamp))
  edit(p)
  const text = encodeBloom(p, 2, stamp)
  const state = memory({ [bloomSlots[0]]: text })
  const { journal } = openBloom(state)
  assert.equal(state.getItem(bloomSlots[0]), text)
  let current: Bloom | undefined
  try {
    current = importProfile(text)
  } catch {}
  const details = []
  if (current && then)
    try {
      details.push(String(then(current)))
      restoreBloom(JSON.parse(JSON.stringify(current)))
      details.push('reload OK')
    } catch (e) {
      details.push(String(e))
    }
  rows.push({
    id,
    journal: journal.status,
    file: current ? 'accepted' : 'rejected',
    details: details.join(' · '),
  })
}

forInvalidProfiles(check)
console.table(rows)
if (wanted.size === 0) {
  const fixture = (id: string) => readFileSync('tests/fixtures/lb10/legacy-' + id + '.json', 'utf8').trim()
  const key = 'little-bloom:campaign5:0'
  const candidates = {
    mixed: { [slots[0]]: fixture('forest10-v16'), [key]: fixture('pilot28') },
    singleGoodPilot: { [key]: fixture('pilot28'), 'little-bloom:campaign5:1': '{' },
    oversizedFuture: { [bloomSlots[0]]: JSON.stringify({ version: 18, info: 'x'.repeat(fileLimit) }) },
    sameRevision: {
      [bloomSlots[0]]: encodeBloom(fresh(), 1, stamp),
      [bloomSlots[1]]: encodeBloom(through(10), 1, stamp + 1),
    },
    lastRevision: { [bloomSlots[0]]: encodeBloom(through(10), Number.MAX_SAFE_INTEGER, stamp) },
  }
  for (const [name, data] of Object.entries(candidates)) {
    const state = memory(data)
    const { profile, journal } = openBloom(state)
    const atLoad = journal.status
    profile.coins++
    const saved = journal.save(profile, name === 'oversizedFuture')
    const after = openBloom(state)
    console.log(name, {
      atLoad,
      level: profile.cleared,
      saved,
      after: after.journal.status,
      kept: after.profile.coins === profile.coins,
    })
  }
}
