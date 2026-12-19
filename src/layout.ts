import type { Layout } from './sim'
export const pitch = 0.55
export function bedYaw(portrait: boolean) {
  return portrait ? 0.246 : -0.48
}
export const bedWidth = 2.55,
  bedDepth = 1.9
export const approach = 1.89
const v = (x: number, z: number) => ({ x, z })
export function arrange(portrait: boolean) {
  const yaw = bedYaw(portrait)
  function bed(x: number, z: number) {
    return { at: v(x, z), stand: v(x + Math.cos(yaw) * approach, z - Math.sin(yaw) * approach) }
  }
  const layout: Layout & { stall: ReturnType<typeof v> } = portrait
    ? {
        stall: v(0.4, -4.58),
        perch: v(-1.43, 0.96),
        home: v(1.21, 4.99),
        beds: [bed(-0.37, 8.65), bed(-1.27, 5.75), bed(-1.676, 2.61)],
        counter: v(-0.69, -0.21),
        queue: [v(1.21, -0.57), v(2.49, -1.59)],
        entry: v(8, -0.4),
        exit: v(7, 7),
        bend: v(1.72, 2.15),
      }
    : {
        stall: v(3.82, 0.64),
        perch: v(0.73, 0.57),
        home: v(-0.63, 3.82),
        beds: [bed(-4.51, 3.45), bed(-3.12, 0.55), bed(-1.66, -2.36)],
        counter: v(1.27, 3.84),
        queue: [v(3.17, 3.48), v(4.78, 4.16)],
        entry: v(10.3, 6.55),
        exit: v(4.0, 12),
      }
  return layout
}
export function framing(width: number, height: number) {
  const aspect = width / height
  const portrait = aspect < 0.89
  const h = portrait ? Math.max(14.07, 6.5 / aspect) : Math.max(6.95, 12.35 / aspect)
  return { portrait, w: h * aspect, h }
}
