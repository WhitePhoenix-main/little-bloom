import { isRightLane, type CounterFrame } from '../counter'
import { bouquetArt } from '../bouquet-art'
import { bouquetFlowers } from '../counter-flowers'
import { papers, stemOrigins } from '../packaging'
import type { Profile } from '../profile'
import { bowTied, type Ticket } from '../shifts'
import { balance } from '../shop'
import { smooth } from './flowers'
import { bouquetLift, guestUnit, type GuestPose } from './guest-motion'

const timing = balance.counter
const mix = (a: number, b: number, t: number) => a + (b - a) * t

// Read the destination from the order drawing itself. Its SVG is painted
// back to front, so the first stem in the recipe is the last one in the DOM.
function stems(root: SVGSVGElement, ticket: Ticket) {
  const flowers = Array.from(root.querySelectorAll<SVGSVGElement>('svg[data-stem]')).reverse()
  const origins = stemOrigins(
    flowers.map((el) => Number(el.dataset.stem)),
    ticket.arrangement?.order,
  )
  return flowers.map((flower, i) => {
    const size = flower.width.baseVal.value
    const x = flower.x.baseVal.value + size / 2
    const y = flower.y.baseVal.value + size / 2
    const start = origins[i]
    const row = Math.floor(start / 3)
    const width = Math.min(3, flowers.length - 3 * row)
    const offset = (start % 3) - (width - 1) / 2
    const spread = flowers.length > 3 ? 41 : [0, 82, 61, 48][width]
    const side = Math.sign(start - i)
    return (t: number) => {
      if (t === 1) {
        flower.removeAttribute('transform')
        return
      }
      // A crossing pair travels on different arcs as the paper closes.
      const cross = side * Math.sin(Math.PI * t)
      const cx = mix(50 + offset * (width === 2 ? 52 : 44), x, t)
      const cy = mix(55 + Math.abs(offset) * 4 - row * 28, y, t) - 12 * cross
      const scale = mix(spread / size, 1, t) + cross * 0.08
      flower.setAttribute(
        'transform',
        `translate(${cx} ${cy}) rotate(${offset * 18 * (1 - t)}) scale(${scale}) translate(${-x} ${-y})`,
      )
    }
  })
}

// The paper opens around the knot. The two sides close in succession, then
// a single, seamless front covers the stems just like the sample on the card.
function drawing(host: HTMLElement, ticket: Ticket, p: Profile) {
  host.innerHTML = bouquetArt(ticket, bouquetFlowers(p.shift.outlet), 'tray')
  const root = host.querySelector('svg')!
  const flowers = stems(root, ticket)
  const back = root.querySelector<SVGGElement>('.bouquet-back')!
  const front = root.querySelector<SVGGElement>('.bouquet-front')!
  const bow = root.querySelector<SVGImageElement>('.bouquet-bow')!
  const sleeve = back.querySelector('image')!
  const ns = 'http://www.w3.org/2000/svg'
  const sheet = document.createElementNS(ns, 'path')
  const paper = papers[ticket.design.paper]
  sheet.setAttribute('fill', paper.edge)
  sheet.setAttribute('stroke', paper.face)
  sheet.setAttribute('stroke-width', '1.6')
  let wings: SVGGElement[] | undefined
  let lastFold = -1
  let lastTie = -1
  function fold(progress: number) {
    if (lastFold === progress) return
    lastFold = progress
    const closed = progress === 1
    const arranged = smooth(progress, 0.05, 0.86)
    for (const move of flowers) move(arranged)
    front.style.display = closed ? '' : 'none'
    back.style.opacity = closed ? '' : String(smooth(progress, 0, 0.13))
    if (closed || !progress) {
      wings?.forEach((wing) => wing.remove())
      wings = undefined
      sheet.remove()
      sleeve.style.opacity = ''
      return
    }
    if (!sheet.parentNode) back.prepend(sheet)
    const reveal = smooth(progress, 0.68, 0.94)
    sleeve.style.opacity = String(reveal)
    sheet.setAttribute('opacity', String(1 - reveal))
    const gap = 1 - smooth(progress, 0.12, 0.83)
    const left = 5 - gap * 23
    const top = 43 + gap * 19
    sheet.setAttribute(
      'd',
      `M${left} ${top} Q${left} 32 50 40 Q${100 - left} 32 ${100 - left} ${top} L63 91 Q50 97 37 91Z`,
    )
    wings ??= [
      '4,43 12,49 34,56 43,60 51,68 39,92 51,94 51,110 4,110',
      '49,68 57,60 66,56 88,49 96,43 96,110 49,110 49,94 35,92',
    ].map((points, i) => {
      const wing = front.cloneNode(true) as SVGGElement
      const clip = document.createElementNS(ns, 'clipPath')
      clip.id = 'paper-fold-' + host.dataset.lane + '-' + i
      const outline = document.createElementNS(ns, 'polygon')
      outline.setAttribute('points', points)
      clip.append(outline)
      wing.prepend(clip)
      wing.removeAttribute('style')
      wing.setAttribute('clip-path', 'url(#' + clip.id + ')')
      front.before(wing)
      return wing
    })
    wings.forEach((wing, i) => {
      const open = 1 - smooth(progress, i ? 0.25 : 0.1, i ? 0.98 : 0.82)
      const side = i ? 1 : -1
      wing.setAttribute('opacity', String(smooth(progress, 0, 0.14)))
      wing.setAttribute('transform', `rotate(${side * 31 * open} 50 91)`)
    })
  }
  function tie(t: number) {
    if (lastTie === t) return
    lastTie = t
    if (t === 1) bow.removeAttribute('transform')
    else {
      const pop = t + 0.5 * Math.sin(Math.PI * t)
      bow.setAttribute(
        'transform',
        `translate(49 91) rotate(${(t - 1) * 52}) scale(${pop}) translate(-49 -91)`,
      )
    }
  }
  return { fold, tie }
}

// A sold bouquet leaves its physical tray and follows the selected customer.
// The same tray can hold the next arrangement while this one is in flight.
export function trayBouquet(parent: HTMLElement, ticket: Ticket, pad: number, lane = pad) {
  const host = document.createElement('div')
  host.className = 'tray-bouquet'
  host.dataset.lane = String(lane)
  let art: ReturnType<typeof drawing> | undefined
  let key = ''
  let wasTied: boolean | undefined
  let tiedAt = -Infinity

  function pose(
    p: Profile,
    f: CounterFrame,
    grip: Pick<GuestPose['grip'], 'x' | 'y' | 'angle'>,
    age: number,
    instant: boolean,
  ) {
    const { game, shift } = p
    if (!ticket.packed.some(Boolean)) {
      if (art) {
        host.remove()
        art = undefined
        wasTied = undefined
      }
      return
    }
    const a = ticket.arrangement
    const next = [ticket.packed, ticket.design.paper, ticket.design.ribbon, a?.sprigs, a?.charm].join('|')
    if (!art || key !== next) {
      if (!host.parentNode) parent.append(host)
      art = drawing(host, ticket, p)
      key = next
    }
    const departing = age >= 0
    const tied = bowTied(ticket)
    if (tied && wasTied === false) tiedAt = game.time
    wasTied = tied
    const progress = ticket.wrapping
      ? Math.max(0, 1 - ticket.wrapping / shift.wrapTime(game))
      : a?.paper || tied
        ? 1
        : 0
    art.fold(instant && ticket.wrapping ? 1 : progress)
    art.tie(!tied ? 0 : instant || departing ? 1 : smooth(game.time - tiedAt, 0, timing.tieSeconds))

    const lift = bouquetLift(age)
    const arc = Math.sin(lift * Math.PI)
    const unit = innerHeight / f.h
    const bottom = f.trayY * f.h + f.plateH * 0.41
    const height = Math.min(f.tray, bottom - (f.edge + 0.007) * f.h)
    const x = mix(f.padX(pad), grip.x, lift)
    const y = mix(bottom, grip.y, lift) - f.customer * 0.24 * arc
    const scale = mix(1, (guestUnit(f) * timing.guests.bouquetHeight) / height, lift) + 0.065 * arc
    const sway = instant ? 0 : Math.sin((game.time + pad) * 3) * 2.1
    const angle =
      mix(sway, grip.angle, lift) + (isRightLane(lane) ? 1 : -1) * arc * timing.guests.catch.flightTilt
    host.classList.toggle('leaving', departing)
    host.style.height = height * unit + 'px'
    host.style.transform = `translate3d(calc(-50% + ${x * unit}px),calc(-100% + ${y * unit}px),0) rotate(${angle}deg) scale(${scale})`
  }
  return { pose, remove: () => host.remove() }
}
