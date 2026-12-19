import { CylinderGeometry, Group, Matrix4, TorusGeometry } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { arrange, bedYaw } from '../layout'
import { lakeWater } from './lakeWater'
import { workshop } from './lakeWorkshop'
import { ball, group, part, random, shade, wood } from './primitives'

const plank = new RoundedBoxGeometry(3, 0.192, 0.619, 1, 0.034)
const piling = new CylinderGeometry(0.172, 0.189, 1.18, 18)
const rope = new TorusGeometry(0.179, 0.034, 7, 18)

function pile(deck: Group, x: number, z: number) {
  const post = group(deck, x, 0, z)
  shade(post, 0, 0.008, 0, 0.371, 0.346, 0.42)
  part(post, piling, wood(0xc78145, true), 0, -0.164, 0)
  ball(post, wood(0xefa967), 0, 0.416, 0, 0.173, 0.073, 0.173)
  for (const y of [0.238, 0.303]) part(post, rope, 0xffe6b5, 0, y, 0).rotation.x = -Math.PI / 2
}

function pier(backdrop: Group, portrait: boolean) {
  const deck = group(backdrop)
  deck.rotation.y = portrait ? 0 : bedYaw(false)
  const rand = random(1712)
  const woodwork = [0xf3bc83, 0xf1ba80, 0xeeb47b, 0xf3bd86].map((colour) => wood(colour))
  const width = portrait ? 2.82 : 3.18
  const slope = (portrait ? 0.49 : 0.416) / 0.637
  // Cut the exit boards at a bias, following the customers' diagonal path.
  const oblique = plank.clone().applyMatrix4(new Matrix4().makeShear(0, 0, 0, 0, (slope * 3) / width, 0))
  const span = (row: number, start: number, end: number, boardShape = plank) => {
    const z = (row + 0.5) * 0.637
    // Break the seams at different points without changing the walking surface.
    let left = start
    while (left < end) {
      const right = end - left > 5.42 ? left + 2.89 + rand() * 1.23 : end
      const board = part(deck, boardShape, woodwork[Math.floor(rand() * 4)], (left + right) / 2, -0.096, z)
      board.scale.x = (right - left - 0.007) / 3
      left = right
    }
    const bearer = part(deck, boardShape, wood(0xaf6b3d), (start + end) / 2, -0.226, z)
    bearer.scale.set((end - start - 0.123) / 3, 0.93, 1.027)
    if (row % 2 === 0) {
      for (const x of [start + 0.127, end - 0.127]) {
        ball(deck, 0xb07447, x, 0, z, 0.034, 0.012, 0.034)
      }
    }
  }
  if (portrait) {
    for (let i = -10; i < 16; i++) {
      if (i < -4) span(i, -1.96, 2.88)
      else if (i < 1) span(i, -1.57, 10)
      else if (i < 2) span(i, -1.57, 4.12)
      else if (i < 5) span(i, -3.28, 5.08)
      else {
        if (i < 11) span(i, i < 7 ? -3.28 : -2.93, 2.03)
        else span(i, -1.96, 1.31)
        const path = 1.89 + i * 0.49
        span(i, path - width / 2, path + width / 2, oblique)
      }
    }
    for (const [x, z] of [
      [-1.88, -5.95],
      [-1.53, -2.36],
      [-1.49, 1.22],
      [-2.81, 6.85],
      [1.28, 10.06],
      [1.95, 6.93],
    ])
      pile(deck, x, z)
  } else {
    for (let i = -4; i < 22; i++) {
      if (i < 0) span(i, -4.04, 6.02)
      else if (i < 5) span(i, -4.04, 15)
      else if (i < 7) span(i, -4.04, 7.895)
      else {
        if (i < 10) span(i, -4.04, 0.21)
        const path = 3.56 + i * 0.416
        span(i, path - width / 2, path + width / 2, oblique)
      }
    }
    for (const [x, z] of [
      [-4.01, -2.48],
      [-4.01, 0.272],
      [-4.01, 3.54],
      [0.12, 6.29],
      [3.93, 4.42],
      [0.87, -2.49],
      [5.98, -2.43],
    ])
      pile(deck, x, z)
  }
}

export function lakeScene(portrait: boolean) {
  const backdrop = new Group()
  const actors = new Group()
  backdrop.name = 'Lake pier'
  actors.name = 'Lake life'
  const water = lakeWater(backdrop, actors, portrait)
  pier(backdrop, portrait)
  const { stall } = arrange(portrait)
  const shop = group(backdrop, stall.x, 0, stall.z)
  const extras = group(actors, stall.x, 0, stall.z)
  shop.rotation.y = extras.rotation.y = -0.45
  const upgrade = workshop(shop, extras)
  function pose(rank: number, time: number) {
    water(time)
    upgrade(rank, time)
  }
  return { backdrop, actors, pose }
}
