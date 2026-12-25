import { Group } from 'three'
import { group } from './primitives'
import { makeFlower, smooth } from './flowers'
import { counterTools } from './branch-props'
import type { CounterFrame } from '../counter'
import type { Profile } from '../profile'
import { balance } from '../shop'
import type { Supply } from '../packaging'

// The other seven shops retain their own procedural varieties.
function bucket(parent: Group, i: number) {
  const g = group(parent)
  const stems = Array.from({ length: 5 }, (_, k) => {
    const flower = makeFlower(g, i)
    const rear = k === 4 ? 0 : k % 2 ? -1 : 1
    flower.root.position.set(0, 0.37, 0.15 * rear)
    flower.root.scale.setScalar(k === 4 ? 0.88 : 0.73)
    flower.root.rotation.set(rear * 0.22, 0.136 * k - 0.26, 0)
    return flower
  })
  return {
    arrange(f: CounterFrame) {
      g.position.set((i - 1) * f.spacing, 0.022, f.z(f.base))
      g.scale.setScalar(f.pot)
      // Spread different varieties across the drawer, keeping each bloom round.
      const spread = Math.max(0.16, (0.35 * f.boxW) / f.pot - 0.43)
      stems.forEach(({ root }, k) => {
        const offset = [1, -1, -0.49, 0.49, 0][k]
        root.position.x = offset * spread
        root.rotation.z = -offset * 0.34
      })
    },
    pose(p: Profile, time: number) {
      g.visible = !!p.shift.outlet
      if (!g.visible) return
      const bed = p.game.beds[i]
      const stock = p.shift.available(p.game, i)
      const growth =
        bed.phase === 'growing' ? bed.progress : bed.phase === 'ready' && !p.shift.state.cut[i] ? 1 : 0
      stems.forEach(({ grow, root }, k) => {
        const show = k === 4 || (bed.level && (k < stock || growth > 0))
        if (show) grow(k === 4 || k < stock ? 1 : growth)
        root.visible = !!show
        if (k === 4) {
          root.scale.setScalar(bed.level ? 0.88 : 0.697)
          root.rotation.z = 0.058 * Math.sin(time * 1.92 + i * 3)
        }
      })
    },
  }
}

export function worktop(parent: Group) {
  const g = group(parent)
  const pots = balance.beds.map((_, i) => bucket(g, i))
  const equipment = counterTools(g)
  const cash = document.getElementById('register')!
  const scissors = document.getElementById('scissors')!
  let lastSale = -Infinity
  let served = 0
  let lastCut = -Infinity
  let oldCuts: boolean[] = []
  let owner: Profile['game'] | undefined
  function arrange(f: CounterFrame) {
    pots.forEach((v) => v.arrange(f))
    equipment.arrange(f)
  }
  function pose(p: Profile, time: number, instant: boolean, held?: Supply | 'scissors', tool?: number) {
    const { game, shift } = p
    const cuts = shift.state.cut
    if (owner !== game) {
      owner = game
      lastCut = lastSale = -Infinity
    } else {
      if (cuts.some((cut, i) => cut && !oldCuts[i])) lastCut = time
      if (shift.state.served > served) lastSale = time
    }
    served = shift.state.served
    oldCuts = cuts.slice()
    const drawer = instant ? 0 : smooth(time - lastSale, 0, balance.counter.drawerSeconds)
    const cut = instant ? 0 : smooth(time - lastCut, 0, balance.counter.cutSeconds)
    cash.style.setProperty('--drawer', String(Math.sin(Math.PI * drawer)))
    scissors.style.setProperty('--snip-lift', String(Math.sin(Math.PI * cut)))
    scissors.classList.toggle('picked', held === 'scissors')
    equipment.pose(p, tool)
    pots.forEach((v) => v.pose(p, time))
  }
  return { arrange, pose }
}
