// Browser fixtures play real orders before testing a later shop.
// No currency, unlock flags, ratings or timers are written directly.
export function finishLocation(oneLevel = false) {
  const { profile: p, game: g, advance } = window.qa
  const s = p.shift
  const before = s.completed
  const atEnd = () => (oneLevel ? s.completed > before : p.unlocked(p.location + 1))
  for (let n = 0; n < 1800 && !atEnd(); n++) {
    if (s.done) s.next(g, true)
    if (s.preparing) s.start(g)
    s.refill(g)
    g.beds.forEach((_, i) => {
      if (!g.auto) g.plant(i)
      s.cut(g, i)
    })
    for (const t of [...s.state.tickets]) {
      s.pack(g, t)
      if (t.design.charm && !t.wrapping && t.arrangement?.finish === 'paper') {
        s.tie(g, t, t.design.ribbon)
        s.useTool(g, t, t.design.charm)
      }
      s.serve(g, t, p.tipBoost)
    }
    if (!atEnd()) p.tick(0.5)
  }
  if (!atEnd()) throw Error('Stalled at shop ' + p.location + ', day ' + s.state.day)
  advance(0)
}
