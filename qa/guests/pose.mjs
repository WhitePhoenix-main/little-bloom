// Use the portrait's coordinates throughout, including after the fronts
// of the paws have moved to the separate SVG above the bouquet.
export function readPose(host, { dt, scale }) {
  if (dt) window.qa.advance(dt)
  const lane = '[data-lane="' + host.dataset.lane + '"]'
  const departing = host.classList.contains('departing')
  const front = departing ? document.querySelector('.guest-hold' + lane) : host
  const upper = host.querySelectorAll('[data-upper-paw]')
  const local = host.querySelector('svg').getScreenCTM().inverse()
  const matrix = (node) => local.multiply(node.getScreenCTM())
  const angle = (m) => (Math.atan2(-m.c, m.d) * 180) / Math.PI
  const rigid = (m, size) =>
    Math.abs(Math.hypot(m.a, m.b) - size) < 0.001 &&
    Math.abs(Math.hypot(m.c, m.d) - size) < 0.001 &&
    Math.abs(m.a * m.c + m.b * m.d) < 0.001
  if (upper.length !== 2) throw new Error('Missing rear paw layer')
  const paws = Array.from(front.querySelectorAll('[data-forearms] [data-paws] [data-paw]'), (paw, i) => {
    const wrist = matrix(paw)
    if (!rigid(wrist, 1) || wrist.a * wrist.d - wrist.b * wrist.c < 0) throw new Error('Distorted wrist')
    const [back, tip] = [upper[i], paw].map((part) => {
      const skin = part.querySelector('[data-skin]')
      const clip = document.getElementById(skin.getAttribute('clip-path').slice(5, -1))
      const path = clip.querySelector('path')
      const texture = skin.querySelector('rect')
      const atlas = matrix(skin)
      const toAtlas = atlas.inverse().multiply(wrist)
      // Both cuts of the source painting must cover a band behind the toes.
      for (const x of [-4, 0, 4]) {
        for (const y of [-10, -6, -3]) {
          const sample = new DOMPoint(x, y).matrixTransform(toAtlas)
          if (!path.isPointInFill(sample) || !texture.isPointInFill(sample))
            throw new Error('Gap between paw layers')
        }
      }
      return {
        atlas,
        shape: path.getAttribute('d'),
        paint: texture.getAttribute('fill'),
        align: skin.getAttribute('transform'),
      }
    })
    if (back.paint !== tip.paint || back.align !== tip.align || !rigid(tip.atlas, scale))
      throw new Error('Mismatched paw artwork')
    for (const k of ['a', 'b', 'c', 'd', 'e', 'f']) {
      if (Math.abs(back.atlas[k] - tip.atlas[k]) > 0.1) throw new Error('Drifting paw layers')
    }
    const cut = [back.shape, tip.shape, tip.paint, tip.align].join('|')
    return { x: wrist.e, y: wrist.f, angle: angle(wrist), cut }
  })
  const profile = host.querySelector('[data-angle][display="inline"]')
  const outfit = host.querySelector('[data-outfit]')
  const coat = matrix(profile ? outfit : host.querySelector('[data-coat]'))
  const collar = new DOMPoint(0, profile ? 0 : -57).matrixTransform(coat)
  const pose = {
    paws,
    x: collar.x,
    y: collar.y,
    tilt: angle(profile ? coat : matrix(host.querySelector('[data-neck]'))),
    lids: Array.from(host.querySelectorAll('[data-lid]'), (lid) => Number(lid.dataset.shut)),
  }
  if (!departing) return pose
  const bow = matrix(document.querySelector('.tray-bouquet.leaving' + lane + ' .bouquet-bow'))
  const knot = new DOMPoint(49, 91).matrixTransform(bow)
  const bloom = new DOMPoint(50, 20).matrixTransform(bow)
  const cheeks = Array.from(host.querySelectorAll('[data-blush] ellipse'), (spot) => {
    const centre = new DOMPoint(spot.cx.baseVal.value, spot.cy.baseVal.value).matrixTransform(matrix(spot))
    return Math.hypot(centre.x - bloom.x, centre.y - bloom.y)
  })
  return {
    ...pose,
    knot: { x: knot.x, y: knot.y, angle: angle(bow) },
    mouth: host.querySelector('[data-lip]')?.getBBox().height,
    cheekDistance: Math.min(...cheeks),
  }
}
