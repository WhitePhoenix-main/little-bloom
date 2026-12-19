export type Sound =
  'plant' | 'pick' | 'sale' | 'store' | 'water' | 'upgrade' | 'order' | 'ship' | 'tap' | 'star'

// Original scores. Each bar starts with three accompaniment pitches followed
// by six eighth-note melody slots. Zero leaves space for the previous note.
type Bar = [number, number, number, number, number, number, number, number, number]
const forest: Bar[] = [
  [48, 55, 64, 76, 0, 79, 81, 79, 0],
  [45, 55, 60, 76, 0, 72, 0, 0, 0],
  [41, 57, 60, 0, 72, 74, 0, 76, 0],
  [43, 55, 59, 74, 0, 0, 0, 0, 0],
  [40, 55, 59, 71, 0, 74, 76, 79, 0],
  [45, 57, 60, 81, 0, 0, 79, 76, 0],
  [38, 53, 60, 74, 0, 69, 0, 72, 74],
  [43, 55, 59, 71, 0, 0, 0, 0, 0],
  [41, 57, 60, 69, 0, 72, 0, 79, 0],
  [40, 55, 60, 76, 0, 0, 0, 74, 72],
  [38, 53, 57, 74, 0, 77, 0, 76, 0],
  [43, 55, 59, 0, 0, 74, 0, 0, 0],
  [41, 57, 60, 72, 0, 76, 0, 81, 0],
  [43, 55, 62, 79, 0, 0, 74, 76, 74],
  [48, 55, 64, 72, 0, 0, 0, 0, 0],
  [48, 57, 64, 0, 0, 0, 0, 0, 0],
]
const lake: Bar[] = [
  [41, 48, 57, 0, 0, 72, 77, 0, 79],
  [40, 48, 55, 76, 0, 0, 0, 0, 0],
  [38, 45, 53, 74, 0, 0, 69, 0, 72],
  [45, 52, 60, 0, 0, 0, 0, 0, 0],
  [46, 53, 62, 74, 0, 77, 81, 0, 0],
  [45, 53, 60, 79, 0, 77, 72, 0, 0],
  [48, 55, 62, 74, 0, 0, 0, 72, 0],
  [48, 55, 64, 67, 0, 0, 0, 0, 0],
  [38, 45, 53, 0, 0, 69, 72, 0, 74],
  [40, 48, 55, 76, 0, 0, 0, 0, 72],
  [41, 48, 57, 69, 0, 0, 0, 0, 0],
  [43, 50, 58, 0, 0, 70, 74, 0, 0],
  [46, 53, 62, 77, 0, 0, 0, 0, 81],
  [48, 55, 64, 79, 0, 76, 72, 0, 0],
  [41, 48, 57, 77, 0, 0, 0, 0, 0],
  [41, 55, 60, 0, 0, 0, 0, 0, 0],
]

const garden: Bar[] = [
  [50, 57, 65, 77, 81, 0, 0, 74, 0],
  [46, 53, 62, 0, 77, 79, 81, 0, 0],
  [41, 53, 60, 84, 0, 81, 77, 0, 0],
  [48, 55, 64, 0, 0, 76, 79, 0, 0],
  [50, 57, 65, 81, 0, 0, 84, 86, 0],
  [43, 50, 58, 0, 82, 0, 79, 0, 0],
  [46, 53, 62, 77, 0, 74, 0, 0, 0],
  [48, 55, 64, 0, 76, 0, 72, 0, 0],
  [41, 53, 60, 0, 77, 0, 79, 81, 0],
  [45, 52, 60, 0, 0, 84, 83, 0, 81],
  [46, 53, 62, 82, 0, 0, 77, 0, 74],
  [43, 50, 58, 79, 0, 0, 0, 0, 0],
  [48, 55, 64, 0, 72, 76, 0, 79, 0],
  [45, 52, 60, 81, 0, 0, 76, 0, 0],
  [50, 57, 65, 0, 74, 77, 0, 0, 0],
  [50, 57, 64, 0, 0, 0, 0, 0, 0],
]
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12)
// Three festival arrangements, written in six-pulse bars like the shop themes.
const scores: Bar[][] = [
  [
    [48, 55, 64, 76, 79, 81, 79, 76, 72],
    [53, 60, 69, 77, 0, 81, 84, 81, 77],
    [50, 57, 65, 74, 77, 81, 84, 0, 81],
    [55, 62, 71, 79, 0, 77, 74, 0, 0],
    [48, 55, 64, 72, 76, 79, 84, 0, 83],
    [45, 52, 60, 81, 76, 72, 76, 0, 81],
    [55, 62, 65, 79, 77, 74, 71, 74, 77],
    [48, 55, 67, 76, 0, 72, 0, 0, 0],
  ],
  [
    [50, 57, 65, 69, 0, 72, 77, 0, 0],
    [46, 53, 62, 74, 0, 0, 72, 0, 70],
    [53, 60, 65, 69, 0, 72, 76, 0, 77],
    [48, 55, 64, 79, 0, 76, 72, 0, 0],
    [43, 50, 58, 70, 0, 74, 77, 0, 81],
    [45, 52, 61, 79, 0, 76, 73, 0, 69],
    [46, 53, 62, 70, 0, 72, 74, 0, 77],
    [50, 57, 65, 74, 0, 0, 0, 0, 0],
  ],
  [
    [51, 58, 67, 79, 0, 75, 82, 0, 79],
    [48, 55, 63, 84, 0, 82, 79, 0, 75],
    [44, 51, 60, 80, 0, 75, 72, 0, 75],
    [46, 53, 62, 74, 0, 77, 82, 0, 0],
    [43, 50, 58, 79, 82, 86, 82, 0, 79],
    [48, 55, 63, 84, 0, 82, 79, 0, 75],
    [46, 53, 65, 77, 0, 80, 82, 77, 74],
    [51, 58, 67, 75, 0, 0, 0, 0, 0],
  ],
]
function instrument(ctx: AudioContext) {
  const wave = (...partials: number[]) =>
    ctx.createPeriodicWave(new Float32Array(partials.length), Float32Array.from(partials))
  const lute = wave(0, 1, 0.28, 0.11, 0.06, 0.02)
  const bell = wave(0, 1, 0.035, 0.15, 0.025, 0.08)
  const flute = wave(0, 1, 0.04, 0.09)
  const music = ctx.createGain(),
    effects = ctx.createGain()
  music.connect(ctx.destination)
  effects.connect(ctx.destination)
  const voices = new Map<AudioScheduledSourceNode, GainNode>()
  const rustle = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.32), ctx.sampleRate)
  const data = rustle.getChannelData(0)
  for (let i = 1; i < data.length; i++) data[i] = data[i - 1] * 0.83 + (Math.random() - 0.5) * 0.33

  function tone(
    bus: GainNode,
    t: number,
    note: number,
    length: number,
    volume: number,
    timbre: PeriodicWave | 'air' = lute,
    slide = 0,
    attack = 0.008,
  ) {
    let source: AudioScheduledSourceNode
    if (timbre === 'air') {
      const noise = ctx.createBufferSource()
      noise.buffer = rustle
      source = noise
    } else {
      const osc = ctx.createOscillator()
      osc.setPeriodicWave(timbre)
      osc.frequency.setValueAtTime(hz(note), t)
      if (slide) osc.frequency.exponentialRampToValueAtTime(hz(note + slide), t + length * 0.63)
      source = osc
    }
    const env = ctx.createGain()
    env.gain
      .setValueAtTime(0, t)
      .linearRampToValueAtTime(volume, t + attack)
      .exponentialRampToValueAtTime(0.0001, t + length)
    source.connect(env).connect(bus)
    voices.set(source, bus)
    source.onended = () => {
      voices.delete(source)
      source.disconnect()
      env.disconnect()
    }
    source.start(t)
    source.stop(t + length + 0.01)
  }
  function silence(bus: GainNode) {
    const t = ctx.currentTime
    bus.gain.cancelScheduledValues(t)
    bus.gain.setTargetAtTime(0, t, 0.006)
    for (const [source, channel] of voices) if (channel === bus) source.stop(t + 0.04)
  }
  let step = 0,
    next = 0,
    atLake = false,
    flying = false,
    playing = false,
    festival = -1
  let timer: number | undefined
  // The audio clock schedules attacks. A late browser timer skips the gap
  // instead of playing a backlog of notes after the game resumes.
  function schedule() {
    window.clearTimeout(timer)
    if (!playing || ctx.state !== 'running') return
    const beat =
      festival >= 0
        ? [0.28, 0.395, 0.335][festival % 3] * (festival >= 3 ? 0.85 : 1)
        : flying
          ? 0.425
          : atLake
            ? 0.395
            : 0.345
    const bars = festival >= 0 ? scores[festival % 3] : flying ? garden : atLake ? lake : forest
    const now = ctx.currentTime
    if (next < now) next = now + 0.04
    while (next < now + 0.48) {
      const index = Math.floor(step / 6)
      const bar = bars[index % bars.length]
      const slot = step % 6
      const reprise = Math.floor(index / bars.length) % 2 === 1
      const t = next
      if (festival >= 3 && slot % 3 === 0) tone(music, t, bar[2] + 12, beat * 2.7, 0.014, lute)
      if (slot === 0) tone(music, t, bar[0], beat * 5, 0.044, flute, 0, 0.045)
      if (flying) {
        if (slot === 1 || slot === 4) tone(music, t, bar[slot === 1 ? 1 : 2], beat * 3, 0.021, bell)
      } else if (atLake && slot > 0) {
        const note = [0, bar[1], bar[2], bar[1] + 12, bar[2], bar[1]][slot]
        tone(music, t, note, beat * 3, slot === 3 ? 0.021 : 0.015, lute)
      } else if (!atLake && (slot === 2 || slot === 4)) {
        tone(music, t, bar[1], beat * 2.7, 0.018)
        tone(music, t + 0.024, bar[2], beat * 2.9, 0.015)
      }
      const lead = bar[3 + slot]
      if (lead) {
        let hold = 1
        while (slot + hold < 6 && !bar[3 + slot + hold]) hold++
        const soft = atLake !== reprise
        tone(
          music,
          t,
          lead,
          beat * Math.min(hold + 1.6, 5),
          0.03,
          soft ? flute : bell,
          0,
          soft ? 0.092 : 0.016,
        )
      } else if (reprise && slot === 5 && index % 4 === 3) {
        tone(music, t, bar[2] + 12, 0.8, 0.013, bell)
      }
      step++
      next += beat
    }
    timer = window.setTimeout(schedule, 220)
  }
  ctx.onstatechange = schedule
  const last = new Map<Sound, number>()
  function play(event: Sound) {
    const now = ctx.currentTime
    if (ctx.state !== 'running' || now - (last.get(event) ?? -1) < 0.055) return
    last.set(event, now)
    const run = (notes: number[], gap: number, duration: number, level: number, wave = bell) =>
      notes.forEach((note, i) => tone(effects, now + gap * i, note, duration, level, wave))
    switch (event) {
      case 'tap':
        tone(effects, now, 74, 0.07, 0.07, lute, -8, 0.003)
        break
      case 'plant':
        tone(effects, now, 0, 0.18, 0.1, 'air')
        tone(effects, now, 51, 0.18, 0.095, lute, -9)
        tone(effects, now + 0.058, 62, 0.24, 0.066, flute, 5)
        break
      case 'pick':
        tone(effects, now, 0, 0.09, 0.13, 'air')
        tone(effects, now, 81, 0.13, 0.048, bell, -6, 0.002)
        break
      case 'sale':
        run([79, 86], 0.065, 0.36, 0.065)
        break
      case 'store':
        tone(effects, now, 62, 0.145, 0.09, lute, -4)
        tone(effects, now + 0.052, 67, 0.12, 0.045, lute, -4)
        break
      case 'water':
        for (const [i, n] of [69, 74, 79].entries()) tone(effects, now + i * 0.09, n, 0.19, 0.075, flute, 7)
        break
      case 'upgrade':
        run([60, 64, 67, 72], 0.085, 0.45, 0.082, lute)
        break
      case 'order':
        run([76, 79, 84, 81, 79], 0.098, 0.55, 0.067)
        break
      case 'ship':
        tone(effects, now, 0, 0.3, 0.08, 'air', 0, 0.08)
        run([53, 60, 65, 69, 72], 0.085, 0.72, 0.07, flute)
        break
      case 'star':
        run([60, 67, 76], 0.045, 1.3, 0.055, lute)
        run([72, 76, 79, 84, 91], 0.118, 0.85, 0.063)
    }
  }
  let suspendTimer: number | undefined
  function update(melody: boolean, fx: boolean, shore: boolean, trail: boolean, score = -1) {
    window.clearTimeout(suspendTimer)
    if (melody !== playing || shore !== atLake || trail !== flying || score !== festival) {
      silence(music)
      if (shore !== atLake || trail !== flying || score !== festival) step = 0
      festival = score
      flying = trail
      atLake = shore
      playing = melody
      next = ctx.currentTime + 0.06
      if (playing) music.gain.setTargetAtTime(1, next - 0.025, 0.025)
      schedule()
    }
    if (!fx) silence(effects)
    else effects.gain.setTargetAtTime(1, ctx.currentTime, 0.008)
    if (melody || fx) {
      if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    } else {
      suspendTimer = window.setTimeout(() => void ctx.suspend().catch(() => {}), 60)
    }
  }
  return { update, play, ctx }
}

export function soundscape() {
  let music = true,
    effects = true,
    muted = false,
    shore = false,
    trail = false,
    interacted = false,
    score = -1
  let player: ReturnType<typeof instrument> | undefined
  function sync() {
    if (!interacted || typeof window === 'undefined') return
    if (!player && !muted && (music || effects)) {
      let context: AudioContext | undefined
      try {
        const Audio =
          window.AudioContext ??
          (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!Audio) return
        context = new Audio()
        player = instrument(context)
      } catch {
        // A browser or an embedded game may block audio entirely.
        void context?.close?.().catch(() => {})
        return
      }
    }
    player?.update(music && !muted, effects && !muted, shore, trail, score)
  }
  return {
    unlock() {
      interacted = true
      if (!muted && (music || effects) && player?.ctx.state !== 'running') sync()
    },
    set(melody: boolean, fx: boolean) {
      music = melody
      effects = fx
      sync()
    },
    mute(value: boolean) {
      if (value === muted) return
      muted = value
      sync()
    },
    festival(n: number) {
      if (score === n) return
      score = n
      sync()
    },
    lake(value: boolean, gardenActive = false) {
      if (value === shore && gardenActive === trail) return
      trail = gardenActive
      shore = value
      sync()
    },
    play(event: Sound) {
      if (effects && !muted) player?.play(event)
    },
  }
}
