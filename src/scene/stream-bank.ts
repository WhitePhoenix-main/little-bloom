import {
  BufferGeometry,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
} from 'three'
import { batch } from './lighting'
import { ball, box, group, part, random, rod, texture, wood } from './primitives'
import { banks, grove, shore, waterline } from './stream-grove'

const tau = Math.PI * 2
const wave = new TorusGeometry(1, 0.032, 5, 28)
const hoop = new TorusGeometry(0.715, 0.067, 8, 36)

// Use common sections for the river and both banks, with extra samples
// at the lips of the three waterfalls where the surface bends sharply.
function valley(parent: Group) {
  const sections: number[] = []
  for (let i = -112; i <= 112; i++) {
    const z = i * 0.25
    sections.push(z)
    if ((z >= -4.75 && z < -4) || Math.abs(Math.abs(z) - 1.25) < 0.65)
      sections.push(z + 0.0625, z + 0.125, z + 0.1875)
  }
  function ribbon(side: number) {
    const xyz: number[] = [],
      uv: number[] = [],
      faces: number[] = []
    const width = side ? 7 : 47
    for (const z of sections) {
      const y = waterline(z)
      const edge = shore(side, z)
      for (let i = 0; i < width; i++) {
        const n = Math.abs(i - 23)
        const band = n < 9 ? n * 0.41 : n < 12 ? [3.58, 3.685, 3.782][n - 9] : (n - 2) * 0.41
        const x = side
          ? edge + side * [-0.11, -0.02, 0.058, 0.13, 0.42, 3.2, 34][i]
          : Math.sign(i - 23) * band
        const island = n <= 9 && z >= -4.25 && z <= 3.5
        const h = side ? y + [-0.131, 0.028, 0.105, 0.143, 0.159, 0.161, 0.16][i] : island ? -1.32 : y
        const index = xyz.length / 3
        xyz.push(x, h, z)
        uv.push(x / 8, z / 8)
        if (index >= width && i > 0) {
          const a = index - width - 1,
            b = index - 1,
            c = index - width
          if (side < 0) faces.push(a, c, b, b, c, index)
          else faces.push(a, b, c, b, index, c)
        }
      }
    }
    const geo = new BufferGeometry()
    geo.setIndex(faces)
    geo.setAttribute('position', new Float32BufferAttribute(xyz, 3))
    geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    geo.computeVertexNormals()
    return geo
  }
  const map = texture(512, (c) => {
    const rand = random(713)
    c.fillStyle = '#f9fff8'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 1250; i++) {
      const big = i < 300
      const r = big ? 3 + rand() * 33 : 0.68 + rand() * 2
      c.fillStyle = big ? 'rgba(86,107,39,.047)' : 'rgba(94,138,47,.23)'
      c.beginPath()
      c.ellipse(rand() * 512, rand() * 512, r, r * 0.72, rand() * 3, 0, tau)
      c.fill()
    }
  })
  const meadow = new MeshStandardMaterial({ map, roughness: 1 })
  const grass = new MeshStandardMaterial({ map, roughness: 1 })
  for (const side of [-1, 1]) part(parent, ribbon(side), meadow).castShadow = false
  const water = new MeshStandardMaterial({ roughness: 0.75 })
  const clock = { value: 0 }
  const rain = { value: false },
    moon = { value: false }
  water.onBeforeCompile = (shader) => {
    shader.uniforms.seconds = clock
    shader.uniforms.rain = rain
    shader.uniforms.moon = moon
    const header = 'uniform float seconds; varying vec2 streamXZ; varying float foam;\n'
    shader.vertexShader =
      header +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      streamXZ = position.xz;
      foam = 1. - normal.y;
      transformed.y += .011 * cos(4.5 * position.z - seconds * 2.)
                   + .009 * sin(2.1 * position.x + 2.4 * position.z + seconds);`,
      )
    shader.fragmentShader =
      'uniform bool rain; uniform bool moon;\n' +
      header +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec2 p = streamXZ;
      float t = seconds;
      float drift = cos(1.7*p.x + 2.2*p.y - .93*t) + sin(3.21*p.x - .84*p.y + .68*t);
      float wave = sin(8.13*p.y - t*1.82 + drift) + cos(4.0*p.x + drift - t*.91);
      float glint = sin(21.3*p.y + drift - t*2.83) + .47*cos(6.6*p.x + drift);
      float lace = sin(27.*p.x + .84*wave + t*.75);
      float flow = smoothstep(.016, .42, foam);
      diffuseColor.rgb *= mix(vec3(.39,.65,.79), vec3(.99,1.11,1.15), .64+.15*drift+.08*wave);
      diffuseColor.rgb += vec3(.06,.079,.047)*smoothstep(1.25,1.92,wave);
      diffuseColor.rgb += vec3(.54,.51,.46)*smoothstep(1.22,1.48,glint)*smoothstep(.15,1.55,wave);
      diffuseColor.rgb += vec3(.42,.49,.43)*flow*(.45+.23*lace+.18*wave);
      if (rain) {
        vec2 cell = floor(p);
        float offset = fract(dot(cell, vec2(.719,.329)));
        vec2 centre = .23 + .54 * fract(offset * vec2(3.43,6.12));
        float age = fract(t * .81 + offset);
        float d = abs(length(fract(p)-centre) - .205*age);
        diffuseColor.rgb += (.27 * (1.-age) * (1.-smoothstep(.002,.024,d))) * vec3(.88,1.,1.);
      }
      if (moon) {
        vec2 q = (p - vec2(.04,-5.935)) * vec2(1.,.71);
        q.x += .048*wave + .031*glint;
        float disk = 1. - smoothstep(.418,.477,length(q));
        float crescent = disk * smoothstep(.371,.43,length(q-vec2(.153,-.106)));
        diffuseColor.rgb += vec3(.9,.84,.59)*crescent + vec3(.24,.23,.18)*max(0.,1.1-length(q));
      }
      `,
      )
  }
  part(parent, ribbon(0), water).castShadow = false
  for (let row = 0; row < 3; row++) {
    const y = (1 - row) * 0.55
    const z0 = [-4.396, -1.578, 1.002][row],
      z1 = [-1.352, 1.228, 3.7][row]
    box(parent, grass, 0, y - 0.337, (z0 + z1) * 0.5, 7.676, 0.674, z1 - z0, 0.19)
  }
  function tint(region: number) {
    grass.color.setHex(banks[region][0])
    meadow.color.setHex(banks[region][1])
    water.color.setHex(banks[region][7])
    moon.value = region === 5
  }
  return { tint, clock, rain }
}

function timber(parent: Group) {
  const wall = group(parent)
  const oak = wood(0xd78945),
    trim = wood(0xeea952)
  for (const z of [-1.29, 1.29]) {
    const y = z < 0 ? 0.55 : 0
    box(wall, oak, 0, y - 0.325, z - 0.061, 7.632, 0.528, 0.216, 0.063)
    box(wall, trim, 0, y - 0.068, z - 0.093, 7.687, 0.136, 0.271, 0.05)
    for (const x of [-3.637, -1.25, 1.25, 3.637]) {
      rod(wall, 0xb46a33, [x, y - 0.594, z + 0.01], [x, y - 0.046, z + 0.01], 0.092)
      ball(wall, 0xffc777, x, y - 0.05, z + 0.01, 0.092, 0.038, 0.092)
      ball(wall, 0xd49d60, x, y - 0.253, z + 0.099, 0.041, 0.041, 0.016)
    }
    for (const x of [-3.316, -1.571, -0.935, 0.935, 1.571, 3.316]) {
      const patch = group(wall, x, y - 0.057, z + 0.065)
      for (let i = 0; i < 3; i++) {
        const leaf = ball(
          patch,
          i === 1 ? 0x79ab35 : 0x9aca45,
          (i - 1) * 0.064,
          -0.084 - 0.079 * (i % 2),
          0.012,
          0.064,
          0.105,
          0.038,
        )
        leaf.rotation.set(-0.174, 0, 0.628 * (i - 1))
      }
    }
  }
  // The headrace is held above the upper bed by a little log dam.
  for (const i of [0, 1, 2])
    box(wall, i === 1 ? oak : trim, 0, 0.667 + 0.255 * i, -4.461, 7.784, 0.269, 0.414, 0.082)
  for (const x of [-3.51, -1.25, 1.25, 3.51]) {
    rod(wall, 0xa96030, [x, 0.531, -4.271], [x, 1.329, -4.271], 0.145)
    ball(wall, 0xf1ad64, x, 1.328, -4.271, 0.145, 0.057, 0.145)
    rod(wall, 0xefbd65, [x, 1.12, -4.271], [x, 1.192, -4.271], 0.153)
    if (Math.abs(x) > 3) {
      rod(wall, 0xb06838, [x, 0.56, -4.753], [x, 1.202, -4.753], 0.359)
      rod(wall, 0xffb459, [x, 1.17, -4.753], [x, 1.247, -4.753], 0.483)
    }
  }
  for (const x of [-2.5, 0, 2.5]) {
    const inlet = group(wall, x, 1.2, -4.15)
    box(inlet, 0x9a562f, 0, -0.089, -0.394, 0.55, 0.235, 0.799, 0.049)
    box(inlet, 0x52d6e3, 0, -0.008, -0.428, 0.388, 0.075, 0.873, 0.035)
    for (const s of [-1, 1]) {
      box(inlet, trim, s * 0.234, 0.061, -0.39, 0.103, 0.244, 0.81, 0.034)
      ball(inlet, 0xffcf56, s * 0.234, 0.187, -0.097, 0.036, 0.027, 0.036)
    }
  }
  batch(wall, false)
}

function waterwheel(parent: Group) {
  const support = group(parent, -4.789, 0.493, -0.821)
  support.rotation.y = -0.637
  for (const side of [-1, 1]) {
    for (const end of [-1, 1])
      rod(support, 0xa96030, [side * 0.426, -0.897, end * 0.424], [side * 0.426, 0, 0], 0.065)
  }
  rod(support, 0xbd733a, [-0.5, 0, 0], [0.5, 0, 0], 0.124)
  const wheel = group(support)
  for (const side of [-1, 1]) {
    const sidewall = group(wheel, side * 0.276)
    part(sidewall, hoop, 0xc3793b).rotation.y = Math.PI / 2
    ball(sidewall, 0xefab55, side * 0.209, 0, 0, 0.078, 0.185, 0.185)
    ball(sidewall, 0xffcf59, side * 0.271, 0, 0, 0.04, 0.106, 0.106)
    for (let i = 0; i < 8; i++) {
      const spoke = group(sidewall)
      spoke.rotation.x = (i * tau) / 8
      rod(spoke, 0xe59a51, [0, 0, 0], [0, 0.706, 0], 0.047)
      if (side > 0) ball(spoke, 0xffce73, 0.058, 0.707, 0, 0.021, 0.034, 0.034)
    }
  }
  for (let i = 0; i < 12; i++) {
    const paddle = group(wheel)
    paddle.rotation.x = (i * tau) / 12
    box(paddle, i % 2 ? 0xf8b461 : 0xe3994c, 0, 0.666, 0, 0.526, 0.338, 0.083, 0.016)
  }
  // Tall portraits show just the very edge of the wheel. Keep the little
  // cascade clear there, and bring it back when more of the bank is visible.
  const clipped = matchMedia('(max-aspect-ratio: 1/2) and (min-height: 700px)')
  return (time: number) => {
    support.visible = !clipped.matches
    wheel.rotation.x = -time * 0.757
  }
}

function duck(parent: Group, side: number, size: number, lag: number) {
  const p = group(parent)
  p.scale.setScalar(size)
  const ripple = part(p, wave, 0xb0f6f7, 0, 0.028, 0)
  ripple.rotation.x = -Math.PI / 2
  ripple.castShadow = false
  const duckling = group(p)
  ball(duckling, 0xffca36, 0, 0.092, 0, 0.231, 0.188, 0.31)
  ball(duckling, 0xffc834, 0, 0.142, -0.259, 0.135, 0.121, 0.163).rotation.x = 0.41
  const head = group(duckling, 0, 0.358, 0.143)
  ball(head, 0xffd849, 0, 0, 0, 0.217, 0.211, 0.21)
  ball(head, 0xffd849, -0.047, 0.187, -0.039, 0.053, 0.087, 0.046).rotation.z = 0.74
  const eyes = [-1, 1].map((s) => {
    ball(duckling, 0xffe267, s * 0.18, 0.127, -0.061, 0.098, 0.116, 0.181).rotation.x = 0.36
    ball(head, 0xff9653, s * 0.144, -0.012, 0.149, 0.036, 0.024, 0.03)
    const eye = group(head, s * 0.117, 0.049, 0.166)
    ball(eye, 0x562b23, 0, 0, 0, 0.032, 0.037, 0.032)
    ball(eye, 0xffffe8, -0.006, 0.017, 0.026, 0.011, 0.011, 0.012)
    return eye
  })
  ball(head, 0xff862d, 0, -0.022, 0.222, 0.103, 0.041, 0.095)
  return (time: number) => {
    const t = time - lag,
      a = 0.497 * t + side
    const z = 4.387 + 0.148 * Math.sin(a)
    p.position.set(side * (3.124 + 0.391 * Math.cos(a)), waterline(z), z)
    p.rotation.y = -side * (1.094 + 0.693 * Math.sin(a))
    ripple.scale.set(0.309, 0.442 + 0.02 * Math.sin(2.13 * t), 0.38)
    duckling.position.y = 0.024 * Math.sin(2.62 * t)
    head.rotation.x = -0.12 + Math.max(0, Math.sin(t * 0.822)) ** 14 * 0.873
    const blink = 1 - 0.94 * Math.max(0, Math.cos(1.77 * t)) ** 352
    for (const eye of eyes) eye.scale.y = blink
  }
}

function reward(parent: Group, index: number) {
  const x = 0.938 * (index - 2)
  const z = 4.116 + 0.09 * Math.cos(2.7 * index)
  const p = group(parent, x, waterline(z), z)
  ball(p, 0x60b861, 0, 0.021, 0, 0.372, 0.053, 0.323)
  ball(p, 0x86d268, 0.207, 0.024, 0.182, 0.146, 0.038, 0.147)
  const bloom = group(p)
  const colors = [0xff839c, 0xffb144, 0xff6a86, 0xa78dfd, 0xffda4a]
  for (let j = 0; j < 12; j++) {
    const leaf = group(bloom)
    leaf.rotation.y = (tau * j) / 12
    const inner = j % 2 !== 0
    ball(
      leaf,
      inner ? 0xfff0d7 : colors[index],
      0,
      inner ? 0.214 : 0.138,
      inner ? 0.091 : 0.126,
      0.068,
      0.064,
      0.139,
    ).rotation.x = inner ? -0.91 : -0.477
  }
  ball(bloom, 0xffb724, 0, 0.255, 0, 0.091, 0.083, 0.091)
  return (time: number, wins: number) => {
    p.position.y = waterline(z) + 0.011 * Math.cos(1.94 * time + index)
    p.rotation.set(0.041 * Math.sin(time + index), 1.78 * index, 0.056 * Math.cos(1.41 * time + index))
    bloom.visible = index < wins
  }
}

function whitewater(parent: Group) {
  const rng = random(823)
  const specks = Array.from({ length: 60 }, (_, i) => {
    const x = (i % 2 ? 1 : -1) * (4.021 + 1.312 * rng())
    const z = [-4.094, -0.787, 1.786][i % 3] + 0.105 * (rng() - 0.5)
    const bubble = ball(parent, i % 4 ? 0xc7fcff : 0x99ecf7, x, waterline(z), z, 0.1, 0.1, 0.1)
    bubble.castShadow = false
    return { bubble, z, offset: rng(), speed: 0.81 + 0.696 * rng(), r: 0.039 + 0.092 * rng() }
  })
  return (time: number) => {
    for (const { bubble, z, offset, speed, r } of specks) {
      const u = (offset + time * speed) % 1
      const s = Math.sin(Math.PI * u) * r
      bubble.position.z = z + u * 0.282
      bubble.scale.set(s, s * 0.61, s * 1.415)
      bubble.position.y = waterline(z) + 0.011 + 0.23 * s
    }
  }
}

// Two small pools of soft particles face the orthographic camera. Thin
// rain streaks pass in front of the crops. Dense mist stays near the banks
// and the feet of the lowest row, which receives dew on foggy mornings.
function atmosphere(parent: Group) {
  const card = new PlaneGeometry(1, 1)
  const haze = texture(96, (ctx) => {
    const g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.517, 'rgba(255,255,255,.55)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 96, 96)
  })
  const frame = group(parent, 0, 8, (8 * Math.cos(0.79)) / Math.sin(0.79))
  frame.rotation.x = -0.79
  const stamp = new Group()
  function layer(size: number) {
    const paint = new MeshBasicMaterial({ map: haze, transparent: true, depthWrite: false })
    const mesh = new InstancedMesh(card, paint, size)
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    frame.add(mesh)
    function start(color: number, opacity: number) {
      mesh.count = 0
      paint.color.setHex(color)
      paint.opacity = opacity
      mesh.instanceMatrix.needsUpdate = true
    }
    function add(x: number, y: number, width: number, height: number, angle = 0) {
      stamp.position.set(x, y, 0)
      stamp.scale.set(width, height, 1)
      stamp.rotation.z = angle
      stamp.updateMatrix()
      mesh.setMatrixAt(mesh.count++, stamp.matrix)
    }
    return { start, add }
  }
  const vapor = layer(32),
    drops = layer(180)
  const rand = random(38521)
  const points = Array.from({ length: 180 }, () => ({
    x: rand() * 18 - 9,
    y: rand() * 16 - 8,
    speed: 0.81 + rand() * 0.39,
    phase: rand(),
  }))
  return (time: number, weather: string, night: boolean) => {
    const fog = weather === 'fog',
      cloud = weather === 'cloud',
      rain = weather === 'rain'
    const heat = weather === 'heat'
    if (fog) {
      vapor.start(0xe4fdff, 0.29)
      for (let i = 0; i < 24; i++) {
        const d = points[i]
        const a = d.phase * tau + time * d.speed * 0.35
        const x = i < 10 ? -5.34 + 1.15 * i : d.x
        const y = i < 10 ? -2.937 + d.y * 0.043 : (i % 2 ? 3.9 : -4.3) + d.y * 0.212
        vapor.add(x + 0.955 * Math.sin(a), y + 0.178 * Math.cos(a), 5.31, 1.04 + d.phase)
      }
    } else if (rain || cloud) {
      vapor.start(rain ? 0x334f87 : 0x525490, rain ? 0.206 : 0.148)
      vapor.add(0, 0, 40, 35)
      for (let i = 0; i < 12; i++) {
        const d = points[i]
        const x = ((time * 0.67 * d.speed + d.x + 14) % 28) - 14
        vapor.add(x, d.y, 5 + d.phase * 4.9, 3.05 + d.phase * 1.827)
      }
    } else {
      vapor.start(0xffbb29, heat ? 0.17 : 0.054)
      for (let i = 0; i < 6; i++) {
        const x = -10.3 + i * 4.13 + 0.676 * Math.cos(time * 0.37 + i)
        vapor.add(x, 0, 1.764 + points[i].phase * 2.71, 28, 0.58)
      }
    }
    drops.start(rain ? 0xdcf8ff : heat ? 0xffc443 : 0xfff6ab, rain ? 0.756 : 0.943)
    if (cloud || (fog && !night)) return
    const count = rain ? points.length : heat || night ? 66 : 31
    for (let i = 0; i < count; i++) {
      const { phase, speed, x, y } = points[i]
      if (rain) {
        const t = (time * 0.825 * speed + phase) % 1
        drops.add(x + (0.5 - t) * 3.31, 8 - t * 16, 0.041, 0.36 * speed, -0.204)
      } else {
        const u = (time * (heat ? 0.33 : 0.191) * speed + phase) % 1
        const r = (night ? 0.207 : 0.123) * Math.sin(u * Math.PI)
        const h = Math.abs(x) > 3.63 ? y * 0.71 : (y > 0 ? 3.12 : -5.82) + y * 0.24
        drops.add(x + 0.264 * Math.sin(tau * u + phase), h + 1.693 * u, r, r)
      }
    }
  }
}

export function streamBank(parent: Group) {
  const { tint, clock, rain } = valley(parent)
  timber(parent)
  const trees = grove(parent)
  const narrow = matchMedia('(max-aspect-ratio: 3/5)')
  let region = -1,
    wins = 0,
    portrait = narrow.matches,
    weather = 'sun'
  const sky = atmosphere(parent)
  const moving = group(parent)
  const turn = waterwheel(moving)
  const swimmers = [duck(moving, -1, 1.082, 0), duck(moving, 1, 0.967, 3.678)]
  const lilies = Array.from({ length: 5 }, (_, i) => reward(moving, i))
  const foam = whitewater(moving)
  const bead = new SphereGeometry(1, 8, 6)
  moving.traverse((node) => {
    if (node instanceof Mesh && node.geometry instanceof SphereGeometry && node.scale.x < 0.13)
      node.geometry = bead
  })
  const refresh = batch(moving, true)
  function show(next: number, forecast: string, count: number) {
    wins = count
    weather = forecast
    rain.value = forecast === 'rain'
    if (region === next) return
    region = next
    tint(region)
    trees(region, portrait)
  }
  function update(time: number, _dt: number) {
    if (portrait !== narrow.matches) {
      portrait = narrow.matches
      trees(region, portrait)
    }
    clock.value = time
    sky(time, weather, region === 5)
    turn(time)
    for (const swim of swimmers) swim(time)
    for (const lily of lilies) lily(time, wins)
    foam(time)
    refresh()
  }
  show(0, 'sun', 0)
  update(0, 0)
  return { show, update }
}
