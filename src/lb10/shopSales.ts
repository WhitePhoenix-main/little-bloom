import { replaySales } from './campaign'
import { sum } from './catalog'
import { priceFor } from './counter-orders'
import type { Order, Run } from './order'
import type { Bloom } from './profile'

// Keep the till aligned with settlement. Objective progress and the journal
// always retain the original sale amounts, even on a replay.
export function shopTill({ plan, score }: Run, p: Pick<Bloom, 'marks'>) {
  const replay = !plan.free && !!p.marks[plan.id]
  const cap = plan.free ? Infinity : sum(plan.guests.flatMap((g) => g.orders.map((o) => o.price)))
  function total(sales = score.sales, revenue = score.revenue) {
    const base = Math.min(sales, cap)
    return replay ? replaySales(base) : base + (revenue - sales)
  }
  // An odd price can pay one coin more or less depending on the order of service.
  function quote(order: Order) {
    return total(score.sales + order.price, score.revenue + priceFor(plan, order)) - total()
  }
  return { replay, total, quote }
}
export type ShopTill = ReturnType<typeof shopTill>
