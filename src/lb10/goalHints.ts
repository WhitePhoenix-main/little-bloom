import { tr } from '../i18n'
import { config, shapeName, shapes } from './catalog'
import { limitFor } from './counter-orders'
import { withClock } from './goalProgress'
import type { Plan, Target } from './order'

// Accept the original target from plan.goals. The clock applies to the
// optional deadline even when the shift has no hard time limit.
export function goalHint(target: Target, plan: Plan): string {
  switch (target.kind) {
    case 'quick': {
      const percent = Math.round(config.counter.quickFraction * 100)
      return tr(
        `Выдай букет, пока у гостя осталось хотя бы ${percent}% терпения.`,
        `Deliver while the guest has at least ${percent}% patience left.`,
      )
    }
    case 'time': {
      const goal = withClock(target, plan).value
      const limit = limitFor(plan)
      return limit === null
        ? tr(
            `Заверши смену за ${goal} с. Позже тоже можно победить.`,
            `Finish in ${goal} s. You can still win after that.`,
          )
        : tr(
            `Заверши за ${goal} с. На всю смену есть ${limit} с.`,
            `Finish in ${goal} s. The shift lasts up to ${limit} s.`,
          )
    }
    case 'streak':
      return tr(
        'Ошибка или уход гостя прерывает серию. Считается лучшая.',
        'A mistake or a guest leaving breaks the streak. Your best counts.',
      )
    case 'shape': {
      const requested = new Set(plan.guests.flatMap((g) => g.orders.map((o) => o.bouquet.shape)))
      const list = shapes.filter((s) => s !== 'classic' && requested.has(s)).map(shapeName)
      const names = new Intl.ListFormat(tr('ru', 'en'), { type: 'disjunction' }).format(
        list.map((name) => tr(`«${name}»`, name)),
      )
      return tr(`Форму задаёт заказ. Ищи ${names}.`, `The order sets the shape. Look for ${names}.`)
    }
    case 'errors':
      return tr(
        'Проверь цветы, оформление и получателя перед выбором.',
        'Check the flowers, wrapping and recipient before each choice.',
      )
    case 'lost':
      return tr(
        'Отдай каждому все его букеты, пока не кончилось терпение.',
        'Give everyone all their bouquets before their patience runs out.',
      )
    case 'served':
      return tr(
        'У одного гостя может быть несколько букетов. Важен каждый.',
        'Each bouquet counts, even when one guest orders several.',
      )
    case 'guests':
      return tr(
        'Гость засчитывается, когда получит все свои букеты.',
        'Guests count once they have all their bouquets.',
      )
    case 'charm':
      return tr(
        'Ищи заказы с брошью. Добавь её после упаковки.',
        'Look for orders with a charm. Add it after wrapping.',
      )
    case 'sales':
      return tr(
        'Сложи цены букетов без надбавок и премии за смену.',
        'Only base bouquet prices count. Extras and shift rewards are excluded.',
      )
  }
}
