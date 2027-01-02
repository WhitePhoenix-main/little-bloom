// Pure planning tests. No browser, profile writes or campaign playthrough.
import test from 'node:test'
import assert from 'node:assert/strict'
import { capturePlan, qaCommands } from '../tools/lb10-gallery.mjs'
import { sources } from '../tools/lb10-gallery-data.mjs'

const routes = [
  {
    key: 'growth',
    marker: 'proof-after-reload.png',
    summary: { shifts: 144, known: 117, harmonies: 23, photo: true },
    log: { sessions: [{ stopped: 'end' }] },
    partial: { shifts: 64, known: 46, harmonies: 0, photo: false },
  },
  {
    key: 'free',
    marker: 'rank-after-replay.png',
    summary: { rank: 10, reputation: 1600 },
    log: { source: 'journey', sessions: [{ finished: 'end' }], replays: [{ id: 'L01-S1' }] },
    partial: { rank: 3, reputation: 149 },
  },
]
const files = (data) => ({
  has: (file) => Object.hasOwn(data, file),
  json: async (file) => {
    assert.ok(Object.hasOwn(data, file), 'Missing fixture ' + file)
    return structuredClone(data[file])
  },
})
test('new capture sequence keeps the developer manifest order', async () => {
  const plan = await capturePlan(false, files({}))
  assert.deepEqual(
    plan.map((item) => item.command),
    qaCommands,
  )
  assert.ok(plan.every((item) => !item.args.includes('--resume')))
})
for (const { key, marker, summary, log, partial } of routes) {
  const [, command, dir] = sources[key]
  const prefix = 'qa/lb10/' + dir + '/'
  const checkpoint = prefix + 'checkpoint.json'
  const report = prefix + 'report.json'
  const end = prefix + marker
  const saved = { [checkpoint]: { log }, [report]: { summary, ...log }, [end]: true }
  const route = async (data) => (await capturePlan(true, files(data))).find((row) => row.command === command)
  const resume = async (data) => {
    const row = await route(data)
    assert.ok(row, 'Interrupted route was skipped')
    assert.equal(row.args.at(-1), '--resume')
    assert.equal(row.args.filter((v) => v === '--resume').length, 1)
  }

  test(command + ' resumes partial reports with or without a leftover photo', async () => {
    const data = { [checkpoint]: { log }, [report]: { summary: partial, ...log } }
    await resume(data)
    await resume({ ...data, [end]: true })
    await resume({ [checkpoint]: { log } })
  })
  test(command + ' requires closing actions, matching logs and the last photo', async () => {
    const missingPhoto = { ...saved }
    delete missingPhoto[end]
    await resume(missingPhoto)
    await resume({ ...saved, [checkpoint]: { log: { ...log, rows: [{ id: 'later' }] } } })
    const unfinished = { ...log, sessions: [{}] }
    await resume({ ...saved, [checkpoint]: { log: unfinished }, [report]: { summary, ...unfinished } })
    if (key === 'free') {
      const noReplay = { ...log, replays: [] }
      await resume({ ...saved, [checkpoint]: { log: noReplay }, [report]: { summary, ...noReplay } })
    }
    assert.equal(await route(saved), undefined)
  })
  test(command + ' protects an existing profile and rejects an orphan report', async () => {
    await assert.rejects(capturePlan(false, files(saved)), /Use --resume/)
    await assert.rejects(route({ [report]: saved[report] }), /Missing .*checkpoint/)
  })
}
