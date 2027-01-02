import { actionKey } from './bouquet'
import { candidates, epsilon, settings } from './counter-orders'
import type { Active, Bucket, Plan, Run } from './order'

export const intervals = (plan: Plan) => [
  settings.beeEvery[plan.helpers[0] - 1] ?? 0,
  settings.millEvery[plan.helpers[1] - 1] ?? 0,
  settings.atelierEvery[plan.helpers[2] - 1] ?? 0,
]
const effect = (run: Run, id: Active) => run.plan.active === id && run.effectLeft > epsilon
export function activeSeconds(plan: Plan) {
  const i = plan.active === 'bee' ? 0 : plan.active === 'dew' ? 1 : 2
  const level = Math.max(0, plan.helpers[i] - 1)
  return (plan.active === 'dew' ? settings.dewSeconds : settings.activeSeconds)[level]
}
export const canActivate = (run: Run) =>
  run.status === 'playing' &&
  !!run.plan.active &&
  !run.activeUsed &&
  !run.tray.special &&
  (run.plan.active !== 'dew' || run.buckets.some((b) => b.stock < b.capacity))
function charge(run: Run, i: number, count = true) {
  const every = intervals(run.plan)[i]
  if (!every) return false
  if (count && run.charges[i] < every) run.charges[i]++
  return run.charges[i] >= every
}
export function supply(bucket: Bucket, n: number) {
  bucket.stock = Math.min(bucket.capacity, bucket.stock + n)
  // Top-ups never restart the first partially grown stem.
  if (bucket.stock === bucket.capacity) bucket.left = 0
}
export function mill(run: Run, sale: boolean) {
  if (!charge(run, 1, sale) || run.buckets.every((b) => b.stock === b.capacity)) return
  for (const bucket of run.buckets) supply(bucket, 1)
  run.charges[1] = 0
}
export const refillRate = (run: Run) =>
  1 + ((run.plan.refillBonus ?? 0) + (effect(run, 'dew') ? settings.dewPercent : 0)) / 100
export function refill(run: Run, seconds: number) {
  const progress = seconds * refillRate(run)
  for (const bucket of run.buckets) {
    if (bucket.stock === bucket.capacity) continue
    bucket.left -= progress
    while (bucket.left <= epsilon && bucket.stock < bucket.capacity) {
      bucket.left += bucket.seconds
      supply(bucket, 1)
    }
  }
}

function autoFinish(run: Run, afterPaper: boolean) {
  const t = run.tray
  if (t.special || !t.paper || t.job || t.ribbon) return
  const magic = effect(run, 'magic')
  if (!magic && !charge(run, 2, afterPaper)) return
  const options = candidates(run)
  const first = options[0]?.bouquet
  if (!first || !options.every((o) => actionKey(o.bouquet) === actionKey(first))) return
  t.ribbon = first.ribbon
  t.charm = first.charm
  if (!magic) run.charges[2] = 0
}
export function finishJob(run: Run) {
  const t = run.tray
  const task = t.job
  t.job = null
  t.left = t.duration = 0
  if (task === 'paper') autoFinish(run, true)
}
export function beginJob(run: Run, task: 'paper' | 'ribbon') {
  const t = run.tray
  const paper = task === 'paper'
  let duration =
    (paper ? run.plan.paperSeconds : run.plan.bowSeconds) / (1 + (run.plan.speedBonus ?? 0) / 100)
  if (paper && !t.special) {
    if (effect(run, 'bee')) duration = 0
    else if (charge(run, 0)) {
      duration = Math.min(duration, settings.beeSeconds)
      run.charges[0] = 0
    }
  }
  t.job = task
  t.left = t.duration = duration
  if (t.left <= epsilon) finishJob(run)
}
export function activate(run: Run) {
  if (!canActivate(run)) return false
  run.activeUsed = true
  run.effectLeft = activeSeconds(run.plan)
  if (run.plan.active === 'dew') for (const b of run.buckets) supply(b, b.capacity)
  if (run.plan.active === 'bee' && run.tray.job === 'paper') finishJob(run)
  if (run.plan.active === 'magic') autoFinish(run, false)
  return true
}
