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

export class Profile {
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
  get sunshine() {
    const shopRewards = this.forest.rank - 1 + ((this.lake?.stars ?? 1) - 1)
    const gardenRewards = (this.trail?.blooms ?? 0) * rules.sunshinePerBloom
    const orders = Math.floor((this.nursery?.completed ?? 0) / greenhouse.storiesPerSunshine)
    const stream = (this.stream?.completed ?? 0) * streamRules.sunshinePerChapter
    const mail = (this.mail?.completed ?? 0) * mailRules.sunshinePerChapter
    const craft = (this.craft?.completed ?? 0) * craftRules.sunshinePerStory
    const park = (this.park?.completed ?? 0) * parkRules.sunshinePerSeason
    const shows = (this.festival?.performed ?? 0) * festivalRules.sunshinePerShow
    return shopRewards + gardenRewards + orders + stream + mail + craft + park + shows - this.claimed
  }
  constructor(layout: Layout) {
    this.forest = new Game(layout)
  }
  get game() {
    return this.active === 'lake' ? this.lake! : this.forest
  }

  reward(video = false) {
    if (this.trail?.active || this.sunLeft > 0 || (!video && !this.sunshine)) return false
    if (!video) this.claimed++
    this.sunLeft = balance.sunshine.seconds
    return true
  }
  tick(seconds: number) {
    if (this.trail?.active || this.game.paused || !Number.isFinite(seconds) || seconds <= 0) return []
    const active = Math.min(this.sunLeft, seconds)
    this.sunLeft -= active
    return this.game.tick(seconds + active * (balance.sunshine.multiplier - 1))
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
    if (this.trail?.active || this.game.paused || !this.forest.auto) return false
    // The bonus is the opening balance of a new workshop. A trip back never creates another shop.
    this.lake ??= new Lake(layout)
    this.active = this.active === 'lake' ? 'forest' : 'lake'
    this.game.setLayout(layout)
    return true
  }

  snapshot() {
    return {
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
    if (forest.coins + spent !== forest.earned) throw Error('Forest ledger mismatch')
    if (data.lake !== null) {
      if (!forest.auto || !data.lake) throw Error('Workshop locked')
      const lake = new Lake(layout)
      lake.restore(data.lake.game)
      lake.restoreExtra(data.lake.extra)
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
    if (data.claimed !== undefined) {
      if (!Number.isSafeInteger(data.claimed) || data.claimed < 0 || data.claimed > profile.sunshine)
        throw Error('Invalid sunshine count')
      profile.claimed = data.claimed
    }
    profile.active = data.active
    return profile
  }
}
