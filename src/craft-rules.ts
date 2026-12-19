import balance from '../BALANCE.json'

export const craftRules = balance.craft
const { recipes, techniques, boosts, extra, goods, orders, signature, unlocks, storySize, slack } = craftRules
export const fairStart = signature.length * storySize
export const orderCount = orders.length
export const stock = () => goods.map(() => 0)
export type Recipe = { id: number; product: number; qty: number; needs: number[] }
export type Job = ReturnType<typeof orderFor>
export function episodeOf(index: number) {
  const fair = index >= fairStart
  const chapter = fair ? index - fairStart : Math.floor(index / storySize)
  const episode = fair ? storySize : index % storySize
  const hero = episode === 3 && chapter ? chapter - 1 : chapter
  const branch = episode !== 0 && episode !== 4
  return { chapter, episode, hero, branch, fair }
}
export function amounts(items: number[]) {
  const counts = stock()
  for (const i of items) counts[i]++
  return counts
}
export function unique(items: number[]) {
  return [...new Set(items)]
}
export const enough = (bag: number[], items: number[]) => {
  const left = bag.slice()
  return items.every((i) => --left[i] >= 0)
}

export function orderFor(index: number, choice: number) {
  const { chapter, episode, hero, branch, fair } = episodeOf(index)
  const [event, market, ...order] = orders[index]
  const unlocked = unlocks.filter((x) => index >= x).length
  const themed = branch && choice >= 0 ? signature[hero][choice] : -1
  if (themed >= 0) {
    order.unshift(themed)
    if (themed === 17) order.push(...(craftRules.signExtras.find(([id]) => id === index)?.slice(1) ?? []))
    if (themed === 4 || (episode === 5 && themed !== 19)) order.push(themed)
  }
  const bonus = [market]
  const full = [...order, ...bonus]
  const list: Recipe[] = []
  recipes.forEach(([product, n, ...needs], id) => {
    if (goods[product] >= unlocked || (id >= goods.length && index < techniques[id - goods.length])) return
    const qty = n + (boosts[event].includes(product) ? extra : 0)
    list.push({ id, product, qty, needs })
  })
  // Neighbours offer a shortcut to different points in today's production tree.
  const trades: Recipe[] = []
  if (index >= 2) {
    const possible = new Set(full)
    for (const product of possible)
      for (const recipe of list)
        if (recipe.product === product) for (const part of recipe.needs) possible.add(part)
    const candidates = [...possible].filter(
      (p) => p >= 2 && p !== 19 && p !== 18 && p !== 16 && p !== 10 && p !== 7 && p !== 13,
    )
    const advanced = candidates.filter((p) => p >= 4)
    const first = advanced.length ? advanced[index % advanced.length] : candidates[0]
    const second = candidates.filter((p) => p !== first)
    const barters = [first, second[(index + 1) % second.length]]
    // Bruno can borrow a folding screen for the puppet stage on the
    // opening nights. At the fair the screen is traded for a jar of dye.
    if (themed === 19 && episode !== 5) barters[1] = 18
    barters.forEach((product, k) => {
      if (product === undefined) return
      const easy = product < 8
      const cost =
        product === 18
          ? craftRules.screenPrices[Number(fair)]
          : easy
            ? (index + k) % 2
            : [2, 3, 5, 6][(index + k) % 4]
      const qty = easy ? Math.min(2, amounts(full)[product] || 1) : 1
      trades.push({ id: recipes.length + k, product, qty, needs: [cost] })
    })
  }
  return {
    index,
    choice,
    chapter,
    hero,
    episode,
    branch,
    fair,
    event,
    unlocked,
    order,
    bonus,
    full,
    list,
    trades,
    margin: slack[fair ? slack.length - 1 : chapter],
    pending: branch && choice < 0,
  }
}

export function apply(bag: number[], recipe: Recipe) {
  if (!enough(bag, recipe.needs)) return false
  for (const item of recipe.needs) bag[item]--
  bag[recipe.product] += recipe.qty
  return true
}

// Ingredients always precede finished goods in this order. A tiled vase
// depends on a tile, so process the vase first when working backwards.
const demandOrder = goods.map((_, i) => (i === 11 ? 12 : i === 12 ? 11 : i)).reverse()
export function plan(job: Job, bag: number[], market = true, canTrade = true, target?: number[]) {
  const deficit = amounts(target ?? (market ? job.full : job.order)).map((n, i) => n - bag[i])
  const byProduct = goods.map((_, i) => job.list.filter((r) => r.product === i))
  if (canTrade) for (const trade of job.trades) byProduct[trade.product].push(trade)
  const memo = new Map<string, { cost: number; actions: number[] }>()
  function search(needs: number[], traded: boolean): { cost: number; actions: number[] } {
    const item = demandOrder.find((i) => needs[i] > 0)
    if (item === undefined) return { cost: 0, actions: [] }
    const key = Number(traded) + ':' + needs.join(',')
    const cached = memo.get(key)
    if (cached) return cached
    let best = { cost: Infinity, actions: [] as number[] }
    for (const recipe of byProduct[item]) {
      const trade = recipe.id >= recipes.length
      if (trade && traded) continue
      const next = needs.slice()
      next[item] -= recipe.qty
      for (const i of recipe.needs) next[i]++
      const rest = search(next, traded || trade)
      const cost = rest.cost + Number(!trade)
      if (cost < best.cost || (cost === best.cost && rest.actions.length + 1 < best.actions.length))
        best = { cost, actions: [...rest.actions, recipe.id] }
    }
    memo.set(key, best)
    return best
  }
  return search(deficit, false)
}

export const traded = (log: number[]) => log.some((x) => x >= recipes.length)
export function makeBag(ports: number) {
  return amounts(craftRules.shipments.slice(0, ports).flat())
}
export function replay(job: Job, log: number[], ports: number) {
  const bag = makeBag(ports)
  let swap = false
  for (const id of log) {
    const deal = id >= recipes.length
    const recipe = (deal ? job.trades : job.list).find((x) => x.id === id)
    if (!recipe || (deal && swap) || !apply(bag, recipe)) return null
    if (deal) swap = true
  }
  return bag
}

const limits = new Map<number, number>()
export function budget(job: Job) {
  const key = job.index * 3 + job.choice + 1
  if (!limits.has(key)) limits.set(key, plan(job, stock()).cost + job.margin)
  return limits.get(key)!
}
export function rate(job: Job, log: number[], bag: number[]) {
  if (job.pending || !enough(bag, job.order)) return 0
  return 1 + Number(enough(bag, job.full)) + Number(log.length - Number(traded(log)) <= budget(job))
}
