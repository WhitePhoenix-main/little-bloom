import type { Group, Object3D } from 'three'
import { shops, type ShopSpec } from '../catalogue'
import { batch, unbatch } from './lighting'

export let shopIndex = -1
export const shopTheme = (): ShopSpec | undefined => shops[shopIndex]
const variations = new WeakMap<Object3D, (shop?: ShopSpec) => void>()

export function onShopChange(root: Object3D, change: (shop?: ShopSpec) => void) {
  variations.set(root, change)
}

// The forest and lake share a crop. Other shops keep the existing rig,
// queue and carried stems. Only flower heads and local fittings change.
export function setShopTheme(index: number, actors: Group, scenes: Map<boolean, Group>) {
  if (index === shopIndex) return
  shopIndex = index
  for (const backdrop of scenes.values()) {
    backdrop.removeFromParent()
    unbatch(backdrop)
  }
  scenes.clear()
  const scene = actors.parent
  actors.removeFromParent()
  unbatch(actors)
  const shop = shopTheme()
  // Some callbacks replace whole subtrees. Finish traversal first.
  const changes: ((shop?: ShopSpec) => void)[] = []
  actors.traverse((node) => {
    const change = variations.get(node)
    if (change) changes.push(change)
  })
  for (const change of changes) change(shop)
  const update = batch(actors, true)
  // Re-attach so the renderer applies the current quality preset.
  scene?.add(actors)
  return update
}
