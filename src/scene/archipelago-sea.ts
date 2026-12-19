import {
  AdditiveBlending,
  Group,
  InstancedMesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  PlaneGeometry,
} from 'three'
import { ports } from '../mail-types'
import { ball, group, part, random, texture } from './primitives'

const tau = Math.PI * 2
const oceanColors = [0x35bccf, 0x498ed0, 0x388ea8, 0x45549e]
const lagoonColors = [0x78edcc, 0x66e0df, 0x88d2b9, 0x61c5e1]
export const reefs = [
  [-6.41, -0.26, 1.01],
  [6.687, 0.281, 0.94],
  [-6.286, -4.81, 0.765],
  [6.832, -5.32, 1.181],
  [6.283, 4.78, 0.723],
  [-7.134, 5.32, 1.041],
  [-9.787, 2.526, 1.19],
  [9.717, -2.132, 0.862],
  [-3.481, -7.739, 0.899],
  [2.748, -8.836, 1.183],
  [-2.973, 8.128, 1.161],
  [3.417, 7.655, 0.911],
  [1.124, 11.154, 0.997],
  [-0.817, -11.658, 1.212],
]

// Store distance to the nearest port in the red channel. Both sea levels
// use the same gently sloping beaches, so the foam follows the waterline
// even in the middle of a tide change. Green marks shallow outlying reefs.
function depthField() {
  const map = texture(1024, (ctx) => {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, 1024, 1024)
    ctx.translate(512, 512)
    ctx.scale(32, -32)
    ctx.globalCompositeOperation = 'lighten'
    function shoal(x: number, z: number, r: number, color: string) {
      ctx.save()
      ctx.translate(x, z)
      ctx.scale(r, 0.857 * r)
      const fall = ctx.createRadialGradient(0, 0, 0, 0, 0, 2.15)
      fall.addColorStop(0, color)
      fall.addColorStop(1, '#000')
      ctx.fillStyle = fall
      ctx.fillRect(-2.15, -2.15, 4.3, 4.3)
      ctx.restore()
    }
    for (const [x, z] of ports) shoal(x, z, 1, '#f00')
    for (const [x, z, r] of reefs) shoal(x, z, r, '#0f0')
  })
  map.colorSpace = NoColorSpace
  map.anisotropy = 1
  return map
}

export function sea(parent: Group) {
  const ocean = new MeshStandardMaterial({ roughness: 0.714 })
  const clock = { value: 0 },
    tide = { value: 0 },
    shallows = { value: ocean.color.clone() },
    depth = { value: depthField() }
  ocean.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { coast: depth, clock, tide, shallows })
    const header = 'uniform float clock; uniform float tide; varying vec2 worldXZ;\n'
    shader.vertexShader =
      header +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      worldXZ = position.xz;
      transformed.y += .008*cos(position.x*1.86+position.z*2.35+clock*1.47) +
                       .007*sin(position.z*3.04-clock*1.86);`,
      )
    shader.fragmentShader =
      header +
      'uniform sampler2D coast; uniform vec3 shallows;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec2 p=worldXZ;
      vec2 field=texture2D(coast,clamp(.5+p/32.,vec2(.01),vec2(.99))).rg;
      float d=(1.-max(field.x,field.y))*2.15;
      float a=sin(dot(p,vec2(1.37,2.36))-.83*clock)+cos(dot(p,vec2(2.84,-1.23))+.77*clock);
      float b=sin(7.7*p.y+a+clock*1.89)+cos(3.*p.x-.58*a+clock*.89);
      float glint=sin(19.2*p.y+.91*a-clock*2.03)+.482*cos(5.6*p.x+.61*b);
      float edge=d-1.159+.156*tide+.034*a+.028*b;
      float warm=1.-smoothstep(-.08,.621,edge);
      float foam=1.-smoothstep(.006,.042,abs(edge));
      vec3 deep=diffuseColor.rgb * vec3(1.-.395*tide,1.-.25*tide,1.-.119*tide);
      vec3 coastTint=mix(deep,shallows,.811*warm);
      diffuseColor.rgb=coastTint*(.971+.055*a+.038*b)+vec3(.006,.008,.009)*(a+b);
      diffuseColor.rgb+=vec3(.023,.026,.021)*smoothstep(1.24,1.88,b);
      diffuseColor.rgb+=vec3(.61,.58,.54)*smoothstep(1.264,1.47,glint)*smoothstep(.31,1.65,b);
      diffuseColor.rgb+=vec3(.49,.48,.42)*foam*smoothstep(-1.4,.15,a+.57*b);
      `,
      )
  }
  const surface = part(parent, new PlaneGeometry(64, 64, 96, 96).rotateX(-Math.PI / 2), ocean)
  surface.castShadow = false
  let state = -1,
    from = 0,
    target = 0,
    elapsed = 1
  function show(region: number, high: boolean) {
    if (state !== region) {
      state = region
      ocean.color.setHex(oceanColors[region])
      shallows.value.setHex(lagoonColors[region])
      target = from = tide.value = Number(high)
      elapsed = 1
    } else if (target !== Number(high)) {
      from = tide.value
      target = Number(high)
      elapsed = 0
    }
  }
  function update(time: number, dt: number) {
    clock.value = time
    elapsed = Math.min(1, elapsed + dt / 0.806)
    tide.value = from + (target - from) * elapsed * elapsed * (3 - 2 * elapsed)
    surface.position.y = -0.086 + 0.152 * tide.value
    return surface.position.y
  }
  return { show, update }
}

function gull(p: Group, x: number, z: number, index: number) {
  const bird = group(p)
  const white = 0xfffaeb
  ball(bird, white, 0, 0, 0, 0.103, 0.119, 0.241)
  ball(bird, white, 0, 0.082, 0.153, 0.104, 0.109, 0.116)
  ball(bird, 0xff9834, 0, 0.073, 0.291, 0.049, 0.043, 0.107)
  const wings = [-1, 1].map((side) => {
    ball(bird, 0x49332b, side * 0.057, 0.113, 0.224, 0.017, 0.021, 0.017)
    const wing = group(bird, side * 0.05, 0, 0)
    ball(wing, white, side * 0.139, 0.04, 0, 0.181, 0.045, 0.112).rotation.z = side * 0.301
    ball(wing, white, side * 0.36, 0.046, -0.036, 0.143, 0.037, 0.078).rotation.z = -side * 0.42
    ball(wing, 0x4e5e6f, side * 0.463, -0.006, -0.077, 0.079, 0.031, 0.053).rotation.z = -side * 0.487
    return wing
  })
  return (time: number) => {
    const a = time * 0.401 + index * 2.03
    bird.position.set(x + 1.246 * Math.cos(a), 0.762 + 0.169 * Math.cos(a * 1.231), z + 1.042 * Math.sin(a))
    bird.rotation.set(-0.043, -a, 0.162 * Math.sin(a), 'YXZ')
    const glide = 0.29 + 0.21 * Math.sin(0.873 * time + index)
    wings[0].rotation.z = glide * Math.sin(time * 5.429 + index)
    wings[1].rotation.z = -wings[0].rotation.z
  }
}

function whale(p: Group, x: number, z: number) {
  const root = group(p),
    body = group(root)
  const blue = 0x5391c7
  ball(body, blue, 0, 0.032, 0, 0.447, 0.386, 0.624)
  ball(body, 0xbde9e8, 0, -0.104, 0.097, 0.424, 0.31, 0.581)
  ball(body, blue, 0, 0.026, -0.528, 0.214, 0.174, 0.307)
  for (const s of [-1, 1]) {
    ball(body, 0x3c739f, s * 0.411, 0.016, -0.097, 0.153, 0.078, 0.235).rotation.y = -s * 0.723
    ball(body, 0x385888, s * 0.284, 0.126, 0.447, 0.049, 0.062, 0.047)
    ball(body, 0xfffce4, s * 0.281, 0.15, 0.479, 0.018, 0.021, 0.018)
    ball(body, 0xff99a0, s * 0.326, 0.063, 0.409, 0.06, 0.027, 0.039)
  }
  const tail = group(body, 0, 0.034, -0.724)
  for (const s of [-1, 1]) ball(tail, blue, s * 0.123, 0, -0.08, 0.125, 0.061, 0.215).rotation.y = -s * 0.727
  const spray = Array.from({ length: 9 }, (_, i) =>
    ball(body, i % 2 ? 0xc0faff : 0x84e8f4, 0, 0, 0, 0.052, 0.079, 0.052),
  )
  return (time: number, height: number) => {
    const a = 0.483 * time
    root.position.set(x + 0.402 * Math.sin(a), height, z + 0.307 * Math.cos(a))
    root.rotation.y = 0.737 * Math.cos(a) - 0.635
    body.position.y = 0.044 * Math.sin(a * 3.7)
    tail.rotation.x = 0.662 + 0.36 * Math.sin(2.2 * time)
    for (const [i, d] of spray.entries()) {
      const v = (time * 0.393 + 1 - 0.019 * i) % 1
      d.visible = v < 0.413
      if (!d.visible) continue
      const age = v / 0.413,
        spread = 0.463 * age,
        r = 0.055 * Math.sin(age * Math.PI)
      d.position.set(
        spread * Math.sin(2.39 * i),
        0.385 + 2.464 * age * (1 - age),
        spread * Math.cos(2.39 * i),
      )
      d.scale.set(r, r * 1.37, r)
    }
  }
}

export function wildlife(moving: Group) {
  const birds = [
    gull(moving, -6.947, 2.389, 1),
    gull(moving, 6.693, -2.254, 2),
    gull(moving, -0.324, -8.375, 4),
  ]
  const calf = whale(moving, -0.398, 8.074)
  return (time: number, height: number) => {
    for (const fly of birds) fly(time)
    calf(time, height)
  }
}

export function harbourLights(parent: Group) {
  const beam = texture(64, (c) => {
    for (let y = 0; y < 64; y++) {
      const progress = y / 64
      const width = 4 + progress * 28
      const g = c.createLinearGradient(32 - width, 0, 32 + width, 0)
      g.addColorStop(0, 'rgba(255,232,115,0)')
      g.addColorStop(0.5, 'rgba(255,246,195,1)')
      g.addColorStop(1, 'rgba(255,232,115,0)')
      c.fillStyle = g
      c.globalAlpha = (1 - progress) ** 0.73
      c.fillRect(0, y, 64, 1)
    }
  })
  const searchlight = part(
    parent,
    new PlaneGeometry(0.89, 2.13).rotateX(-Math.PI / 2).translate(0, 0, 1.065),
    new MeshBasicMaterial({ transparent: true, depthWrite: false, map: beam, blending: AdditiveBlending }),
    ports[3][0] - 0.06,
    1.278,
    ports[3][1] + 0.023,
  )
  const halo = texture(64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,255,255,.97)')
    g.addColorStop(0.31, 'rgba(255,216,99,.63)')
    g.addColorStop(1, 'rgba(255,196,76,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 64, 64)
  })
  const glows = new InstancedMesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      map: halo,
    }),
    64,
  )
  glows.frustumCulled = false
  parent.add(glows)
  const proxy = new Group()
  proxy.rotation.x = -0.94
  const rand = random(56832)
  const dust = Array.from({ length: 36 }, (_, i) => {
    const side = i % 2 ? 1 : -1
    const x = (i % 4 < 2 ? rand() * 5.48 : 4.326 + rand() * 2.58) * side
    const z = (i % 4 < 2 ? 4.433 + rand() * 2.094 : rand() * 8.415 - 4.12) * (i % 3 ? -1 : 1)
    return { x, z, phase: rand(), speed: 0.125 + 0.207 * rand() }
  })
  function add(x: number, y: number, z: number, s: number) {
    proxy.position.set(x, y, z)
    proxy.scale.setScalar(s)
    proxy.updateMatrix()
    glows.setMatrixAt(glows.count++, proxy.matrix)
  }
  return (time: number, region: number, wins: number) => {
    glows.count = 0
    const angle = time * 0.794
    searchlight.material.opacity = region === 3 ? 0.64 : 0.32
    searchlight.rotation.set(0.416, angle, 0, 'YXZ')
    const beacon = 0.5 + 0.5 * Math.cos(angle)
    add(ports[3][0] - 0.06, 1.298, ports[3][1] + 0.271, 0.456 + 0.424 * beacon)
    for (let i = 0; i < wins; i++)
      add(
        ports[0][0] + (i - 2.5) * 0.177 - 0.095,
        0.927,
        ports[0][1] + 0.544,
        0.249 + 0.038 * Math.cos(time * 3 + i),
      )
    for (const pt of dust) {
      const t = (pt.phase + time * pt.speed) % 1
      const r = (region === 3 ? 0.213 : 0.094) * Math.sin(t * Math.PI)
      add(pt.x + 0.097 * Math.sin(t * tau), region === 3 ? 0.3 + 0.656 * t : 0.138, pt.z + 0.207 * t, r)
    }
    glows.instanceMatrix.needsUpdate = true
  }
}
