import type { FestivalFrame } from '../festival-types'
import type { Bear, Customer } from '../sim'
import { Group, Mesh } from 'three'
import { animal } from './animals'
import { bee } from './bee'
import { batch } from './lighting'
import { smooth } from './flowers'
import { group, isContact } from './primitives'

export function troupe(root: Group) {
  const crowd = group(root)
  const misha = animal('bear')
  const lea = animal('rabbit')
  const raccoon = animal('raccoon')
  const busya = bee()
  const bear: Bear = {
    x: 0,
    z: 0,
    yaw: 0,
    distance: 0,
    walking: false,
    stride: 0,
    flower: null,
    phase: 'idle',
    progress: 0,
    target: null,
  }
  const customer = (kind: Customer['kind'], id: number): Customer => ({
    x: 0,
    z: 0,
    yaw: 0,
    distance: 0,
    walking: false,
    stride: 0,
    flower: null,
    kind,
    id,
    leaving: false,
    paidAt: null,
  })
  const rabbit = customer('rabbit', 1)
  const guest = customer('raccoon', 2)
  crowd.add(misha.root, lea.root, raccoon.root, busya.root)
  busya.root.traverse((node) => {
    if (node instanceof Mesh && isContact(node.material)) node.visible = false
  })
  // Cut flowers for shop handoffs are not used in the bow, and their hidden
  // petal hierarchies need no matrix updates during the performance.
  crowd.traverse((node) => {
    if (node.name.endsWith('-grip')) node.clear()
  })
  const upload = batch(crowd, true)
  function update(f: FestivalFrame, time: number, total: number, reduce: boolean) {
    const elapsed = total % 11
    const show = f.finale && !reduce
    const party = show ? smooth(elapsed, 4.14, 5.183) - smooth(elapsed, 9, 10.05) : 0
    const final = show ? smooth(elapsed, 9.12, 9.76) - smooth(elapsed, 10.02, 10.7) : 0
    const entry = f.finale ? (reduce ? 1 : smooth(total, 0.113, 2.104)) : 0
    // Both members of the team that sent the highlighted exhibit take
    // their bows on its beat, in the order chosen by the player.
    const turn = Math.floor(elapsed * 2)
    const sent = show ? f.cells[f.order[turn]] : null
    const cue = Math.sin(Math.PI * (elapsed * 2 - turn))
    const step = f.program === 1 ? 1.224 : f.program === 2 ? 2.45 : 1.55
    const wave = party * Math.sin(elapsed * step * Math.PI)
    const display = f.finale
    function bow(
      avatar: ReturnType<typeof animal>,
      a: Bear | Customer,
      s: number,
      lead: boolean,
      phase: number,
      presenting: boolean,
    ) {
      avatar.root.visible = lead || (display && entry > 0.01)
      if (!avatar.root.visible) return
      const x = s * (lead ? 0.727 : 2.069)
      const stride = lead ? 0 : Math.sin(entry * Math.PI)
      const beat = Math.abs(Math.sin(elapsed * step * Math.PI + phase))
      a.x = x + wave * 0.081
      a.z = 5.148 + (lead ? 0 : -0.43 * (1 - entry)) - 0.109 * wave * s
      a.walking = stride > 0.071
      a.stride = stride
      a.yaw = -0.19 * s + 0.123 * Math.sin(time * 1.561 + phase) + 0.243 * wave
      a.distance = entry * 1.14 + 8
      const scale = lead ? 0.607 : 0.49
      avatar.root.scale.setScalar(scale * ('id' in a ? 0.827 : 1.021) * (lead ? 1 : entry))
      if ('id' in a) a.paidAt = show ? time - ((elapsed + phase - 0.32) % 3.27) : null
      const call = presenting ? cue : 0
      avatar.pose(a, bear, time, false, Math.max(call, (0.41 + 0.59 * beat) * party, 0.988 * final))
      avatar.root.position.y = 0.289
      const jump = party * 0.126 * Math.max(0, 1 - ((beat - 0.5) * 2) ** 2)
      avatar.root.position.y += jump + call * 0.147
      avatar.root.rotation.z = 0.049 * wave
      avatar.root.rotation.x = final * 0.369
    }
    bow(misha, bear, 1, f.courier !== 1, 0.31, sent?.courier === 0)
    bow(lea, rabbit, -1, f.grower === 1, 0.78, sent?.grower === 1)
    bow(raccoon, guest, 1, f.courier === 1, 1.47, sent?.courier === 1)
    const host = f.grower !== 1
    busya.root.visible = host || (display && entry > 0.01)
    if (busya.root.visible) {
      const size = (host ? 0.829 : 0.623) * (host ? 1 : entry)
      const yaw = 0.296 + Math.sin(time * 2.08) * 0.241
      busya.root.scale.setScalar(size)
      busya.pose(
        {
          x: -(host ? 0.71 : 2.12) + wave * 0.239,
          y:
            1.065 +
            party * 0.325 -
            0.373 * final +
            0.086 * Math.sin(time * 2.75) +
            (sent?.grower === 0 ? cue * 0.22 : 0),
          z: 5.54,
          yaw,
          phase: 'idle',
          progress: 0,
          target: null,
          flower: null,
        },
        time,
      )
    }
    upload()
  }
  function show(f: FestivalFrame) {
    busya.decorate((f.accent + f.program * 2) % 6, f.stars >= 3)
  }
  return { update, show }
}
