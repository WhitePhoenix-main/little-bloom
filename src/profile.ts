import { Game, balance, type Layout } from './sim'
import { newBook, sum } from './forest'
import { Lake } from './lake'
import { validGoal } from './purchases'
import { Shift, Shifts, trayCost, trayStems } from './shifts'
import { Outlet, levelCount, shopCount } from './campaign'
import { shops } from './catalogue'
import { legacyRate } from './idle'
import { charmStation, purchased, toolList } from './florist-tools'

export type Milestone = keyof typeof balance.milestones
const awards = Object.keys(balance.milestones) as Milestone[]

export class Profile {
  readonly shifts = new Shifts()
  private readonly outlets = shops.map<Shift | null>(() => null)
  private selected: number | null = null
  outletAt(index: number) {
    return this.outlets[index]?.outlet
  }
  gameAt(i: number) {
    return i === 0 ? this.forest : i === 1 ? this.lake : this.outletAt(i - 2)
  }
  private readonly collectedAwards = new Set<Milestone>()
  // Absence means unclaimed, including in saves from before the welcome gift.
  private welcomeSun?: number
  get welcomeGift() {
    if (
      this.shift.attempting ||
      this.welcomeSun !== undefined ||
      this.location !== 0 ||
      !this.shift.preparing
    )
      return null
    const { gift } = balance.welcome
    const room = this.shift.basketLimit(this.forest, 0) - this.shift.state.stock[0]
    return {
      ...gift,
      daisies: Math.min(gift.daisies, room),
      dew: Math.min(gift.dew, balance.dew.capacity - this.forest.dew),
    }
  }
  claimWelcome() {
    const gift = this.welcomeGift
    if (!gift) return false
    this.forest.coins += gift.coins
    this.forest.earned += gift.coins
    this.shift.state.stock[0] += gift.daisies
    this.forest.dew += gift.dew
    this.welcomeSun = gift.sun
    return true
  }
  // All counters are derived from permanent shop progress, including old saves.
  milestones() {
    const stats = { bouquets: 0, levels: 0, basket: 0, tools: 0, decor: 0, stars: 0, shops: 0, finale: 0 }
    for (let i = 0; i < shopCount; i++) {
      const game = this.gameAt(i)
      if (!game) continue
      stats.bouquets += this.shiftAt(i)!.servedTotal
      stats.levels += this.cleared(i)
      stats.stars += this.stars(i)
      stats.basket += game instanceof Lake ? game.levels.basket : game.basketLevel
      stats.tools += toolList(game).filter((_, k) => purchased(game, k)).length
      stats.decor += Number(!!charmStation(game))
      stats.shops += Number(this.cleared(i) === levelCount(i) || (i === 0 && this.inheritedShop))
    }
    stats.finale = stats.levels
    return awards.map((id) => {
      const { goal: target, sun } = balance.milestones[id]
      const goal =
        id === 'finale' && !this.shifts.forest.state.chapter
          ? target - levelCount(0) + balance.campaign.introLevels
          : target
      const value = stats[id]
      return { id, goal, sun, value, ready: value >= goal, collected: this.collectedAwards.has(id) }
    })
  }
  collectAward(id: string) {
    const item = this.milestones().find((item) => item.id === id)
    if (!item?.ready || item.collected) return false
    this.collectedAwards.add(item.id)
    return true
  }
  private get inheritedShop() {
    const s = this.shifts.forest
    return (s.state.chapter?.inherited ?? s.completed) >= balance.campaign.introLevels
  }
  get location() {
    return this.selected === null ? Number(this.active === 'lake') : 2 + this.selected
  }
  private shiftAt(i: number) {
    return i === 0 ? this.shifts.forest : i === 1 ? this.shifts.lake : this.outlets[i - 2]
  }
  get shift() {
    return this.shiftAt(this.location)!
  }
  get completed() {
    return this.shifts.completed + this.outlets.reduce((sum, s) => sum + (s?.completed ?? 0), 0)
  }
  cleared(i: number) {
    return Math.min(
      this.shiftAt(i)?.completed ?? 0,
      i === 0 && !this.shifts.forest.state.chapter ? balance.campaign.introLevels : levelCount(i),
    )
  }
  stars(i: number) {
    return this.shiftAt(i)?.state.stars ?? 0
  }
  unlocked(i: number) {
    if (!Number.isInteger(i) || i < 0 || i >= shopCount) return false
    return (
      i === 0 ||
      (i === 1 &&
        (!!this.lake ||
          this.shifts.forest.state.chapter?.legacyPier ||
          (!this.shifts.forest.state.chapter && this.inheritedShop))) ||
      this.cleared(i - 1) === levelCount(i - 1)
    )
  }
  go(i: number, layout: Layout, prepare = false) {
    if (this.game.paused || !this.unlocked(i) || i === this.location) return false
    return this.enter(i, layout, prepare)
  }
  private enter(i: number, layout: Layout, prepare = false) {
    if (i > 0) this.lake ??= new Lake(layout)
    if (i >= 2 && !this.outlets[i - 2]) {
      const outlet = new Outlet(layout, shops[i - 2])
      const shift = new Shift(outlet)
      if (!prepare) shift.refill(outlet)
      this.outlets[i - 2] = shift
    }
    this.selected = i >= 2 ? i - 2 : null
    this.active = i === 0 ? 'forest' : 'lake'
    if (prepare) this.shift.prepare()
    if (i === 0) {
      const amount = this.collected
      this.forest.coins += amount
      this.forest.earned += amount
      this.forestIncome -= amount
    }
    this.game.setLayout(layout)
    return true
  }
  get tipBoost() {
    return this.outlets.filter((shift) => shift?.completed).length * balance.shifts.chapterTip
  }
  readonly forest: Game
  lake: Lake | null = null
  active: 'forest' | 'lake' = 'forest'
  sunLeft = 0
  claimed = 0
  private forestIncome = 0
  get collected() {
    return Math.floor(this.forestIncome)
  }
  private *gardens() {
    yield { game: this.forest, shift: this.shifts.forest }
    if (this.lake) yield { game: this.lake, shift: this.shifts.lake }
    for (const shift of this.outlets) if (shift?.outlet) yield { game: shift.outlet as Game, shift }
  }
  // Only crops and workers advance in other shops. A full basket stops the
  // simulation, so a long absence costs no more than growing one full basket.
  tendGardens(seconds: number, includeCurrent = false) {
    let total = 0
    for (const { game, shift } of this.gardens()) {
      if ((!includeCurrent && game === this.game) || game.paused || shift.blocked) continue
      let left = seconds
      while (left > 0 && game.beds.some((_, i) => shift.hasRoom(game, i))) {
        const dt = Math.min(left, balance.idle.supplyStepSeconds)
        for (const event of game.tick(dt, shift)) if (event.type === 'pick') total += event.stems ?? 0
        left -= dt
      }
    }
    return total
  }
  // Adopt a committed harvest without replacing tickets, drag targets or
  // references held by an open shop. This also works while a tab is paused.
  acceptHarvest(staged: Profile) {
    const gardens = staged.gardens()
    for (const { game, shift } of this.gardens()) {
      const source = gardens.next().value!
      game.restore(source.game.snapshot())
      if (game instanceof Lake && source.game instanceof Lake)
        game.restoreExtra(source.game.extra(), trayCost(source.shift.state), trayStems(source.shift.state))
      shift.state.stock = source.shift.state.stock
      shift.state.cut = source.shift.state.cut
    }
    this.shift.refill(this.game)
  }
  get sunshine() {
    const shopRewards = this.forest.rank - 1 + ((this.lake?.stars ?? 1) - 1)
    const totalStars = this.outlets.reduce(
      (sum, s) => sum + (s?.state.stars ?? 0),
      this.shifts.forest.state.stars + this.shifts.lake.state.stars,
    )
    const shifts = Math.floor(totalStars / balance.shifts.starsPerSunshine)
    let tasks = 0
    for (const id of this.collectedAwards) tasks += balance.milestones[id].sun
    return shopRewards + shifts + tasks + (this.welcomeSun ?? 0) - this.claimed
  }
  constructor(layout: Layout, format: 'chapter' | 'legacy' = 'chapter') {
    this.forest = new Game(layout)
    if (format === 'chapter') {
      this.shift.state.chapter = newBook()
      this.shift.bindForest(this.forest)
      this.shift.prepare()
    }
  }
  get game() {
    return this.shift.outlet ?? (this.active === 'lake' ? this.lake! : this.forest)
  }

  reward(video = false) {
    if (this.sunLeft > 0 || (!video && !this.sunshine)) return false
    if (!video) this.claimed++
    this.sunLeft = balance.sunshine.seconds
    return true
  }
  private otherSeconds = 0
  tick(seconds: number, serving = true) {
    if (this.game.paused || this.shift.blocked || !Number.isFinite(seconds) || seconds <= 0) return []
    const active = Math.min(this.sunLeft, seconds)
    this.sunLeft -= active
    if (this.lake) {
      this.otherSeconds += seconds
      if (this.otherSeconds >= balance.idle.supplyStepSeconds) {
        this.tendGardens(this.otherSeconds)
        this.otherSeconds = 0
      }
    }
    const events = this.game.tick(seconds + active * (balance.sunshine.multiplier - 1), this.shift)
    this.shift.advance(this.game, seconds, events, serving)
    return events
  }

  travel(layout: Layout) {
    // Older forest and pier saves used automatic planting to open the route.
    if (this.game.paused || this.selected !== null) return false
    if (
      this.active === 'forest' &&
      !this.unlocked(1) &&
      (this.shifts.forest.state.chapter || !this.forest.auto)
    )
      return false
    return this.enter(this.active === 'lake' ? 0 : 1, layout)
  }

  snapshot() {
    return {
      campaign:
        this.outlets.some(Boolean) || (this.lake && !this.forest.auto)
          ? {
              selected: this.selected,
              outlets: this.outlets.map(
                (s) =>
                  s && {
                    gear: [...s.outlet!.installed],
                    game: s.outlet!.snapshot(),
                    shift: structuredClone(s.state),
                  },
              ),
            }
          : null,
      shifts: this.shifts.snapshot(),
      forestIncome: this.forestIncome,
      active: this.active,
      goals: [this.forest.goal, this.lake?.goal ?? null],
      dewMode: this.forest.dewMode,
      claimed: this.claimed,
      ...(this.welcomeSun !== undefined ? { welcomeSun: this.welcomeSun } : {}),
      ...(this.collectedAwards.size ? { awards: [...this.collectedAwards] } : {}),
      sunLeft: this.sunLeft,
      forest: this.forest.snapshot(),
      lake: this.lake ? { game: this.lake.snapshot(), extra: this.lake.extra() } : null,
    }
  }

  static restore(raw: unknown, layout: Layout) {
    const profile = Profile.readSnapshot(raw, layout)
    const shift = profile.shifts.forest
    if (!shift.state.chapter) {
      shift.legacyTransition = profile.lake ? 'pier' : 'old'
      if (!shift.done) shift.migrateForest(profile.forest, !!profile.lake)
    }
    return profile
  }

  // Decode with the source version's invariants before changing the campaign.
  static readSnapshot(raw: unknown, layout: Layout, retiredAreas = 0) {
    const data = raw as ReturnType<Profile['snapshot']>
    if (!data || (data.active !== 'lake' && data.active !== 'forest')) throw Error('Missing location')
    // Restore into fresh objects. A failed import must never mutate a running game.
    const profile = new Profile(layout, 'legacy')
    const forest = profile.forest
    forest.restore(data.forest)
    const spent =
      forest.beds.reduce(
        (sum, bed, i) => sum + balance.beds[i].costs.slice(0, bed.level).reduce((a, b) => a + b, 0),
        0,
      ) +
      (forest.speed ? balance.speedCost : 0) +
      (forest.hired ? balance.hireCost : 0) +
      (forest.auto ? balance.autoCost : 0)
    const book = data.shifts?.forest?.chapter
    if (book && book.legacyPier && book.inherited < balance.campaign.introLevels && !data.lake)
      throw Error('Missing inherited pier')
    const free = book ? sum(book.freeBeds.map((i) => balance.beds[i].costs[0])) : 0
    if (forest.coins + spent - free + forest.basketSpent + trayCost(data.shifts?.forest) !== forest.earned)
      throw Error('Forest ledger mismatch')
    if (data.shifts !== undefined) profile.shifts.forest.restore(forest, data.shifts.forest)
    if (data.lake !== null) {
      if (((!!book || !forest.auto) && !profile.unlocked(1)) || !data.lake) throw Error('Workshop locked')
      const lake = new Lake(layout)
      lake.restore(data.lake.game)
      lake.restoreExtra(data.lake.extra, trayCost(data.shifts?.lake), trayStems(data.shifts?.lake))
      profile.lake = lake
    }
    if (data.active === 'lake' && !profile.lake) throw Error('Missing workshop')
    // Both additions are optional for v1 journals written before stage 4.
    if (data.goals !== undefined) {
      if (
        !Array.isArray(data.goals) ||
        data.goals.length !== 2 ||
        !validGoal(forest, data.goals[0], true) ||
        !validGoal(profile.lake, data.goals[1])
      )
        throw Error('Invalid goal')
      forest.goal = data.goals[0]
      if (profile.lake) profile.lake.goal = data.goals[1]
    }
    if (data.dewMode !== undefined) {
      if (
        !['manual', 'orders', 'value'].includes(data.dewMode) ||
        (!forest.hired && data.dewMode !== 'manual')
      )
        throw Error('Invalid watering mode')
      forest.dewMode = data.dewMode
    }
    if (data.sunLeft !== undefined) {
      if (!Number.isFinite(data.sunLeft) || data.sunLeft < 0 || data.sunLeft > balance.sunshine.seconds)
        throw Error('Invalid sunshine duration')
      profile.sunLeft = data.sunLeft
    }
    if (data.shifts !== undefined) {
      if (profile.lake) profile.shifts.lake.restore(profile.lake, data.shifts.lake)
      else {
        // A locked pier in older profiles had no tray field.
        const locked = data.shifts.lake
        const fresh = profile.shifts.lake.state
        const normalized = locked?.trays === undefined ? { ...locked, trays: fresh.trays } : locked
        if (JSON.stringify(normalized) !== JSON.stringify(fresh)) throw Error('Pier shifts locked')
      }
    }
    if (data.campaign != null) {
      if (!profile.lake) throw Error('Missing campaign base')
      const { selected, outlets } = data.campaign
      if (!Array.isArray(outlets) || outlets.length !== shops.length) throw Error('Invalid shops')
      for (const [j, entry] of outlets.entries()) {
        if (entry === null) continue
        // In the retired game each visited area also opened its own shop.
        // Only the archive reader supplies a count after replaying that area.
        if (j >= retiredAreas && !profile.unlocked(j + 2)) throw Error('Shop locked')
        const game = new Outlet(layout, shops[j])
        game.load(entry.game, entry.gear, trayCost(entry.shift))
        const shift = new Shift(game)
        shift.restore(game, entry.shift)
        profile.outlets[j] = shift
      }
      if (
        selected !== null &&
        (data.active !== 'lake' || !Number.isInteger(selected) || !profile.outlets[selected])
      )
        throw Error('Missing active shop')
      profile.selected = selected
    }
    if (data.awards !== undefined) {
      if (!Array.isArray(data.awards) || data.awards.length > awards.length) throw Error('Invalid awards')
      for (const id of data.awards) {
        const previousFinale =
          id === 'finale' &&
          profile.inheritedShop &&
          shops.every((_, i) => profile.cleared(i + 2) === levelCount(i + 2)) &&
          profile.cleared(1) === levelCount(1)
        if (previousFinale && !profile.collectedAwards.has(id)) profile.collectedAwards.add(id)
        else if (!profile.collectAward(id)) throw Error('Invalid award')
      }
    }
    if (data.welcomeSun !== undefined) {
      if (data.welcomeSun !== balance.welcome.gift.sun || forest.earned < balance.welcome.gift.coins)
        throw Error('Invalid welcome gift')
      profile.welcomeSun = data.welcomeSun
    }
    if (data.claimed !== undefined) {
      if (!Number.isSafeInteger(data.claimed) || data.claimed < 0 || data.claimed > profile.sunshine)
        throw Error('Invalid sunshine count')
      profile.claimed = data.claimed
    }
    if (data.forestIncome !== undefined) {
      if (
        !Number.isFinite(data.forestIncome) ||
        data.forestIncome < 0 ||
        data.forestIncome > (profile.lake ? legacyRate(profile) * balance.idle.maxHours : 0) ||
        (data.active === 'forest' && data.forestIncome >= 1)
      )
        throw Error('Invalid forest income')
      profile.forestIncome = data.forestIncome
    }
    profile.active = data.active
    return profile
  }
}
