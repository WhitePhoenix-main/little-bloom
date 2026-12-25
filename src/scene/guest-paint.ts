import atlas from '../../art/forest-study/customers/customers.json'
import bunny from '../art/customer-bunny.webp?inline'
import raccoon from '../art/customer-raccoon.webp?inline'
import bear from '../art/customer-bear.webp?inline'
import leya from '../art/customer-leya.webp?inline'
import { balance } from '../shop'

// Artwork coordinates always refer to the untrimmed source atlas. Pivots
// include the small horizontal offset of the bear in his frame.
export const portraits = (['bunny', 'raccoon', 'bear', 'leya'] as const).map((name, kind) => {
  const { frame, anchor } = atlas.frames[name]
  const { x, y, w, h } = frame
  return {
    x,
    y,
    w,
    h,
    src: [bunny, raccoon, bear, leya][kind],
    cx: x + w * anchor.x,
    cy: y + h * anchor.y,
    direction: kind % 2 ? -1 : 1,
    eyeAngle: [-12, -15, -17, 10][kind],
  }
})
export const zoom = balance.counter.guests.artScale
export const n = (v: number) => Math.round(v * 1000) / 1000
export const move = (x: number, y: number, angle = 0) => `translate(${n(x)} ${n(y)}) rotate(${n(angle)})`
export const sides = (draw: (s: number) => string) => [-1, 1].map(draw).join('')

export function texture(id: string, x: number, y: number, w: number, h: number) {
  return {
    pattern: `<pattern id="${id}" width="1" height="1" viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="none"><use href="#sheet"/></pattern>`,
    rect: `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${id})"/>`,
  }
}
export function guestPaint(kind: number) {
  const { x, y, w, h, src } = portraits[kind]
  return `<defs>
    <image id="sheet" x="${x}" y="${y}" width="${w}" height="${h}" href="${src}"/>
    <filter id="feather" x="-35%" y="-50%" width="170%" height="200%"><feGaussianBlur stdDeviation="1.7"/></filter>
    <radialGradient id="shadow"><stop stop-color="#4f1b1e" stop-opacity=".58"/><stop offset="1" stop-color="#4f151b" stop-opacity="0"/></radialGradient>
    <radialGradient id="rose"><stop stop-color="#fe6858" stop-opacity=".68"/><stop offset="1" stop-color="#ff7965" stop-opacity="0"/></radialGradient>
    <linearGradient id="mouth" x2="0" y2="1"><stop stop-color="#4f1112"/><stop offset=".46" stop-color="#7c1d21"/><stop offset="1" stop-color="#ba3842"/></linearGradient>
    <radialGradient id="tongue" cx=".46" cy=".27" r=".58"><stop stop-color="#ff8d81"/><stop offset="1" stop-color="#d34349"/></radialGradient>
    </defs>`
}
