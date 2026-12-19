import { Group, Mesh } from 'three'
import { ball, box, group } from './primitives'
import { makeFlower, smooth } from './flowers'
import { pitch } from '../layout'
import { balance, type Game, type Vec } from '../sim'

const pair = [0.37, -0.37, 0]
const trio = [0.53, 0, -0.55]

// A mixed bouquet means the shop accepts every variety. When a delivery is
// underway the picture shows the actual stem the customer is about to receive.
export function wish() {
  const root = new Group()
  const plaque = group(root)
  plaque.rotation.x = -pitch
  const paper = 0xfffaeb
  box(plaque, paper, 0, 0, 0, 1.016, 0.784, 0.41, 0.202)
  ball(plaque, paper, -0.128, -0.39, 0.012, 0.087, 0.159, 0.092).rotation.z = -0.42
  const blossoms = [0, 1, 2].map((n) => makeFlower(plaque, n).root)
  root.traverse((node) => {
    if (node instanceof Mesh) node.castShadow = node.receiveShadow = false
  })
  function pose(game: Game, position: Vec, portrait: boolean) {
    const {
      bear,
      customers: [first],
      time,
    } = game
    const dist = Math.hypot(first.x - position.x, first.z - position.z)
    const bee = game.helper
    const next = bee.phase === 'wait' && (bear.flower === null || bear.phase === 'pick')
    const worker =
      bee.phase === 'give' || bee.phase === 'deliver' || (next && bear.phase !== 'give') ? bee : bear
    const arrival = 1 - smooth(dist, 0, 0.87)
    const visibility = arrival * (worker.phase === 'give' ? 1 - smooth(worker.progress, 0, 0.34) : 1)
    root.visible = visibility > 0
    if (!root.visible) return
    root.position.set(
      position.x + (portrait ? -0.32 : 0.447),
      3.49 + 0.036 * Math.sin(time * 2.7),
      position.z + 0.106,
    )
    root.scale.setScalar(visibility * (1 + 0.19 * Math.sin(arrival * Math.PI)))
    plaque.rotation.z = 0.025 * Math.sin(time * 2.7 + first.id) - 0.166 * (1 - arrival)
    const featured = worker.flower ?? bee.flower
    const single = featured !== null
    const lone = single || !game.beds[1].level
    const picker = worker.flower !== null ? worker : bee
    const open = single && picker.phase === 'pick' ? smooth(picker.progress, balance.contact, 1) : 1
    const scale = lone ? 0.536 + 0.092 * Math.sin(open * Math.PI) : 0.399
    const fan = game.beds[2].level ? trio : pair
    blossoms.forEach((f, i) => {
      f.visible = game.beds[i].level > 0 && (!single || featured === i)
      if (!f.visible) return
      const tilt = fan[i]
      f.scale.setScalar(scale)
      // The daisy's own head tilts forward. Face its petals out of the plaque.
      f.rotation.set(i === 0 ? 0.52 : 0, 0, lone ? -0.105 : tilt)
      f.position.set(lone ? 0 : -tilt * 0.16, lone ? -0.342 : -0.272, i === 1 ? 0.37 : 0.265)
    })
  }
  return { root, pose }
}
