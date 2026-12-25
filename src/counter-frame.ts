import { balance } from './shop'

// Normalised coordinates shared by the 3D camera, order bubbles and touch targets.
// The back edge of the worktop is the line y = z = 0 in the scene.
export function counterFrame(width: number, height: number, equipped = false, slots = 4) {
  const ratio = width / height
  const portrait = ratio < 0.89
  const framing = balance.counter.framing
  const sideOrders = ratio >= framing.sideOrdersRatio
  const h = Math.max(7.7, 5.6 / ratio)
  const w = h * ratio
  const angle = portrait ? 0.55 : 0.485
  const rise = portrait && equipped ? 0.031 : 0
  const edge = sideOrders ? framing.counterLine : portrait ? 0.467 - rise : 0.46
  const lane = w * (portrait ? 0.235 : 0.19)
  const customer = sideOrders
    ? Math.min(w * framing.customerWidth, h * framing.customerHeight)
    : Math.min(w * (portrait ? 0.149 : 0.135), h * 0.114)
  // Geometry follows the two paintings. Vertical coordinates on the desk are
  // measured from its back edge so the tool shelf can move independently.
  const depth = sideOrders
    ? equipped
      ? framing.equippedDepth
      : framing.deskDepth
    : portrait
      ? equipped
        ? 0.29
        : 0.306
      : equipped
        ? 0.306
        : 0.396
  const desk = h * depth
  const trayY = edge + depth * (portrait ? 0.26 : 0.55)
  const plateW = w * (portrait ? 0.357 : 0.193)
  const plateH = desk * (portrait ? 0.39 : 0.49)
  const tray = Math.min(plateW * 1.14, plateH * 1.21)
  const spacing = w * (portrait ? 0.313 : 0.244)
  const boxW = spacing * 0.967
  const shelfEnd = portrait ? 0.897 - rise : equipped ? 0.838 : 0.989
  const shelfHeight = (shelfEnd - edge - depth + (portrait ? 0.018 : 0.046)) * h
  const boxH = Math.min(shelfHeight, boxW * 0.81)
  const base = shelfEnd - (shelfHeight - boxH) / (2 * h)
  const pot = Math.min(boxW * 0.58, boxH * 0.69)
  const station = (x: number, y: number, width: number, height: number) => ({
    x: w * x,
    y: h * edge + desk * y,
    width: w * width,
    height: desk * height,
  })
  // Paper and ribbon use mirrored columns in landscape and two rows on a phone.
  const supplies = Array.from({ length: 6 }, (_, i) => {
    const k = i % 3
    if (portrait) return station(0.102 + 0.178 * k, i < 3 ? 0.628 : 0.838, 0.164, 0.195)
    const inset = 0.15 - k * 0.021
    return station(i < 3 ? inset : 1 - inset, 0.18 + k * 0.262, 0.12 + k * 0.014, 0.254)
  })
  const register = portrait ? station(0.895, 0.732, 0.188, 0.343) : station(0.5, 0.213, 0.135, 0.376)
  const scissors = portrait ? station(0.67, 0.73, 0.178, 0.32) : station(0.5, 0.624, 0.116, 0.355)
  const gear = equipped ? Math.min(w * 0.154, (w * 0.676) / slots, h * (portrait ? 0.126 : 0.174)) : 0
  const gearHeight = Math.min(gear, h * (portrait ? 0.108 : 0.146))
  const gearY = portrait ? 0.935 : 0.913
  const z = (fraction: number) => ((fraction - edge) * h) / Math.sin(angle)
  const padX = (pad: number) => (pad ? lane : -lane)
  // Each place contains a guest and, in landscape, their card on the right.
  // Keep the entire row together on ultrawide screens.
  const pitch =
    (sideOrders ? Math.min(w * framing.rowWidth, h * framing.rowLimit) : w) / balance.shifts.tickets
  const maxWidth = Math.min(w * framing.orderWidth, h * framing.orderHeightRatio)
  // The portrait is mirrored on the right, but the order always goes on its
  // right. Measure both sides from the portrait anchor, in customer units.
  // Each place is self-contained so a sale cannot shift any waiting guest.
  const seats = Array.from({ length: balance.shifts.tickets }, (_, lane) => {
    const side = lane % 2
    const centre = (side ? 1 : -1) * (Math.floor(lane / 2) + 0.5) * pitch
    return framing.orderFit.map((fit) => {
      if (!sideOrders) return { x: centre, orderOffset: 0, orderWidth: 0, tip: 0 }
      const before = customer * fit.before[side]
      const own = customer * fit.own[side]
      const cardSpace = pitch - Math.max(customer * framing.guestSpace, before + own)
      const orderWidth = Math.min(maxWidth, cardSpace)
      const extra = Math.min(customer * framing.extraClearance, (cardSpace - orderWidth) / 2)
      return {
        x: centre + (before - own - orderWidth) / 2,
        orderOffset: own + extra + orderWidth / 2,
        orderWidth,
        tip: fit.tip[side] * orderWidth,
      }
    })
  })
  return {
    w,
    h,
    portrait,
    sideOrders,
    seats,
    angle,
    edge,
    lane,
    customer,
    spacing,
    pot,
    tray,
    trayY,
    base,
    desk,
    plateW,
    plateH,
    boxW,
    boxH,
    supplies,
    register,
    slots,
    gear,
    gearHeight,
    gearY,
    scissors,
    z,
    padX,
  }
}
export type CounterFrame = ReturnType<typeof counterFrame>
