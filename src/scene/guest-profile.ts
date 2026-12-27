import bunny from '../art/customer-turn-bunny.webp'
import raccoon from '../art/customer-turn-raccoon.webp'
import bear from '../art/customer-turn-bear.webp'
import leya from '../art/customer-turn-leya.webp'
import layout from '../../art/forest-study/customers/turns.json'
import { n } from './guest-paint'
import type { GuestPose } from './guest-motion'

// Keep just two crop windows per guest. Retarget them together on the
// same simulation tick so the ear tips and collar cannot switch separately.
const { w, h, x, y, unit, columns, frames } = layout
export const turnSheets = [bunny, raccoon, bear, leya]
export function profiles(kind: number) {
  const src = turnSheets[kind]
  const ear = layout.ears[kind]
  const elbow = kind === 2 ? `<ellipse data-elbow cy="${y + 31}" rx="27" ry="30" fill="url(#elbow)"/>` : ''
  return `<defs><image id="turns" href="${src}" width="${w * columns}" height="${h * Math.ceil((frames * 2) / columns)}"/>
    <radialGradient id="elbow" cx=".35" cy=".46" r=".65">
      <stop stop-color="#f89a50"/><stop offset=".73" stop-color="#d36125"/>
      <stop offset="1" stop-color="#aa441b"/>
    </radialGradient></defs>
    <g data-outfit><g data-angle="0" display="none" transform="scale(${unit}) translate(${-x} ${-y})">
      ${elbow}
      <g transform="translate(0 ${ear})"><g data-ear-profile>
        <svg y="${-ear}" width="${w}" height="${ear + 3}" overflow="hidden"><use href="#turns"/></svg>
      </g></g>
      <svg y="${ear}" width="${w}" height="${h - ear}" overflow="hidden"><use href="#turns"/></svg>
    </g></g>`
}

// Cuff centres in collar coordinates, sampled every sixth outward view.
export function elbowPoint(kind: number, view: number) {
  const points = layout.elbows[kind]
  const at = (view / frames) * (points.length - 1)
  const i = Math.min(Math.floor(at), points.length - 2)
  return points[i].map((v, j) => v + (points[i + 1][j] - v) * (at - i))
}

export function profilePlayer(kind: number, frame: SVGElement) {
  const ear = layout.ears[kind]
  const [cap, body] = frame.querySelectorAll('svg')
  const elbow = frame.querySelector('[data-elbow]')
  return (angle: number) => {
    frame.dataset.angle = String(angle)
    frame.setAttribute('display', angle ? 'inline' : 'none')
    if (!angle) return
    const index = Math.abs(angle) - 1 + (angle < 0 ? frames : 0)
    const left = (index % columns) * w
    const top = Math.floor(index / columns) * h
    cap.setAttribute('viewBox', `${left} ${top} ${w} ${ear + 3}`)
    body.setAttribute('viewBox', `${left} ${top + ear} ${w} ${h - ear}`)
    if (elbow) {
      const t = Math.abs(angle) / frames
      const roll = t * t * (3 - 2 * t)
      const seam = angle < 0 ? -58 + 31 * roll : elbowPoint(kind, angle)[0] - 2
      elbow.setAttribute('rx', angle < 0 ? '27' : '20')
      elbow.setAttribute('cy', String(y + (angle < 0 ? 31 : 36)))
      elbow.setAttribute('cx', String(n(x + seam / unit)))
    }
  }
}

// Only the tips above the forehead follow the delayed step. Keep the
// line where they join the crown fixed, even on the rabbit's landing.
export function followStep(part: SVGElement, p: GuestPose) {
  const tilt = (p.ears[p.pivot.view < 0 ? 0 : 1].tip * p.pivot.earFollow * Math.PI) / 180
  part.setAttribute('transform', `matrix(1 0 ${n(-Math.sin(tilt))} ${n(Math.cos(tilt))} 0 0)`)
}
