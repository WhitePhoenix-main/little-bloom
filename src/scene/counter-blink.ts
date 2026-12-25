// Coordinates in the four guest WebPs. Each contour runs from the outer
// cheek to the muzzle, so the same curve works in reverse on the right.
const eyes = [
  {
    size: [288, 484],
    left: [90, 229],
    right: [207, 228],
    lid: 'M-44-12Q-44-32-31-36C7-41 39-38 37 21Q10 38-2 34Q-26 31-37 23Z',
    colors: ['f3c195', 'ecb780', 'ffdfc5'],
  },
  {
    size: [351, 404],
    left: [121, 149],
    right: [236, 148],
    lid: 'M-39 17C-34-35 11-49 28-21Q36-7 32 19Q20 27 5 33Q-9 35-39 25Z',
    colors: ['543c35', '593c34', '826459'],
  },
  {
    size: [318, 428],
    left: [111, 145],
    right: [229, 142],
    lid: 'M-36 21C-42-49 24-47 34-7L33 17Q16 32 3 34Q-17 33-36 21Z',
    colors: ['cb6f39', 'bd6433', 'ea955f'],
  },
  {
    size: [294, 484],
    left: [86, 214],
    right: [202, 215],
    lid: 'M-44-16Q-41-34-32-35C9-42 37-37 37 20Q21 37-4 34Q-22 31-36 24Z',
    colors: ['f0d7c6', 'e5c4af', 'f9e3da'],
  },
]

// Draw a narrow strip once for each species. Only visibility changes during play.
const strips: string[] = []
const height = 96

function strip(kind: number) {
  const { size, left, right, lid, colors } = eyes[kind]
  const layer = document.createElement('canvas')
  layer.width = size[0]
  layer.height = height
  const ctx = layer.getContext('2d')!
  for (const [i, [x, y]] of [left, right].entries()) {
    ctx.save()
    ctx.setTransform(i ? -1 : 1, 0, 0, 1, x, y - left[1] + height / 2)
    const fill = ctx.createLinearGradient(0, -32, 0, 32)
    colors.forEach((v, j) => fill.addColorStop([0, 0.68, 1][j], '#' + v))
    ctx.fillStyle = fill
    ctx.filter = 'blur(3px)'
    ctx.fill(new Path2D(lid))
    ctx.filter = 'none'
    ctx.shadowColor = '#491b1266'
    ctx.shadowBlur = 4
    ctx.shadowOffsetY = 2
    ctx.fillStyle = kind === 1 ? '#1c0c10' : '#36180e'
    ctx.fill(new Path2D('M-25 12C-20-15 12-20 23 5Q25 12 19 9Q-2-9-21 14Q-26 19-25 12'))
    if (kind === 0 || kind === 3) ctx.fill(new Path2D('M-22 6Q-30 6-33-4Q-24 2-17-1Z'))
    ctx.restore()
  }
  return layer.toDataURL()
}

export function eyelids(host: HTMLElement, kind: number): (closed: boolean) => void {
  const { size, left } = eyes[kind]
  const layer = new Image()
  layer.alt = ''
  layer.src = strips[kind] ??= strip(kind)
  layer.style.cssText = 'position:absolute;left:0;width:100%;pointer-events:none'
  layer.style.top = (100 * (left[1] - height / 2)) / size[1] + '%'
  layer.style.height = (100 * height) / size[1] + '%'
  layer.hidden = true
  host.append(layer)
  return (closed) => {
    if (layer.hidden === closed) layer.hidden = !closed
  }
}
