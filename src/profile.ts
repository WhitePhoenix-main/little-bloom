import { Game, balance, type Layout } from './sim'
import { Lake } from './lake'
import { validGoal } from './purchases'
import { Trails, rules } from './trails'
import { Nursery, greenhouse } from './nursery'
import { Terraces, streamRules } from './stream'
import { IslandPost } from './mail'
import { mailRules } from './mail-rules'
import { CraftStreet } from './craft'
import { craftRules } from './craft-rules'
import { SeasonPark } from './park'
import { parkRules } from './park-levels'
import { Festival } from './festival'
import { festivalRules } from './festival-acts'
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
    if (this.welcomeSun !== undefined || this.location !== 0 || !this.shift.preparing) return null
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
      stats.shops += Number(this.cleared(i) === levelCount(i))
    }
    stats.finale = stats.levels
    return awards.map((id) => {
      const { goal, sun } = balance.milestones[id]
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
    return Math.min(this.shiftAt(i)?.completed ?? 0, levelCount(i))
  }
  stars(i: number) {
    return this.shiftAt(i)?.state.stars ?? 0
  }
  unlocked(i: number) {
    if (!Number.isInteger(i) || i < 0 || i >= shopCount) return false
    return (
      i === 0 ||
      (i === 1 ? !!this.lake : this.visits[i - 2] !== undefined) ||
      this.cleared(i - 1) === levelCount(i - 1)
    )
  }
  // Old saves may have stopped mid-puzzle. Keep the original data and rewards,
  // but resume at that location's counter. Run on both app load and file import.
  resumeCampaign(layout: Layout) {
    if (!this.trail?.active) return
    const path = [this.trail, this.nursery, this.stream, this.mail, this.craft, this.park, this.festival]
    const destination = path.filter((area) => area?.active).length + 1
    this.visit(-1)
    this.go(destination, layout, true)
  }
  go(i: number, layout: Layout, prepare = false) {
    if (this.game.paused || this.trail?.active || !this.unlocked(i) || i === this.location) return false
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
  get visits() {
    return [
      this.trail?.cleared,
      this.nursery?.solved,
      this.stream?.solved,
      this.mail?.solved,
      this.craft?.solved,
      this.park?.solved,
      this.festival?.performed,
    ]
  }
  get tipBoost() {
    return (
      this.visits.filter((wins, i) => wins || this.outlets[i]?.completed).length * balance.shifts.chapterTip
    )
  }
  readonly forest: Game
  lake: Lake | null = null
  trail: Trails | null = null
  nursery: Nursery | null = null
  stream: Terraces | null = null
  mail: IslandPost | null = null
  craft: CraftStreet | null = null
  park: SeasonPark | null = null
  festival: Festival | null = null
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
      if ((!includeCurrent && game === this.game) || game.paused) continue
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
  // Only previously visited places can be reached directly from the shift board.
  visit(index: number) {
    if (this.selected !== null || this.game.paused || this.active !== 'lake' || !Number.isInteger(index))
      return false
    const path = [
      this.garden,
      this.glasshouse,
      this.terraces,
      this.islands,
      this.street,
      this.seasons,
      this.celebrate,
    ]
    if (index === -1 && this.trail?.active) {
      for (const area of [
        this.festival,
        this.park,
        this.craft,
        this.mail,
        this.stream,
        this.nursery,
        this.trail,
      ])
        if (area) area.active = false
      return true
    }
    if (this.trail?.active || this.visits[index] === undefined) return false
    return path.slice(0, index + 1).every((open) => open.call(this))
  }
  get sunshine() {
    const shopRewards = this.forest.rank - 1 + ((this.lake?.stars ?? 1) - 1)
    const totalStars = this.outlets.reduce(
      (sum, s) => sum + (s?.state.stars ?? 0),
      this.shifts.forest.state.stars + this.shifts.lake.state.stars,
    )
    const shifts = Math.floor(totalStars / balance.shifts.starsPerSunshine)
    const gardenRewards = (this.trail?.blooms ?? 0) * rules.sunshinePerBloom
    const orders = Math.floor((this.nursery?.completed ?? 0) / greenhouse.storiesPerSunshine)
    const stream = (this.stream?.completed ?? 0) * streamRules.sunshinePerChapter
    const mail = (this.mail?.completed ?? 0) * mailRules.sunshinePerChapter
    const craft = (this.craft?.completed ?? 0) * craftRules.sunshinePerStory
    const park = (this.park?.completed ?? 0) * parkRules.sunshinePerSeason
    const shows = (this.festival?.performed ?? 0) * festivalRules.sunshinePerShow
    let tasks = 0
    for (const id of this.collectedAwards) tasks += balance.milestones[id].sun
    return (
      shopRewards +
      shifts +
      gardenRewards +
      orders +
      stream +
      mail +
      craft +
      park +
      shows +
      tasks +
      (this.welcomeSun ?? 0) -
      this.claimed
    )
  }
  constructor(layout: Layout) {
    this.forest = new Game(layout)
  }
  get game() {
    return this.shift.outlet ?? (this.active === 'lake' ? this.lake! : this.forest)
  }

  reward(video = false) {
    if (this.trail?.active || this.sunLeft > 0 || (!video && !this.sunshine)) return false
    if (!video) this.claimed++
    this.sunLeft = balance.sunshine.seconds
    return true
  }
  private otherSeconds = 0
  tick(seconds: number, serving = true) {
    if (this.trail?.active || this.game.paused || !Number.isFinite(seconds) || seconds <= 0) return []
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

  private support() {
    return {
      known: this.nursery!.known,
      blooms: this.trail!.blooms,
      terraces: this.stream!.completed,
      islands: this.mail!.completed,
      shops: this.craft!.completed,
      invitation: this.craft!.choices[0],
      parkB: this.park!.designs - this.park!.solved,
    }
  }
  celebrate() {
    if (this.game.paused || !this.park?.active || this.park.completed < festivalRules.requiredSeasons)
      return false
    if (!this.festival) this.festival = new Festival(this.support())
    else {
      this.festival.support = this.support()
      this.festival.active = !this.festival.active
    }
    return true
  }
  seasons() {
    if (
      this.festival?.active ||
      this.game.paused ||
      !this.craft?.active ||
      this.craft.completed < parkRules.requiredStories
    )
      return false
    if (!this.park) this.park = new SeasonPark()
    else this.park.active = !this.park.active
    return true
  }
  street() {
    if (
      this.park?.active ||
      this.game.paused ||
      !this.mail?.active ||
      this.mail.completed < craftRules.requiredChapters
    )
      return false
    if (!this.craft) this.craft = new CraftStreet(this.mail.completed)
    else {
      this.craft.ports = this.mail.completed
      this.craft.active = !this.craft.active
    }
    return true
  }
  islands() {
    if (
      this.craft?.active ||
      this.game.paused ||
      !this.stream?.active ||
      this.stream.completed < mailRules.requiredChapters
    )
      return false
    if (!this.mail) this.mail = new IslandPost()
    else this.mail.active = !this.mail.active
    return true
  }
  terraces() {
    if (
      this.mail?.active ||
      this.game.paused ||
      !this.nursery?.active ||
      this.nursery.completed < streamRules.requiredStories
    )
      return false
    if (!this.stream) this.stream = new Terraces()
    else this.stream.active = !this.stream.active
    return true
  }
  glasshouse() {
    if (
      this.stream?.active ||
      this.game.paused ||
      !this.trail?.active ||
      this.trail.blooms < greenhouse.requiredBlooms
    )
      return false
    if (!this.nursery) this.nursery = new Nursery(this.trail.blooms)
    else {
      this.nursery.sync(this.trail.blooms)
      this.nursery.active = !this.nursery.active
    }
    return true
  }
  garden() {
    if (
      this.nursery?.active ||
      this.game.paused ||
      this.active !== 'lake' ||
      !this.lake ||
      this.lake.stars < rules.pierStars
    )
      return false
    if (!this.trail) this.trail = new Trails()
    else this.trail.active = !this.trail.active
    return true
  }

  travel(layout: Layout) {
    // Compatibility for pre-campaign journeys and historical fixtures.
    if (this.trail?.active || this.game.paused || this.selected !== null) return false
    if (this.active === 'forest' && !this.forest.auto && !this.unlocked(1)) return false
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
      festival: this.festival?.snapshot() ?? null,
      park: this.park?.snapshot() ?? null,
      craft: this.craft?.snapshot() ?? null,
      mail: this.mail?.snapshot() ?? null,
      stream: this.stream?.snapshot() ?? null,
      nursery: this.nursery?.snapshot() ?? null,
      trail: this.trail?.snapshot() ?? null,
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
    const data = raw as ReturnType<Profile['snapshot']>
    if (!data || (data.active !== 'lake' && data.active !== 'forest')) throw Error('Missing location')
    // Restore into fresh objects. A failed import must never mutate a running game.
    const profile = new Profile(layout)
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
    if (forest.coins + spent + forest.basketSpent + trayCost(data.shifts?.forest) !== forest.earned)
      throw Error('Forest ledger mismatch')
    if (data.shifts !== undefined) profile.shifts.forest.restore(forest, data.shifts.forest)
    if (data.lake !== null) {
      if ((!forest.auto && !profile.unlocked(1)) || !data.lake) throw Error('Workshop locked')
      const lake = new Lake(layout)
      lake.restore(data.lake.game)
      lake.restoreExtra(data.lake.extra, trayCost(data.shifts?.lake), trayStems(data.shifts?.lake))
      profile.lake = lake
    }
    if (data.active === 'lake' && !profile.lake) throw Error('Missing workshop')
    if (data.trail !== undefined && data.trail !== null) {
      if (!profile.lake || profile.lake.stars < rules.pierStars) throw Error('Garden locked')
      profile.trail = Trails.restore(data.trail)
      if (profile.trail.active && data.active !== 'lake') throw Error('Missing pier')
    }
    if (data.nursery !== undefined && data.nursery !== null) {
      if (!profile.trail || profile.trail.blooms < greenhouse.requiredBlooms) throw Error('Greenhouse locked')
      profile.nursery = Nursery.restore(data.nursery, profile.trail.blooms)
      if (profile.nursery.active && !profile.trail.active) throw Error('Missing garden')
    }
    if (data.stream !== undefined && data.stream !== null) {
      if (!profile.nursery || profile.nursery.completed < streamRules.requiredStories)
        throw Error('Terraces locked')
      profile.stream = Terraces.restore(data.stream)
      if (profile.stream.active && !profile.nursery.active) throw Error('Missing greenhouse')
    }
    if (data.mail != null) {
      if (!profile.stream || profile.stream.completed < mailRules.requiredChapters)
        throw Error('Island post locked')
      profile.mail = IslandPost.restore(data.mail)
      if (profile.mail.active && !profile.stream.active) throw Error('Missing terraces')
    }
    if (data.craft != null) {
      if (!profile.mail || profile.mail.completed < craftRules.requiredChapters) throw Error('Street locked')
      profile.craft = CraftStreet.restore(data.craft, profile.mail.completed)
      if (profile.craft.active && !profile.mail.active) throw Error('Missing island post')
    }
    if (data.park != null) {
      if (!profile.craft || profile.craft.completed < parkRules.requiredStories) throw Error('Park locked')
      profile.park = SeasonPark.restore(data.park)
      if (profile.park.active && !profile.craft.active) throw Error('Missing street')
    }
    if (data.festival != null) {
      if (!profile.park || profile.park.completed < festivalRules.requiredSeasons)
        throw Error('Festival locked')
      profile.festival = Festival.restore(data.festival, profile.support())
      if (profile.festival.active && !profile.park.active) throw Error('Missing festival grounds')
    }
    // Both additions are optional for v1 journals written before stage 4.
    if (data.goals !== undefined) {
      if (
        !Array.isArray(data.goals) ||
        data.goals.length !== 2 ||
        !validGoal(forest, data.goals[0]) ||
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
      if (!profile.lake || !data.campaign || profile.trail?.active) throw Error('Missing campaign base')
      const { selected, outlets } = data.campaign
      if (!Array.isArray(outlets) || outlets.length !== shops.length) throw Error('Invalid shops')
      for (const [j, entry] of outlets.entries()) {
        if (entry === null) continue
        if (!profile.unlocked(j + 2)) throw Error('Shop locked')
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
      for (const id of data.awards) if (!profile.collectAward(id)) throw Error('Invalid award')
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
