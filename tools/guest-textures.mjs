// Pack the transparent cutouts once, outside of the game. One WebP per
// character, at about twice the usual on-screen resolution. All guests use
// the same texture coordinates so the joint hierarchy can be shared.
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import layout from '../src/art/guest-parts.json' with { type: 'json' }

const names = ['bunny', 'raccoon', 'bear', 'lea']
const sheets = ['wardrobe', 'parts', 'fur'].map((n) => 'art/forest-study/guest-textures/' + n + '.png')
const portraits = names.map((n) => 'src/art/guest-' + n + '.webp')
const urls = await Promise.all(
  [...sheets, ...portraits].map(
    async (file) =>
      'data:image/' + file.split('.').pop() + ';base64,' + (await readFile(file)).toString('base64'),
  ),
)

// Bounds include the soft edges and stop short of the next piece.
// Each row holds [left, top, right, bottom] for the four characters.
const wardrobe = {
  outfit: [
    [9, 47, 364, 411],
    [366, 47, 725, 410],
    [725, 46, 1082, 410],
    [1084, 45, 1441, 415],
  ],
  decoration: [
    [17, 459, 339, 680],
    [362, 430, 719, 698],
    [727, 474, 1063, 672],
    [1075, 440, 1431, 692],
  ],
  sleeve: [
    [35, 720, 316, 1027],
    [402, 722, 666, 1031],
    [791, 693, 992, 1067],
    [1117, 722, 1398, 1025],
  ],
}
const parts = {
  ear: [
    [21, 33, 289, 449],
    [317, 154, 618, 449],
    [622, 148, 942, 450],
    [954, 34, 1233, 452],
  ],
  paw: [
    [17, 504, 314, 809],
    [319, 502, 623, 810],
    [627, 500, 934, 808],
    [936, 501, 1241, 809],
  ],
  arm: [[1005, 833, 1228, 1221], [313, 829, 536, 1218], null, [1005, 833, 1228, 1221]],
  wave: [[12, 866, 306, 1172], null, null, null],
  glasses: [null, null, null, [540, 918, 999, 1137]],
}
const faces = [
  [59, 16, 672, 536],
  [728, 0, 1431, 538],
  [50, 540, 685, 1086],
  [757, 560, 1395, 1086],
]
const muzzles = [
  [89, 235],
  [120, 151],
  [115, 148],
  [85, 220],
]

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  const atlases = await page.evaluate(
    async ({ urls, layout, wardrobe, parts, faces, muzzles }) => {
      const images = await Promise.all(
        urls.map(async (url) => {
          const img = new Image()
          img.src = url
          await img.decode()
          return img
        }),
      )
      return faces.map((face, i) => {
        const canvas = document.createElement('canvas')
        canvas.width = layout.width
        canvas.height = layout.height
        const ctx = canvas.getContext('2d')
        ctx.imageSmoothingQuality = 'high'
        function place(region, sheet, [x, y, right, bottom]) {
          ctx.drawImage(images[sheet], x, y, right - x, bottom - y, ...layout.regions[region])
        }
        for (const [sheet, pieces] of [wardrobe, parts].entries()) {
          for (const [key, row] of Object.entries(pieces)) if (row[i]) place(key, sheet, row[i])
        }
        place('face', 2, face)
        if (i === 3) place('ribbon', 0, wardrobe.decoration[2])
        const [x, y] = muzzles[i]
        place('muzzle', i + 3, [x, y, x + 120, y + 98])
        return canvas.toDataURL('image/webp', 0.93).split(',')[1]
      })
    },
    { urls, layout, wardrobe, parts, faces, muzzles },
  )
  for (const [i, atlas] of atlases.entries()) {
    const dest = 'src/art/visitor-' + names[i] + '.webp'
    await writeFile(dest, Buffer.from(atlas, 'base64'))
    console.log(dest)
  }
} finally {
  await browser.close()
}
