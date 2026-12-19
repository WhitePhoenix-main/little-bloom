import type { Sound } from './audio'
import { tr } from './i18n'
import { get } from './ui'
import { craftDepth, type Activity } from './craft-view'
import type { CraftStreet } from './craft'
import { craftRules as c, amounts, enough, episodeOf, orderCount, unique } from './craft-rules'
import { title, shop, item, event, weather, goodsIcon as pic } from './craft-art'
import { heroName, taleLine, forkName, forkText, taleName, farewell } from './craft-tales'
import {
  bonus,
  help,
  receive,
  book,
  guide,
  stars,
  needs,
  lesson,
  eventDescription,
  tools,
  deal,
  stories,
  fairName,
  ending,
  productPanel,
  bargain,
  reset,
  more,
  stash,
  planTitle,
  titleEnd,
} from './craft-panels'
import { faces } from './mail-text'
import './craft.css'
import { parkRules } from './park-levels'

const heroIcon = (i: number) => faces[[2, 1, 2, 0, 1, 0][i]]
const back = () => tr('‹ Почта', '‹ Post')
const startOver = () =>
  tr(
    'Только корзина этой встречи будет очищена. Рекорд сохранится.',
    'Only this basket will be reset. Your best score will stay.',
  )
export function craftUI(
  current: () => CraftStreet,
  commit: (station: number, action?: Activity) => void,
  pause: () => void,
  leave: () => void,
  play: (sound: Sound) => void,
  blocked: () => boolean,
  visitPark: () => void,
) {
  const root = get('craft'),
    left = get('craft-order'),
    field = get('craft-field'),
    right = get('craft-panel'),
    dialog = get('craft-dialog') as HTMLDialogElement
  let station = 0,
    focus = -1,
    notice = 0,
    batch = 1
  function notify(message: string) {
    const el = get('craft-message')
    if (!el) return
    el.textContent = message
    el.hidden = false
    clearTimeout(notice)
    notice = window.setTimeout(() => (el.hidden = true), 3400)
  }
  function render() {
    const g = current(),
      j = g.job,
      bag = g.bag
    const side = g.choice,
      h = j.hero,
      won = g.won,
      deciding = g.deciding
    get('money').textContent = String(g.total)
    root.classList.toggle('craft-result', won || deciding)
    const heading = j.fair ? fairName() : taleName(j.chapter)
    const top = `<button id="craft-book" title="${stories()}">${heading}<small>${stories()} · ${g.index + 1}/${orderCount} ›</small></button>`
    const talk = `<button id="craft-talk"><span>${heroIcon(h)}${heroName(h)}</span><span>${won && j.fair ? farewell(h, side) : taleLine(j.chapter, j.episode, side)}</span></button>`
    const counts = amounts(j.order)
    const requests = [...unique(j.order), j.bonus[0]]
      .map((p, i, arr) => {
        const extra = i === arr.length - 1,
          have = extra ? Math.max(0, bag[p] - counts[p]) : bag[p],
          goal = extra ? 1 : counts[p]
        return `<button data-item="${p}" class="${extra ? 'craft-bonus ' : ''}${have >= goal ? 'craft-ready' : ''}" aria-label="${extra ? bonus() + ' ' : ''}${item(p)} ${have}/${goal}">
    ${pic(p)}<small>${item(p).replace('Аромасвеча', 'Арома&shy;свеча')}</small><b>${have >= goal ? '✓ ' : ''}${Math.min(have, goal)}/${goal}</b></button>`
      })
      .join('')
    const status = `<div id="craft-status"><button id="craft-weather">${weather[j.event]} ${event(j.event)} ›</button><button id="craft-limit" class="${g.used > g.limit ? 'over' : ''}">★ ${g.used}/${g.limit}</button></div>`
    left.innerHTML =
      top +
      talk +
      (!deciding ? `<div id="craft-request">${requests}</div>` + status : '') +
      `<div id="craft-nav"><button id="craft-back">${back()}</button><button id="craft-help" aria-label="${help()}">?</button></div>`
    field.innerHTML =
      c.unlocks
        .map((start, i) => {
          const open = i < j.unlocked,
            x = i % 2 === 0 ? -3.45 : 3.45,
            z = (Math.floor(i / 2) - 1) * 3.85 + 1.35
          return `<button data-station="${i}" style="--dx:${x};--dz:${z * craftDepth}" aria-pressed="${i === station}" class="${open ? '' : 'closed'}">
      <span>${open ? '' : '◆ '}${shop(i)}${open ? '' : ' · ' + (start + 1)}</span></button>`
        })
        .join('') + '<div role="status" id="craft-message" hidden></div>'
    if (deciding) {
      right.innerHTML = `<div id="craft-choice"><b>${tr('Чем поможем?', 'How can we help?')}</b>
    ${[0, 1].map((k) => `<button data-fork="${k}">${pic(c.signature[h][k])}<span>${forkName(h, k)}<small>${forkText(h, k)}</small></span></button>`).join('')}</div>`
      return
    }
    if (won) {
      const final = g.index === orderCount - 1
      const next = g.index + 1
      const unlock = c.unlocks.indexOf(next)
      const learned = c.techniques.indexOf(next)
      const msg = final
        ? titleEnd()
        : next === c.batchUnlock
          ? tr(
              'История завершена ☀ Открыты партии ×2 и ×3',
              'Story complete ☀ Batch sizes ×2 and ×3 unlocked',
            )
          : unlock >= 0
            ? tr('Новый дом · ', 'New shop · ') + shop(unlock) + (j.episode === 5 ? ' ☀' : '')
            : learned >= 0
              ? tr('Новый приём · ', 'New technique · ') + item(c.recipes[learned + c.goods.length][0])
              : j.episode === 5
                ? tr('История завершена ☀', 'Story complete ☀')
                : tr('Заказ передан!', 'Order delivered!')
      right.innerHTML = `<div id="craft-win"><strong>${stars(g.stars)}</strong>
     <b>${msg}</b><small>${g.limit >= g.used ? '✓' : '–'} ${tr('Экономия', 'Efficiency')} · ${g.market ? '✓' : '–'} ${bonus()}</small>
     <button id="craft-next" class="craft-go">${final ? fairName() : more()} ›</button>
     <button id="craft-reset">${tr('Повторить', 'Replay')}</button></div>`
      if (g.completed >= parkRules.requiredStories)
        get('craft-win').insertAdjacentHTML(
          'beforeend',
          `<button id="craft-garden">${tr('В парк ›', 'Park ›')}</button>`,
        )
      return
    }
    const recipes = j.list.filter((r) => c.goods[r.product] === station)
    const intro = g.index === 0 && !g.best(0) && !g.market && !g.full && focus < 0
    const highlight = intro ? g.hint()[0] : focus
    const cards = recipes
      .map((r) => {
        const multiplied = {
          ...r,
          needs: Array.from({ length: batch }, () => r.needs).flat(),
          qty: r.qty * batch,
        }
        const alt = r.id >= c.goods.length,
          available = enough(bag, multiplied.needs)
        const needed = amounts(j.full)[r.product] > bag[r.product]
        const active = highlight === r.id
        return `<button data-make="${r.id}" class="${active ? 'focus ' : ''}${available ? 'can' : 'short'}" aria-label="${item(r.product)} ×${r.qty * batch} ${alt ? tr('особый приём', 'special') : ''}">
     ${pic(r.product, r.qty * batch)}
     <span>${alt ? '✦ ' : ''}${item(r.product)}${needed ? ' •' : ''}<small>${r.needs.length ? needs(multiplied, bag) : tr('Собрать', 'Collect')}</small></span></button>`
      })
      .join('')
    const batches =
      g.index >= c.batchUnlock
        ? Array.from(
            { length: c.batchLimit - 1 },
            (_, i) =>
              `<button data-batch="${i + 2}" aria-pressed="${batch === i + 2}" aria-label="${tr('Сделать партий', 'Batches')} ×${i + 2}">×${i + 2}</button>`,
          ).join('')
        : ''
    const tool = `<div id="craft-tools"><button id="craft-stock">${tools()} · ${bag.reduce((a, b) => a + b, 0)}</button>
   <button id="craft-trades" ${!j.trades.length ? 'disabled' : ''}>⇄ ${deal()}${g.swapped ? ' ✓' : ''}</button></div>`
    const actions = `<div id="craft-actions"><button id="craft-undo" aria-label="${tr('Отменить', 'Undo')}" ${g.log.length ? '' : 'disabled'}>↶</button>
   <button id="craft-tip">${tr('Совет', 'Hint')}</button>
   ${g.ready ? `<button id="craft-give" class="craft-go">${receive()} ›</button>` : `<button id="craft-plan">${tr('Рецепты', 'Recipes')} ›</button>`}</div>`
    right.innerHTML = `<div id="craft-select"><button id="craft-name">${shop(station)} ${j.unlocked > 1 ? '›' : ''}</button>${batches}</div>
  <div id="craft-recipes" class="n${recipes.length}">${cards}</div>${tool}${actions}`
  }
  function setup() {
    batch = 1
    station = current().job.unlocked - 1
    focus = -1
    render()
  }
  function redraw(action?: Activity) {
    render()
    commit(station, action)
  }
  function open(name: string, html: string) {
    dialog.innerHTML = `<div class="heading"><h2 id="craft-title">${name}</h2><button id="craft-close" aria-label="${tr('Закрыть', 'Close')}">×</button></div><div class="craft-body">${html}</div>`
    if (!dialog.open) {
      dialog.showModal()
      pause()
    }
    dialog.scrollTop = 0
  }
  function close() {
    if (dialog.open) {
      dialog.close()
      pause()
    }
  }
  dialog.onclose = pause
  function library(chapter = current().job.fair ? 6 : current().job.chapter) {
    const park =
      current().completed >= parkRules.requiredStories
        ? `<button id="craft-park" class="craft-go">${tr('Парк четырёх сезонов ›', 'Four Seasons Park ›')}</button>`
        : ''
    open(title() + ' · ' + current().solved + '/' + orderCount, park + book(current(), chapter))
  }
  function recipe(p: number) {
    open(item(p), productPanel(current(), p))
  }
  function changeStation(i: number, specific = -1) {
    if (i >= current().job.unlocked)
      return notify(shop(i) + tr(' откроется в заказе ', ' opens at order ') + (c.unlocks[i] + 1))
    close()
    batch = 1
    station = i
    focus = specific
    redraw()
  }
  function perform(id: number) {
    const g = current(),
      r = [...g.job.list, ...g.job.trades].find((x) => x.id === id)
    if (!r) return
    const count = id >= c.recipes.length ? 1 : batch
    if (g.log.length + count > c.history) {
      open(
        reset(),
        `<p>${tr('Корзина заполнена. Отмените лишние действия или начните заново.', 'Basket full. Undo extra actions or start again.')}</p><button id="craft-confirm-reset">${reset()}</button>`,
      )
      return
    }
    if (!g.act(id, count)) {
      if (count > 1) {
        batch = 1
        render()
        return notify(
          tr(
            'Не хватает на несколько партий. Выбрана одна.',
            'Not enough for multiple batches. Back to one.',
          ),
        )
      }
      return recipe(r.product)
    }
    close()
    focus = -1
    batch = 1
    station = c.goods[r.product]
    play(
      id >= c.recipes.length
        ? 'sale'
        : (['pick', 'water', 'store', 'plant', 'upgrade', 'pick'] as const)[station],
    )
    redraw({ product: r.product })
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const chip = document.createElement('span')
      chip.className = 'craft-drop'
      chip.innerHTML = '+' + r.qty * count + pic(r.product)
      field.append(chip)
      chip.animate(
        [
          { opacity: 0, translate: '-50% 0' },
          { opacity: 1, offset: 0.25 },
          { opacity: 1, offset: 0.76 },
          { translate: '-50% -150%', opacity: 0 },
        ],
        { duration: 930, easing: 'ease-out' },
      ).onfinish = () => chip.remove()
    }
  }
  function give() {
    const g = current()
    if (!g.deliver()) return
    close()
    play(g.job.episode === 5 ? 'star' : 'order')
    redraw({ product: g.job.order[0], deliver: true })
  }
  root.onclick = (e) => {
    const button = (e.target as Element).closest('button')
    if (!button || button.disabled || (!dialog.open && blocked())) return
    const { id, dataset: d } = button,
      g = current(),
      j = g.job
    if (d.station !== undefined) return changeStation(+d.station)
    if (d.make !== undefined) return perform(+d.make)
    if (d.trade !== undefined) return perform(+d.trade)
    if (d.item !== undefined) return recipe(+d.item)
    if (d.focus !== undefined) return changeStation(c.goods[c.recipes[+d.focus][0]], +d.focus)
    if (d.story !== undefined) return library(+d.story)
    if (d.order !== undefined || d.alt !== undefined) {
      const i = Number(d.order ?? d.alt),
        h = episodeOf(i).hero
      if (!g.select(i, d.alt !== undefined ? 1 - g.choices[h] : undefined)) return
      close()
      setup()
      return commit(station)
    }
    if (d.fork !== undefined && g.choose(+d.fork)) {
      play('star')
      station = c.goods[c.signature[j.hero][g.choice]]
      return redraw()
    }
    if (id === 'craft-book' || id === 'craft-open-book') return library()
    if (d.batch !== undefined) {
      batch = batch === +d.batch ? 1 : +d.batch
      render()
      return notify(tr('Следующая работа · партий ', 'Next craft · batches ') + batch)
    }
    if (id === 'craft-name') return changeStation((station + 1) % j.unlocked)
    if (id === 'craft-help') return open(help(), guide())
    if (id === 'craft-talk') {
      const note =
        j.episode === 1 && g.index === g.solved && g.choice >= 0
          ? `<button id="craft-rethink">${tr('Изменить решение', 'Change choice')}</button>`
          : ''
      return open(
        heroName(j.hero),
        `<p>${taleLine(j.chapter, j.episode, g.choice)}</p>
    ${g.choice >= 0 ? '<b>' + forkName(j.hero, g.choice) + '</b><p>' + forkText(j.hero, g.choice) + '</p>' : ''}${note}<button id="craft-open-book">${stories()} ›</button>`,
      )
    }
    if (id === 'craft-rethink' && g.select(g.index, 1 - g.choice)) {
      close()
      focus = -1
      return redraw()
    }
    if (id === 'craft-weather' || id === 'craft-limit')
      return open(
        event(j.event),
        eventDescription(g) +
          `<p>★ ${tr('Цель по числу работ', 'Action target')} · ${g.used}/${g.limit}. ${tr('Сделка бесплатна. Превышение влияет только на звезду.', 'Barter is free. Exceeding the target only affects one star.')}</p>`,
      )
    if (id === 'craft-tip' || d.lesson !== undefined) return open(planTitle(), lesson(g, d.lesson !== '0'))
    if (id === 'craft-plan') {
      return open(
        tr('Рецепты', 'Recipes'),
        `<p>${tr('Выберите изделие, чтобы посмотреть его состав.', 'Choose a product to see its ingredients.')}</p>
   <div class="craft-shelf">${unique(j.full)
     .map((i) => `<button data-item="${i}">${pic(i)}${item(i)} ›</button>`)
     .join('')}</div><button id="craft-guide">${help()}</button>`,
      )
    }
    if (id === 'craft-guide') return open(help(), guide())
    if (id === 'craft-stock') return open(tools(), stash(g))
    if (id === 'craft-trades' || id === 'craft-deal') return open(deal(), bargain(g))
    if (id === 'craft-reset' && !g.won && g.log.length)
      return open(reset() + '?', `<p>${startOver()}</p><button id="craft-confirm-reset">${reset()}</button>`)
    if (id === 'craft-end' || (id === 'craft-next' && g.index === orderCount - 1))
      return open(fairName(), ending(g))
    close()
    focus = -1
    if (id === 'craft-back') return leave()
    if (id === 'craft-park' || id === 'craft-garden') return visitPark()
    batch = 1
    if (id === 'craft-give' && !g.market)
      return open(
        receive() + '?',
        `<p>${tr('Заказ собран. Ещё одно изделие для витрины принесёт звезду.', 'The order is ready. Make one extra item for a display star.')}</p><button data-item="${j.bonus[0]}">${pic(j.bonus[0]) + item(j.bonus[0])} ›</button><button id="craft-confirm-give">${tr('Отдать сейчас', 'Give now')} · ${stars(g.stars)}</button>`,
      )
    if (id === 'craft-give' || id === 'craft-confirm-give') return give()
    if (id === 'craft-next' && g.select(g.index + 1)) {
      setup()
      return commit(station)
    }
    if ((id === 'craft-reset' || id === 'craft-confirm-reset') && g.restart()) return redraw()
    if (id === 'craft-undo' && g.undo()) redraw()
  }
  function key(e: KeyboardEvent) {
    if (blocked() || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
    if (e.key === 'Escape') library()
    if (e.key === 'Backspace') {
      e.preventDefault()
      get('craft-undo')?.click()
    }
    if (/^[1-6]$/.test(e.key)) changeStation(Number(e.key) - 1)
  }
  return { setup, notify, key, paused: () => dialog.open, selected: () => station }
}
