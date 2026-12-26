import {
  DepthTexture,
  DirectionalLight,
  DynamicDrawUsage,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
  type Object3D,
} from 'three'
import { pitch } from '../layout'
import { detail, isContact } from './primitives'

// Keep the source models alive when swapping flowers. Only the instance
// buffers and cloned paints belong to the batch. Geometry and maps are shared.
const instances = new WeakMap<InstancedMesh, Mesh[]>()
export function unbatch(parent: Group) {
  for (const child of [...parent.children]) {
    if (!(child instanceof InstancedMesh)) continue
    const sources = instances.get(child)
    if (!sources) continue
    for (const mesh of sources) mesh.layers.set(0)
    child.removeFromParent()
    child.dispose()
    child.material.dispose()
    instances.delete(child)
  }
}

// Preserve the character hierarchies. Repeated opaque parts use per-instance colours
// and are submitted once per geometry instead of once per petal.
export function batch(parent: Group, dynamic: boolean) {
  const groups = new Map<string, Mesh[]>()
  parent.traverse((node) => {
    if (!(node instanceof Mesh) || Array.isArray(node.material)) return
    const m = node.material
    // Contact shadows have one tint. Within each opacity their relative order is immaterial.
    let key: string
    if (isContact(m)) key = 'shade-' + m.id
    else {
      if (!(m instanceof MeshStandardMaterial) || m.transparent || m.side !== 0 || m.emissive.getHex() !== 0)
        return
      key = [node.geometry.id, m.map?.id, m.roughness, node.castShadow, node.receiveShadow].join()
    }
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(node)
  })
  const updates: (() => void)[] = []
  for (const meshes of groups.values()) {
    if (meshes.length < 2) continue
    const first = meshes[0]
    const paint = (first.material as MeshStandardMaterial | MeshBasicMaterial).clone()
    paint.onBeforeCompile = (first.material as MeshStandardMaterial).onBeforeCompile
    paint.color.set(0xffffff)
    const batch = new InstancedMesh(first.geometry, paint, meshes.length)
    instances.set(batch, meshes)
    if (dynamic) batch.instanceMatrix.setUsage(DynamicDrawUsage)
    batch.frustumCulled = false
    batch.castShadow = first.castShadow
    batch.receiveShadow = first.receiveShadow
    for (const mesh of meshes) mesh.layers.set(1)
    parent.add(batch)
    const palette: number[] = []
    updates.push(() => {
      let count = 0
      let dirty = false
      for (const mesh of meshes) {
        let visible = true
        for (let p: Mesh['parent'] = mesh; p && p !== parent; p = p.parent) {
          if (!p.visible) {
            visible = false
            break
          }
        }
        if (!visible) continue
        batch.setMatrixAt(count, mesh.matrixWorld)
        const material = mesh.material as MeshStandardMaterial | MeshBasicMaterial
        if (palette[count] !== material.id) {
          palette[count] = material.id
          batch.setColorAt(count, material.color)
          dirty = true
        }
        count++
      }
      batch.count = count
      batch.instanceMatrix.needsUpdate = true
      if (dirty && batch.instanceColor) batch.instanceColor.needsUpdate = true
    })
  }
  function update() {
    parent.updateMatrixWorld()
    for (const run of updates) run()
  }
  if (!dynamic) {
    update()
    parent.traverse((node) => (node.matrixAutoUpdate = false))
  }
  return update
}

// Orthographic projection gives a linear depth scale. Short opposing sample
// pairs darken creases without darkening the entire sloping garden path.
const fragmentShader = `
uniform sampler2D beauty;
uniform sampler2D depth;
uniform vec2 world;
uniform float span;
varying vec2 vUv;
float sampleAO(vec2 delta,float z,float r) {
  float h=(z-texture2D(depth,vUv+delta).x)*span;
  return clamp(h/r,-1.,1.)*(1.-smoothstep(.15,.55,abs(h)));
}
void main() {
  vec4 pixel=texture2D(beauty,vUv);
  vec3 c=pixel.rgb;
  #if MSAA == 0
    // The economy profile omits MSAA. Soften contrast edges with two colour taps.
    float luminance=dot(c,vec3(.299,.587,.114));
    vec2 gradient=vec2(dFdx(luminance),dFdy(luminance));
    vec2 offset=.48*gradient/(length(gradient)+.0001)/vec2(textureSize(beauty,0));
    vec3 neighbours=.5*(texture2D(beauty,vUv+offset).rgb+texture2D(beauty,vUv-offset).rgb);
    c=mix(c,neighbours,.74*smoothstep(.04,.31,length(gradient)));
  #endif
  float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float angle=noise*6.283;
  float z=texture2D(depth,vUv).x;
  float ao=0.;
  for(int i=0;i<AO_PAIRS;i++){
    float s=(float(i)+.5)/float(AO_PAIRS);
    float r=.023+.3*s*s;
    vec2 delta=vec2(cos(angle),sin(angle))*r/world;
    float pair=sampleAO(delta,z,r)+sampleAO(-delta,z,r);
    ao+=max(0.,pair-.09);
    angle+=2.39996;
  }
  c*=exp(-vec3(.031,.041,.048)*ao*(16./float(AO_PAIRS)));
  float glow=pow(max(0.,1.-length((vUv-vec2(-.025,1.04))*vec2(1.2,1.))),4.);
  c+=vec3(.56,.39,.066)*glow;
  c+=.011*(noise-.5)*sqrt(c);
  // The bouquet and local tools share the canvas with the painted counter.
  // Convert coverage edges in straight colour, then premultiply for the browser.
  gl_FragColor=vec4(c/max(pixel.a,0.001),pixel.a);
  #include <colorspace_fragment>
  gl_FragColor.rgb*=pixel.a;
}
`
export type Quality = 'auto' | 'eco' | 'high'

const presets = {
  desktop: { pixels: 2450000, shadowSize: 2048, aoPairs: 16, samples: 4, dpr: 2, landscape: 1.6 },
  mobile: { pixels: 900000, shadowSize: 1024, aoPairs: 8, samples: 4, dpr: 1.6, landscape: 1.5 },
  eco: { pixels: 540000, shadowSize: 768, aoPairs: 5, samples: 0, dpr: 1.24, landscape: 1.18 },
}

export function studio(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, powerPreference: 'high-performance' })
  // Collect the whole frame, including the shadow and postprocessing passes.
  renderer.info.autoReset = false
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  // A touch-enabled laptop can still have a mouse as its primary pointer.
  const mobile = navigator.maxTouchPoints > 0 && matchMedia('(pointer:coarse)').matches
  let mode: Quality = 'auto'
  let settings = mobile ? presets.mobile : presets.desktop
  let adaptiveScale = 1
  const scene = new Scene()
  // The scene stays at the identity transform. Three.js normally walks all
  // its children, including every previously visited, now hidden location.
  scene.matrixWorldAutoUpdate = false
  function updateVisibleRoots() {
    for (const root of scene.children) if (root.visible) root.updateMatrixWorld()
  }
  function applyGeometry(root: Object3D) {
    root.traverse((node) => {
      if (node instanceof Mesh && node.layers.isEnabled(0))
        node.geometry = detail(node.geometry, settings !== presets.desktop)
    })
  }
  // The other location and screen orientation are created lazily.
  scene.addEventListener('childadded', ({ child }) => applyGeometry(child))
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 80)
  camera.position.set(0, 40 * Math.sin(pitch), 40 * Math.cos(pitch))
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  const sky = new HemisphereLight(0xfff8ee, 0xffd5a4, 1.56)
  const key = new DirectionalLight(0xfff0ce, 2.52)
  key.position.set(-8, 12, 1.67)
  key.castShadow = true
  key.shadow.mapSize.setScalar(settings.shadowSize)
  Object.assign(key.shadow.camera, { left: -10, right: 10, bottom: -11, top: 11, near: 0.1, far: 32 })
  key.shadow.normalBias = 0.036
  key.shadow.bias = -0.00032
  key.shadow.intensity = 0.76
  const fill = new DirectionalLight(0xfff6f1, 0.85)
  fill.position.set(1, 1, 7)
  const edge = new DirectionalLight(0xffefc6, 1.3)
  edge.position.set(-4, 1, -6)
  scene.add(key, sky, fill, edge)
  const target = new WebGLRenderTarget(1, 1, {
    depthTexture: new DepthTexture(1, 1),
    samples: settings.samples,
  })
  const post = new Scene()
  const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const world = new Vector2()
  const material = new ShaderMaterial({
    defines: { AO_PAIRS: settings.aoPairs, MSAA: settings.samples },
    uniforms: {
      world: { value: world },
      beauty: { value: target.texture },
      depth: { value: target.depthTexture },
      span: { value: camera.far - camera.near },
    },
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader,
  })
  post.add(new Mesh(new PlaneGeometry(2, 2), material))
  function resolution() {
    const scale =
      Math.min(
        Math.max(1.34, devicePixelRatio),
        innerWidth < 700 ? settings.dpr : settings.landscape,
        Math.sqrt(settings.pixels / (innerWidth * innerHeight)),
      ) * adaptiveScale
    const width = Math.max(1, Math.round(innerWidth * scale)),
      height = Math.max(1, Math.round(innerHeight * scale))
    renderer.setSize(width, height, false)
    target.setSize(width, height)
    key.shadow.mapSize.setScalar(settings.shadowSize)
    key.shadow.radius = (3.67 * settings.shadowSize) / presets.desktop.shadowSize
  }
  let last = 0,
    intervals = 0,
    elapsed = 0,
    fastWindows = 0
  function resetAdaptive() {
    last = intervals = elapsed = fastWindows = 0
    adaptiveScale = 1
  }
  function resize(w: number, h: number, angle = pitch, dx = 0, dy = 0) {
    world.set(w, h)
    camera.position.set(0, 40 * Math.sin(angle), 40 * Math.cos(angle))
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    Object.assign(camera, { left: -w / 2 - dx, right: w / 2 - dx, top: h / 2 + dy, bottom: -h / 2 + dy })
    camera.updateProjectionMatrix()
    resetAdaptive()
    resolution()
  }
  function setQuality(next: Quality) {
    if (next === mode) return
    mode = next
    settings = mode === 'eco' ? presets.eco : mode === 'auto' && mobile ? presets.mobile : presets.desktop
    resetAdaptive()
    applyGeometry(scene)
    if (material.defines.AO_PAIRS !== settings.aoPairs || material.defines.MSAA !== settings.samples) {
      material.defines.AO_PAIRS = settings.aoPairs
      material.defines.MSAA = settings.samples
      material.needsUpdate = true
    }
    if (target.samples !== settings.samples) {
      target.dispose()
      target.samples = settings.samples
    }
    resolution()
  }
  // Ignore rapid input-triggered draws and tab pauses. Require sustained low
  // frame rates to step down and a longer recovery before increasing resolution.
  function adapt() {
    const now = performance.now()
    const delta = now - last
    if (delta < 5) return
    last = now
    if (delta > 250) {
      intervals = elapsed = fastWindows = 0
      return
    }
    elapsed += delta
    if (++intervals < 36) return
    const mean = elapsed / intervals
    intervals = elapsed = 0
    fastWindows = mean < 22 ? fastWindows + 1 : 0
    const desired =
      mean > 36
        ? Math.max(0.7, adaptiveScale - 0.1)
        : fastWindows >= 4
          ? Math.min(1, adaptiveScale + 0.1)
          : adaptiveScale
    if (Math.abs(desired - adaptiveScale) < 0.01) return
    adaptiveScale = Math.round(desired * 10) / 10
    fastWindows = 0
    resolution()
  }
  function stats() {
    const { calls, triangles } = renderer.info.render
    return {
      mode,
      mobile,
      width: target.width,
      height: target.height,
      pixels: target.width * target.height,
      shadowSize: key.shadow.map?.width ?? settings.shadowSize,
      samples: target.samples,
      aoPairs: settings.aoPairs,
      calls,
      triangles,
      adaptiveScale,
    }
  }
  // Start shader compilation together so the loading animation can keep painting.
  function prepare() {
    renderer.setRenderTarget(target)
    const world = renderer.compileAsync(scene, camera)
    renderer.setRenderTarget(null)
    return Promise.all([world, renderer.compileAsync(post, flat)])
  }
  function draw(overIllustration = false) {
    if (mode === 'auto' && mobile) adapt()
    updateVisibleRoots()
    renderer.info.reset()
    renderer.setClearAlpha(overIllustration ? 0 : 1)
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(post, flat)
  }
  function resources() {
    const { geometries, textures } = renderer.info.memory
    return { geometries, textures, programs: renderer.info.programs?.length ?? 0 }
  }
  return { scene, resize, prepare, draw, setQuality, stats, resources, updateVisibleRoots }
}
