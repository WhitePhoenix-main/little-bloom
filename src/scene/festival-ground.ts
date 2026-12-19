import { ClampToEdgeWrapping, Group, MeshStandardMaterial, PlaneGeometry } from 'three'
import { part, random, texture } from './primitives'
import { tau } from './festival-parts'

// A hand-built map in world coordinates receives the same light and shadows
// as the stands. The fragment program animates ripples and the Milky Way.
function paint(c: CanvasRenderingContext2D, id: number) {
  const rain = random(126)
  const colour = [
    ['#ffdca3', '#ffcf81', '#c7e66c', '#77c268', '#5ba961'],
    ['#479abb', '#2876a7', '#2d608c', '#3d407d', '#262a5c'],
    ['#584c99', '#433478', '#2a2058', '#48295c', '#202152'],
  ][id]
  c.save()
  c.translate(512, 512)
  c.scale(48, 48)
  const gradient = c.createRadialGradient(-0.7, -0.3, 1, 0, 0, 10.5)
  const stops = id === 0 ? [0, 0.328, 0.561, 0.76, 1] : [0, 0.253, 0.5, 0.75, 1]
  for (const [i, t] of stops.entries()) gradient.addColorStop(t, colour[i])
  c.fillStyle = gradient
  c.fillRect(-11, -11, 22, 22)
  function circle(x: number, z: number, r: number, fill: string, ry = r) {
    c.beginPath()
    c.ellipse(x, z, r, ry, 0, 0, tau)
    c.fillStyle = fill
    c.fill()
  }
  if (id === 0) {
    c.fillStyle = '#ffdb9c'
    c.fillRect(-11, -3.98, 22, 7.96)
    c.fillRect(-3.17, -10.7, 6.34, 21.4)
    for (const z of [-3.88, 3.88]) {
      for (let j = 0; j < 20; j++) {
        c.fillStyle = ['#d29236', '#fff6cf', '#e89058'][j % 3]
        c.fillRect(-11 + j * 1.11, z - 0.04, 1.08, 0.08)
      }
    }
    for (let i = 0; i < 530; i++) {
      const x = rain() * 22 - 11,
        z = rain() * 22 - 11
      const walk = Math.abs(z) < 4 || Math.abs(x) < 3.15
      circle(
        x,
        z,
        0.035 + 0.08 * rain(),
        walk ? (i % 2 ? '#f0ab6b49' : '#fff6b977') : i % 2 ? '#fffda838' : '#449f4927',
        0.065,
      )
    }
    for (let j = -1; j < 2; j++) {
      c.strokeStyle = '#ffecb6'
      c.lineWidth = 0.039
      c.setLineDash([0.192, 0.21])
      c.beginPath()
      c.moveTo(-11, j * 2.82)
      c.lineTo(11, j * 2.82)
      c.stroke()
    }
  } else if (id === 1) {
    for (let i = 0; i < 590; i++) {
      const x = rain() * 22 - 11,
        z = rain() * 22 - 11
      circle(x, z, 0.08 + rain() ** 2 * 0.31, i % 3 ? '#7bceef33' : '#00337028', 0.016 + rain() * 0.04)
    }
    for (const x of [-4.3, 4.3])
      for (let i = 0; i < 70; i++) {
        const z = rain() * 9 - 6
        circle(x + (rain() - 0.5) * 0.81, z, 0.03 + rain() * 0.47, '#ffb33041', 0.017 + rain() * 0.039)
      }
  } else {
    c.rotate(-0.43)
    const g = c.createLinearGradient(0, -7, 0, 8)
    for (const [i, s] of ['#44449a00', '#9066bb1a', '#20ddeb47', '#ff518745', '#44449a00'].entries())
      g.addColorStop(i * 0.25, s)
    c.fillStyle = g
    c.fillRect(-16, -7, 32, 15)
    for (let i = 0; i < 1320; i++) {
      const x = rain() * 29 - 14.5,
        z = (rain() + rain() + rain() - 1.66) * 8.5
      circle(x, z, 0.012 + rain() ** 6 * 0.045, i % 2 ? '#d4faff9f' : '#ffc9a595')
    }
    c.rotate(0.43)
    for (const r of [3.74, 4.13, 4.2, 5.83, 6.29, 6.46, 7.69]) {
      c.lineWidth = r === 4.13 ? 0.048 : 0.016
      c.strokeStyle = r > 6 ? '#feeff84a' : '#ffa467b1'
      c.beginPath()
      c.arc(0, 0, r, 0, tau)
      c.stroke()
    }
    for (let j = 0; j < 72; j++) {
      const x = Math.sin((tau * j) / 72),
        z = Math.cos((tau * j) / 72)
      const far = j % 3 ? 3.9 : 4.05
      c.strokeStyle = '#ffe2a8'
      c.lineWidth = j % 3 ? 0.015 : 0.038
      c.beginPath()
      c.moveTo(x * 3.76, z * 3.76)
      c.lineTo(x * far, z * far)
      c.stroke()
      circle(4.18 * x, 4.18 * z, 0.043, j % 2 ? '#ff8b89' : '#fdeb9b')
    }
  }
  // With the narrowest field the camera also sees the clamped edges of
  // the ground map. Fade tiny star and ripple marks before those edges
  // so their last texel cannot streak behind the credits.
  if (id !== 0) {
    for (let edge = 0; edge < 4; edge++) {
      const fade = c.createLinearGradient(9.9, 0, 10.56, 0)
      fade.addColorStop(0, colour[4] + '00')
      fade.addColorStop(1, colour[4])
      c.fillStyle = fade
      c.fillRect(9.9, -11, 1.1, 22)
      c.rotate(Math.PI / 2)
    }
  }
  c.restore()
}

export function fairground(root: Group) {
  const map = texture(1024, () => {})
  map.wrapS = map.wrapT = ClampToEdgeWrapping
  const ctx = (map.image as HTMLCanvasElement).getContext('2d')!
  const material = new MeshStandardMaterial({ map, roughness: 0.92 })
  const clock = { value: 0 },
    place = { value: -1 }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { festTime: clock, venue: place })
    const header = 'uniform float festTime;uniform float venue;varying vec2 lawn;\n'
    shader.vertexShader =
      header +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
     lawn=position.xz;
     vMapUv=.5+lawn*vec2(.046875,-.046875);`,
      )
    shader.fragmentShader =
      header +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
    if(venue>.5){
     vec2 p=lawn;
     if(venue<1.5){
       float delta=sin(dot(p,vec2(2.94,1.03))+1.64*festTime)+cos(p.x*1.94-p.y*2.1-.75*festTime);
       float ripples=sin(p.x*1.64+p.y*8.01+delta*1.25-festTime*1.65)+cos(2.54*p.x-p.y*4.92+delta+festTime*.66);
       float glow=sin(26.65*p.y-.76*festTime+2.35*delta)+.8*sin(1.7*festTime+p.x*4.+p.y*10.);
       float moon=1.-smoothstep(.2,2.4,abs(p.x+.3*delta)+.23*p.y);
       diffuseColor.rgb*=1.+.117*ripples;
       diffuseColor.rgb+=vec3(.09,.17,.19)*(1.+ripples*.13)*moon;
       diffuseColor.rgb+=mix(vec3(.48,.88,.95),vec3(1.,.84,.5),moon)*smoothstep(1.05,1.8,glow)*smoothstep(.41,1.57,ripples);
     }else{
       float wave=sin(p.y*.93+.36*festTime)+.48*cos(p.x*1.4-.31*festTime);
       float light=sin(1.15*p.x-wave*.83+.24*festTime)+cos(p.y*.75+wave);
       diffuseColor.rgb+=vec3(.014,.007,.023)*(1.+light*.43)*wave*wave;
     }
    }`,
      )
  }
  const ground = part(root, new PlaneGeometry(160, 160).rotateX(-Math.PI / 2), material)
  ground.castShadow = false
  return {
    show(id: number) {
      if (place.value === id) return
      place.value = id
      paint(ctx, id)
      map.needsUpdate = true
    },
    update(time: number) {
      clock.value = time
    },
  }
}
