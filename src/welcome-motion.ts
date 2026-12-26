import { MathUtils } from 'three'
import { balance } from './shop'
import { pulse } from './scene/guest-expression'
import { guestMotion } from './scene/guest-motion'

const { counter, welcome } = balance
const { friends } = welcome
const noOrder = { flowerAge: Infinity, readyAge: Infinity }

export function playerGlances(random = Math.random, previousFirst = -1) {
  const { openingMs, toPlayerMs, holdMs, holdScales, toButtonMs, pauseMs, repeatMs } = friends.glances
  const kinds = toPlayerMs.map((_, kind) => kind)
  const due = kinds.map(() => 0)
  const remaining = [...kinds]
  const holds = [...holdScales]
  function next(earliest: number, last = -1) {
    // Draw without replacement. Change the leader and avoid back-to-back looks
    // from the same friend when the next round starts.
    if (!remaining.length) {
      remaining.push(...kinds)
      holds.push(...holdScales)
    }
    const slot = kinds.length - remaining.length
    const choices = slot === 0 ? remaining.filter((k) => k !== previousFirst && k !== last) : remaining
    const kind = choices[Math.floor(random() * choices.length)]
    if (slot === 0) previousFirst = kind
    remaining.splice(remaining.indexOf(kind), 1)
    // Draw the hold separately, keeping both eye movements at their usual speed.
    const [scale] = holds.splice(Math.floor(random() * holds.length), 1)
    const turn = toPlayerMs[kind]
    const back = turn + Math.round(holdMs[kind] * scale)
    // Opening rows are turns, columns are friends. Even the longest look fits between blinks.
    let start = Math.max(earliest, due[kind] || openingMs[slot][kind])
    if (due[kind]) {
      // Check only when scheduling a repeat so a blink can't hide a fleeting look.
      const step = 1000 / counter.guests.walk.minMotionFps
      for (let t = start + turn; t <= start + back + step; t += step) {
        if (welcomeMotion(kind, t, false).eye) start = t + step
      }
    }
    return { kind, start, turn, back, duration: back + toButtonMs[kind] }
  }
  let look = next(0)
  return (elapsedMs: number) => {
    while (elapsedMs >= look.start + look.duration) {
      const end = look.start + look.duration
      due[look.kind] = end + MathUtils.lerp(repeatMs[0], repeatMs[1], random())
      look = next(end + pauseMs, look.kind)
    }
    const { kind, start, turn, back, duration } = look
    return { kind, contact: pulse(elapsedMs - start, turn, back, duration) }
  }
}

export function welcomeMotion(kind: number, elapsedMs: number, reduced: boolean) {
  const lane = kind % 2
  const visit = { kind, lane, start: -counter.walkIn, stop: 0 }
  const time = Math.max(0, elapsedMs - friends.helloDelayMs[kind]) / 1000
  const pose = guestMotion(visit, time, -1, noOrder, reduced)
  if (kind === 2) pose.pawLift -= friends.offerLift * pose.gesture

  // Carry part of the bow in the upper body, leaving the wrists on the gift.
  const { shoulders, dip } = pose.greeting
  if (dip !== shoulders) {
    pose.greeting = { ...pose.greeting, shoulders: MathUtils.lerp(shoulders, dip, friends.shoulderDip) }
  }
  return pose
}
