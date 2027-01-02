import { tr } from '../i18n'
import { epsilon, settings } from './counter-orders'
import type { Plan, Run, Target } from './order'

export function withClock(target: Target, plan: Plan): Target {
  return target.kind === 'time' && plan.prep === 'clock'
    ? { ...target, value: target.value + settings.clockSeconds }
    : target
}

export const wholeSeconds = (seconds: number) => Math.max(0, Math.ceil(seconds - epsilon))
export function clockText(seconds: number): string {
  const ticks = wholeSeconds(seconds)
  return `${Math.floor(ticks / 60)}:${String(ticks % 60).padStart(2, '0')}`
}

export function actualScore(run: Run, kind: Target['kind']): number {
  if (kind === 'time') return wholeSeconds(run.elapsed)
  return kind === 'streak' ? run.score.best : run.score[kind]
}

export function targetMet(target: Target, actual: number): boolean {
  return ['time', 'errors', 'lost'].includes(target.kind) ? actual <= target.value : actual >= target.value
}

export function progressText(target: Target, actual: number): string {
  const { kind, value } = target
  if (kind === 'time') return `${tr('Время', 'Time')} · ${clockText(actual)} / ${clockText(value)}`
  const label = {
    errors: tr('Ошибки', 'Mistakes'),
    lost: tr('Ушли', 'Guests lost'),
    quick: tr('Быстрые выдачи', 'Quick deliveries'),
    streak: tr('Лучшая серия', 'Best streak'),
    served: tr('Букеты', 'Bouquets'),
    sales: tr('Продажи', 'Sales'),
    guests: tr('Обслужено гостей', 'Guests served'),
    charm: tr('С брошью', 'With a charm'),
    shape: tr('Особая форма', 'Special shape'),
  }[kind]
  if (kind === 'errors' || kind === 'lost') {
    if (value === 0 && actual === 0)
      return kind === 'errors' ? tr('Без ошибок', 'No mistakes') : tr('Никто не ушёл', 'No guests lost')
    return `${label} · ${actual} (${tr('лимит', 'limit')} ${value})`
  }
  if (actual > value) return `${label} · ${actual} (${tr('цель', 'goal')} ${value})`
  return `${label} · ${actual} / ${value}`
}
