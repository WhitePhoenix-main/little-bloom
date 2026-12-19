import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  ShaderMaterial,
} from 'three'
import type { CascadeFrame } from '../stream-types'
import { smooth } from './flowers'
import { group } from './primitives'

export const x = (i: number) => ((i % 3) - 1) * 2.5
export const y = (row: number) => (1 - row) * 0.55
export const z = (row: number) => (row - 1) * 2.58
export const arrival = (row: number) => 0.225 + 0.356 * row
export const runout = 0.68
const drop = 0.225
const runs = 20
const slope = (t: number) => 0.393 - 0.621 * t ** 2.8
const lip = 0.545
const reach = 2.58 - 0.417 - lip
export const shift = 0.55
const drift = 2.5 - 2 * shift

// The trough clears the upper turf before it descends. Both the interior
// and the film of water follow this profile, including the last steep drop.
function trough(diagonal: boolean) {
  const length = Math.hypot(reach, diagonal ? drift : 0)
  const dark = diagonal ? 0x713620 : 0x776b5e
  const bevel = diagonal ? 0xf2a450 : 0xe7d2ab
  const rim = diagonal ? 0xffc158 : 0xffefcb
  const edge = diagonal ? 0xb8642f : 0xac9477
  const side = [
    [-0.273, -0.12, dark],
    [-0.287, -0.087, edge],
    [-0.287, 0.023, edge],
    [-0.266, 0.058, bevel],
    [-0.214, 0.058, rim],
    [-0.191, 0.033, bevel],
    [-0.191, -0.024, edge],
    [-0.154, -0.044, dark],
    [-0.107, -0.044, diagonal ? 0x9d522c : 0x95816f],
  ]
  const section = side.concat([...side].reverse().map(([w, h, c]) => [-w, h, c]))
  const positions: number[] = [],
    colours: number[] = [],
    indices: number[] = []
  for (let j = 0; j <= runs; j++) {
    const t = j / runs
    for (let i = 0; i < section.length; i++) {
      const [w, h, c] = section[i]
      const band = diagonal && (j === 4 || j === 15) && Math.abs(w) > 0.19
      positions.push(w, slope(t) + h + (band ? 0.017 : 0), t * length)
      new Color(band ? 0xffeb69 : c).toArray(colours, colours.length)
      if (!j || !i) continue
      const d = j * section.length + i,
        a = d - section.length
      indices.push(a - 1, d - 1, d, d, a, a - 1)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(colours), 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// Nine strips, one draw. The water front, highlights and moving chevrons
// depend on stream time, so a pause and resume never skips a bed.
function river(parent: Group) {
  const across = 6,
    lanes = 9,
    vertices = lanes * (runs + 1) * (across + 1)
  const g = new BufferGeometry()
  const positions = new BufferAttribute(new Float32Array(vertices * 3), 3)
  const waves = new BufferAttribute(new Float32Array(vertices * 4), 4)
  g.setAttribute('position', positions)
  g.setAttribute('waves', waves)
  const indices: number[] = []
  for (let k = 0; k < lanes; k++) {
    for (let j = 0; j < runs; j++)
      for (let i = 0; i < across; i++) {
        const a = (k * (runs + 1) + j) * (across + 1) + i,
          b = a + across + 1
        indices.push(a, b, b + 1, b + 1, a + 1, a)
      }
  }
  g.setIndex(indices)
  const uniforms = {
    time: { value: 0 },
    elapsed: { value: 0 },
    play: { value: 0 },
    lengthOfPour: { value: 5 },
  }
  const material = new ShaderMaterial({
    uniforms,
    side: DoubleSide,
    vertexShader: `
      attribute vec4 waves;
      varying vec4 flow;
      void main() {
        flow=waves;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      uniform float time,elapsed,play,lengthOfPour;
      varying vec4 flow;
      void main(){
        float u=flow.x,v=flow.y;
        float age=elapsed-flow.z;
        float tip=age/${drop};
        float tail=(age-lengthOfPour)/${drop};
        if(play>.5 && (v>tip || v<tail)) discard;
        float boost=play*(1.-smoothstep(.32,.68,age));
        float w=abs(u);
        float clock=time*(.87+.16*flow.w);
        float ripple=cos(17.*v-10.*clock+3.*u);
        float vein=w+.067*ripple;
        vec3 blue=mix(vec3(.004,.285,.78),vec3(.012,.69,.97),smoothstep(.13,.74,vein));
        blue=mix(blue,vec3(.48,1.,1.),smoothstep(.82,.96,vein));
        float froth=fract(2.6*v-1.6*clock+.31*sign(u));
        float bubble=length(vec2((froth-.46)*2.,w-.64));
        blue+=.68*(1.-smoothstep(.11,.18,bubble))+.051*ripple;
        float tick=fract(1.48*v-clock+.23*w);
        float ends=smoothstep(.0,.11,min(v,1.-v));
        float arrow=ends*(1.-smoothstep(.05,.085,abs(tick-.5)))*(1.-smoothstep(.56,.71,w));
        float crest=boost*(1.-smoothstep(0.,.11,tip-v))+.72*(1.-smoothstep(0.,.13,v-tail));
        gl_FragColor=vec4(mix(blue*(1.+boost*.24),vec3(.95,1.,1.),max(arrow,crest)),1.);
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new Mesh(g, material)
  mesh.frustumCulled = false
  parent.add(mesh)
  let count = 0
  function draw(from: number, row: number, direction: number, amount: number) {
    if (amount <= 0) return
    const source = row === 0,
      diagonal = direction * drift
    const originX = x(from) + direction * shift
    const originY = y(Math.max(0, row - 1))
    const originZ = z(row) - (source ? 1.57 : 2.58 - lip)
    const depth = source ? 1.18 : reach
    const length = Math.hypot(depth, diagonal)
    const pressure = Math.min(1, amount / 3)
    const radius = 0.135 + pressure * 0.055
    for (let j = 0; j <= runs; j++) {
      const t = j / runs
      const h = source ? 0.65 - 0.385 * t * t : slope(t)
      for (let i = 0; i <= across; i++) {
        const edge = (i * 2) / across - 1
        const w = edge * radius
        positions.setXYZ(
          count,
          originX + t * diagonal + (w * depth) / length,
          originY + h + 0.029 * (1 - edge * edge),
          originZ + depth * t - (w * diagonal) / length,
        )
        waves.setXYZW(count++, edge, t, arrival(row) - drop, pressure)
      }
    }
  }
  function show(frame: CascadeFrame, animate: boolean) {
    count = 0
    uniforms.play.value = Number(animate)
    uniforms.lengthOfPour.value = animate && frame.won ? runout : 5
    for (let i = 0; i < 3; i++) draw(i, 0, 0, frame.water[i])
    for (const [i, target] of frame.exits.entries()) {
      if (target >= 0) draw(i, Math.floor(target / 3), target - i - 3, frame.water[i] - frame.hits[i])
    }
    positions.needsUpdate = waves.needsUpdate = true
    mesh.visible = count > 0
    g.setDrawRange(0, (count / (runs + 1) / (across + 1)) * runs * across * 6)
  }
  function move(time: number, elapsed: number) {
    mesh.visible = count > 0 && elapsed < arrival(2) + uniforms.lengthOfPour.value
    uniforms.time.value = time
    uniforms.elapsed.value = elapsed
  }
  return { show, move }
}

export function channels(parent: Group) {
  const direct = trough(false),
    turn = trough(true)
  const lining = new MeshStandardMaterial({ vertexColors: true, roughness: 0.88 })
  const lanes = Array.from({ length: 6 }, (_, i) => {
    const row = Math.floor(i / 3)
    const root = group(parent, x(i), y(row), z(row) + lip)
    const track = new Mesh(direct, lining)
    track.castShadow = track.receiveShadow = true
    root.add(track)
    const finish = arrival(row + 1) + runout
    function show(target: number) {
      root.visible = target >= 0
      if (!root.visible) return
      track.visible = true
      track.position.y = 0
      track.scale.setScalar(1)
      const d = target - i - 3
      track.geometry = d ? turn : direct
      track.position.x = d * shift
      track.rotation.y = Math.atan2(d * drift, reach)
    }
    // Pack away the empty channels after the last drop. A finished terrace
    // looks the same whether played through or restored from a save.
    function pack(elapsed: number) {
      if (!root.visible || elapsed < finish) return
      const size = 1 - smooth(elapsed, finish, finish + 0.31)
      track.visible = size > 0
      track.position.y = slope(0) * (1 - size)
      track.scale.set(Math.sqrt(size), size, size)
    }
    return { show, pack }
  })
  const water = river(parent)
  let final = false
  function show(frame: CascadeFrame, animate: boolean) {
    final = animate && frame.won
    lanes.forEach((lane, i) => lane.show(frame.exits[i]))
    water.show(frame, animate)
  }
  function move(time: number, elapsed: number) {
    water.move(time, elapsed)
    if (final) for (const lane of lanes) lane.pack(elapsed)
  }
  return { show, move }
}
