import type { Bouquet } from './bouquet'
import type { MailReward } from './daily'
import type { Paper, Ribbon, Charm } from './catalog'

// Immutable inputs to one shift. Time is in seconds, bonuses in percentage points.
export type Shop = 'forest' | 'lake' | 'east' | 'own'
export const freeEvents = ['rainbow', 'pairs', 'busya', 'flora'] as const
export type FreeEvent = (typeof freeEvents)[number]
export type Difficulty = 0 | 1 | 2
export type FreeDay = { index: number; difficulty: Difficulty; event?: FreeEvent }
export type Preparation = 'clock' | 'cookie' | 'basket'
export type Active = 'bee' | 'dew' | 'magic'
export type Booster = Preparation | Active
// price = base before ANY multiplier. bonus is the recipe-specific percentage
// (e.g. harmony). A signature ID adds studio.price.signature automatically.
export type OrderPlan = { bouquet: Bouquet; price: number; signature?: string; bonus?: number }
// at is an absolute arrival time. An idle counter seats the next visitor early.
export type GuestPlan = { friend: string; at: number; patience: number; orders: OrderPlan[] }
export type BucketPlan = { id: string; capacity: number; seconds: number }
// First three are upper bounds. streak = best error-free chain, quick =
// a bouquet served during the first half of patience, shape = non-classic.
export type Target = {
  kind: 'time' | 'errors' | 'lost' | 'streak' | 'quick' | 'served' | 'sales' | 'guests' | 'charm' | 'shape'
  value: number
}
export type Special = { friend: string; at: number; bouquet: Bouquet; available: boolean }
export type Plan = {
  id: string
  level: number
  part: number // zero-based
  shop: Shop
  guests: GuestPlan[]
  buckets: BucketPlan[]
  seats: number
  paperSeconds: number
  bowSeconds: number
  helpers: number[] // Busya, watermill, workshop, rank 0–3
  required: number // regular bouquets
  maxLost: number // departing guests
  limit?: number
  goals: [Target, Target?]
  firstWinTargetCoins: number
  targetSeconds: number
  free?: boolean
  day?: FreeDay
  special?: Special
  prep?: Preparation
  active?: Active
  bonus?: number
  patienceBonus?: number
  refillBonus?: number
  speedBonus?: number
}
export type Bucket = BucketPlan & { stock: number; left: number }
export type Order = OrderPlan & { id: number }
export type Guest = {
  id: number
  lane: number
  friend: string
  left: number
  patience: number
  orders: Order[]
  special: boolean
}
export type Tray = {
  stems: string[]
  paper: Paper | null
  ribbon: Ribbon | null
  charm: Charm | null
  job: 'paper' | 'ribbon' | null
  left: number
  duration: number
  special: boolean
}
export type Sale = {
  order: number
  guest: number
  price: number
  paid: number
  signature?: string
}
export type Score = {
  served: number
  guests: number
  lost: number
  errors: number
  quick: number
  streak: number
  best: number
  sales: number
  revenue: number
  charm: number
  shape: number
}
export type Failure = 'time' | 'lost' | 'served'
export type Run = {
  plan: Plan
  // Already paid. Keep only the receipt across mid-shift reloads.
  post?: MailReward[]
  // The visiting friend's sunshine was paid at handoff. Keep the
  // unlocked friendship rewards as a receipt, even across a reload.
  visitMilestones?: number[]
  attempt: number
  elapsed: number
  limit: number | null
  status: 'playing' | 'won' | 'failed'
  failure: Failure | null
  continued: boolean
  maxLost: number
  additional: GuestPlan[]
  next: number
  guests: Guest[]
  buckets: Bucket[]
  tray: Tray
  score: Score
  receipts: Sale[]
  charges: number[]
  activeUsed: boolean
  effectLeft: number
  // Indices of guests who left. Used to offer suitable replacement orders once.
  missed: number[]
  special: 'pending' | 'waiting' | 'declined' | 'served' | 'none'
}
export type Action =
  | { type: 'stem'; id: string }
  | { type: 'paper'; id: Paper }
  | { type: 'ribbon'; id: Ribbon }
  | { type: 'charm'; id: Charm | null }
  | { type: 'give'; guest: number; order?: number }
  | { type: 'discard' | 'undo' | 'continue' | 'activate' | 'reserve' | 'decline' }
export type Outcome = {
  ok: boolean
  reason?: string
  sale?: Sale
  bouquet?: Bouquet
  guest?: number
  special?: boolean
}
