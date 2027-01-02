import { pavilionStock } from './pavilion'
import { installPricing, priceLabel, priceTag } from './pricingView'
import { tr } from '../i18n'
import {
  accent,
  bouquet,
  confirmVariety,
  draftRequests,
  fits,
  pickColor,
  reshape,
  saveBouquet,
  stepCount,
  total,
  type Draft,
} from './bouquet'
import {
  base,
  cap,
  catalog,
  colorName,
  flower,
  kind,
  materialIds,
  materialName,
  opens,
  rules,
  sections,
  shades,
  shapeName,
  shapes,
  species,
  speciesName,
  studio,
  supplies,
  tier,
  varietyName,
  type Charm,
  type Paper,
  type Ribbon,
  type Shape,
} from './catalog'
import { bloomArt, bouquetArt, escapeText, materialArt } from './art/draw'
import { preview } from './art/arrangement'
import { keepFinale } from './finale'
import { btn, cash, close, icon, img, lock, panel, shopRoom, tick, title, type Frame, type UI } from './ui'

const labels = () => ({
  paper: tr('Упаковка', 'Paper'),
  ribbon: tr('Лента', 'Ribbon'),
  charm: tr('Украшение', 'Decoration'),
})
const editorLabel = () => tr('Фирменный букет', 'Signature bouquet')
const colorsLabel = () => tr('Все цветы', 'All flowers')
const displayLabel = () => tr('Витрина', 'Showcase')
const classicHint = () =>
  tr(
    'Для этой формы нужно хотя бы три цветка. Выбрана «Классика».',
    'This shape needs at least three flowers. Switched to Classic.',
  )
const countLabel = (n: number) => `<span class="count">${n}/${rules.maxStems}</span>`
export function installStudio(ui: UI) {
  installPricing(ui)
  const draft = () => ui.p.display.draft!
  const value = () => draft().value
  const known = (id: string) => ui.p.garden.known.includes(id)
  const full = () => ui.p.display.entries.length >= studio.display[ui.p.display.rank]
  const colorsMode = (frame: Frame) => frame.id.split(':')[0]
  const selected = (frame: Frame) => Number(frame.id.split(':')[1] || 0)
  const previewed = new WeakSet<Frame>()
  function editRow(index: number) {
    const b = value(),
      s = b.stems[index]
    if (!s) return btn('flowers', icon('plus') + ' ' + tr('Добавить', 'Add flower'), '', 'slot vacant')
    const main = b.main === s.id,
      name = speciesName(kind(s.id))
    const toggle = tr('Сделать главным', 'Make the focal flower')
    return `<div class="slot${main ? ' accent' : ''}">
     ${btn('accent', bloomArt(s.id) + (main ? img('star') : ''), s.id, 'tile flower-art', varietyName(s.id) + ' · ' + toggle, false, main)}
     <div class="portion">
       ${btn('flowers', escapeText(name), s.id, 'flower-link', tr('Сменить сорт', 'Change variety') + ' · ' + name)}
       <div class="stepper">${btn('minus', icon('minus'), s.id, 'round amber', tr('Убрать', 'Remove') + ' · ' + name)}
       <b>${s.count}</b>${btn('plus', icon('plus'), s.id, 'round lime', tr('Добавить', 'Add') + ' · ' + name, total(b) >= rules.maxStems)}</div>
     </div>
   </div>`
  }
  function showEditor() {
    const b = value(),
      n = total(b),
      p = ui.p
    const example =
      n >= 3 ? b : bouquet([base(2), base(1), base(0)], { paper: b.paper, ribbon: b.ribbon, charm: b.charm })
    const forms = shapes
      .map((shape, i) => {
        const active = b.shape === shape
        const locked = cap(p.cleared) < studio.shapeAt[i] || (n < 3 && shape !== 'classic')
        return btn(
          'shape',
          bouquetArt({ ...(n && shape === 'classic' ? b : example), shape }) +
            '<span>' +
            shapeName(shape) +
            '</span>' +
            (active ? tick() : '') +
            (locked ? lock() : ''),
          shape,
          'tile option' + (active ? ' chosen' : ''),
          shapeName(shape) + (locked ? tr(' · Закрыто', ' · Locked') : ''),
          false,
          active,
        )
      })
      .join('')
    const materials = sections
      .map((section) => {
        const items: (string | null)[] = Object.keys(studio[section])
        if (section === 'charm') items.unshift(null)
        const available: string[] = supplies(
          section,
          cap(p.cleared),
          draft().from === 'finale' ? 1 : tier(p.reputation),
        )
        return `<div class="rack">
       <div class="rack-label">${labels()[section]}
       <span>${btn('scroll-left', icon('left'), section, 'rack-arrow', tr('Назад', 'Back'))}
       ${btn('scroll-right', icon('right'), section, 'rack-arrow', tr('Дальше', 'Next'))}</span></div>
       <div class="swatches" data-scroll="${section}">${items
         .map((item) => {
           const active = b[section] === item
           const locked = !!item && !available.includes(item)
           return btn(
             'trim',
             materialArt(section, item) + (active ? tick() : '') + (locked ? lock() : ''),
             section + '.' + (item ?? 'none'),
             'tile' + (active ? ' chosen' : ''),
             materialName(section, item) + (locked ? tr(' · Закрыто', ' · Locked') : ''),
             false,
             active,
           )
         })
         .join('')}</div>
     </div>`
      })
      .join('')
    return `${shopRoom}
    <div class="studio-layout">
    ${title(editorLabel())}${close('leave-editor')}
    <aside class="frame stem-panel">
      <h2>${tr('Цветы', 'Flowers')} ${countLabel(n)}</h2>
      <div class="portions">${Array.from({ length: rules.maxTypes }, (_, i) => editRow(i)).join('')}</div>
      ${btn('flowers', img('album') + colorsLabel(), '', 'pill teal all')}
    </aside>
    <div class="composition">
      <label class="name-field"><input enterkeyhint="done" maxlength="${rules.maxName}" value="${escapeText(b.name)}" aria-label="${tr('Название букета', 'Bouquet name')}" placeholder="${tr('Назовите букет', 'Name your bouquet')}" autocomplete="off">${icon('pencil')}</label>
      <div class="mat"></div><div class="desk-props" aria-hidden="true">
       <div class="snips"></div>${materialArt('paper', 'pink')}
      </div>
      <canvas id="preview" width="800" height="800" aria-label="${escapeText(b.name)}"></canvas>
      ${n ? '' : btn('flowers', icon('plus') + tr('Выбрать цветы', 'Choose flowers'), '', 'pill teal empty-cta')}
      <footer>
        ${priceTag(b, true)}
        ${btn('commit', icon('check') + tr('Сохранить', 'Save'), '', 'pill lime save', '', !n || !b.name.trim())}
      </footer>
    </div>
    <aside class="frame finish-panel">
      <h2>${tr('Форма', 'Shape')}</h2>
      <div class="forms">${forms}</div>
      ${materials}
    </aside>
    </div>`
  }
  let animate = false
  ui.views.editor = {
    html: showEditor,
    label: editorLabel,
    mounted(host, frame) {
      preview(host.querySelector<HTMLCanvasElement>('#preview')!, value(), animate && !host.inert)
      host.querySelector('input')!.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || e.isComposing || e.repeat) return
        e.preventDefault()
        const done = host.querySelector<HTMLElement>('.save:enabled')
        ;(done ?? host).focus({ preventScroll: true })
      })
      animate = false
      host.querySelectorAll<HTMLElement>('.swatches').forEach((el) => {
        // Chrome may stop scrolling as soon as the centre of a swatch is
        // visible. Keep the entire focused tile and its checkmark in view.
        el.addEventListener('focusin', (event) => {
          const item = event.target
          if (!(item instanceof HTMLButtonElement) || !item.matches(':focus-visible')) return
          const button = item.getBoundingClientRect()
          const strip = el.getBoundingClientRect()
          if (button.left < strip.left || button.right > strip.right) {
            el.scrollBy({
              left: (button.left + button.right - strip.left - strip.right) / 2,
              behavior: 'instant',
            })
          }
        })
        el.addEventListener(
          'wheel',
          (e) => {
            if (e.deltaY) {
              el.scrollLeft += e.deltaY
              e.preventDefault()
            }
          },
          { passive: false },
        )
        if (!frame.scroll[el.dataset.scroll!]) {
          const chosen = el.querySelector<HTMLElement>('.chosen')
          if (chosen && chosen.offsetLeft > el.clientWidth * 0.8)
            el.scrollLeft = chosen.offsetLeft - el.clientWidth * 0.63
        }
      })
    },
    input(el) {
      const b = value()
      b.name = el.value
      ui.screen.querySelector('#preview')!.setAttribute('aria-label', b.name)
      const price = ui.screen.querySelector<HTMLButtonElement>('[data-act="pricing"]')
      if (price) {
        price.title = priceLabel(b)
        price.setAttribute('aria-label', price.title)
      }
      ui.screen.querySelector<HTMLButtonElement>('.save')!.disabled = !b.name.trim() || !total(b)
      ui.save()
    },
    back: () => ui.open('leave'),
  }
  ui.views.leave = {
    modal: true,
    label: () => tr('Закрыть редактор?', 'Close the editor?'),
    html: () =>
      panel(
        tr('Черновик', 'Draft'),
        `<p>${tr('Изменения попадут на витрину только после сохранения.', 'Only saved changes go on display.')}</p>
   <div class="choices">${btn('keep', tr('Оставить черновик', 'Keep draft'), '', 'pill teal')}${btn('cancel-draft', tr('Отменить правки', 'Discard changes'), '', 'pill amber')}</div>`,
        'small',
      ),
  }
  function adjust(id: string, d: 1 | -1) {
    const before = value().main
    const changed = stepCount(value(), id, d)
    if (changed === 'fallback') ui.notify(classicHint())
    else if (before !== value().main && value().main)
      ui.notify(tr('Главный цветок — ', 'Focal flower · ') + varietyName(value().main))
    animate = true
    ui.change()
  }
  function scroll(id: string, dir: number) {
    const el = ui.screen.querySelector<HTMLElement>('[data-scroll="' + id + '"]')!
    el.scrollBy({
      left: el.clientWidth * 0.76 * dir,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
  function gallery(frame: Frame) {
    const i = selected(frame),
      mode = colorsMode(frame),
      d = mode === 'editor' ? draft() : undefined
    const current = frame.pick || base(i)
    const location = mode === 'bed' ? ui.p.garden.beds.findIndex((row) => row.includes(current)) : -1
    const left = species
      .map((s, k) => {
        const locked = opens(base(k)) > cap(ui.p.cleared)
        const id = d?.value.stems.find((t) => flower(t.id) === s)?.id ?? base(k)
        return btn(
          'species',
          bloomArt(id) + '<span>' + speciesName(k) + '</span>' + (locked ? lock() : ''),
          k,
          'tile species' + (k === i ? ' picked' : ''),
          speciesName(k) + (locked ? tr(' · Закрыто', ' · Locked') : ''),
          false,
          k === i,
        )
      })
      .join('')
    const right = shades
      .map((c) => {
        const id = species[i] + '.' + c
        const legendary = c === 'legend'
        return btn(
          'color',
          bloomArt(id, false) +
            (legendary ? '<span>' + colorName(id) + '</span>' : '') +
            (!known(id) ? lock() : id === current ? tick() : ''),
          id,
          'tile color' + (id === current ? ' chosen' : '') + (legendary ? ' legend' : ''),
          varietyName(id) + (known(id) ? '' : tr(' · Открыть рецепт', ' · View recipe')),
          false,
          id === current,
        )
      })
      .join('')
    // Let the player compare an available colour on all stems of that species
    // without changing the saved draft until Choose. A full mix still requires
    // a separate decision about which species to replace.
    let arrangement = d?.value
    if (
      d &&
      known(current) &&
      !d.value.stems.some((s) => s.id === current) &&
      (previewed.has(frame) || draftRequests(d).includes(current))
    ) {
      const sample = structuredClone(d.value)
      if (pickColor(sample, current, ui.p.garden.known) === 'changed') arrangement = sample
    }
    const contents = arrangement
      ? `<div class="price current">${arrangement === d?.value ? tr('В букете', 'In bouquet') : tr('Примерка', 'Preview')} ${arrangement.stems.map((s) => `<span>${bloomArt(s.id)}×${s.count}</span>`).join('')}${countLabel(total(arrangement))}</div>`
      : `<div class="price current">${location >= 0 ? img('garden') + tr('Цветник ', 'Flower bed ') + (location + 1) : img('album') + ' ' + ui.p.garden.known.length + '/' + catalog.size} <span>${img('star')}${catalog.get(current)!.rarityDraft}</span></div>`
    return `<article class="frame album-sheet">${title(colorsLabel())}${close()}
    <div class="spread">
      <div class="leaf-page"><h2>${tr('Виды цветов', 'Flower types')}</h2><section class="species-grid">${left}</section></div>
      <div class="leaf-page"><h2>${speciesName(i)} <em>${colorName(current)}</em></h2><section class="color-grid">${right}</section></div>
    </div>
    <footer>${contents}${btn('choose', icon('check') + (mode === 'album' ? tr('В лавку', 'Use in shop') : tr('Выбрать', 'Choose')), current, 'pill lime', '', !known(current))}</footer>
   </article>`
  }
  ui.views.colors = { modal: true, html: gallery, label: colorsLabel }
  ui.views.replace = {
    modal: true,
    label: () => tr('Заменить вид', 'Replace species'),
    html: (f) =>
      panel(
        tr('Заменить вид', 'Replace species'),
        `<p>${tr('Какие цветы заменить?', 'Which flowers should be replaced?')}</p><div class="choices">${value()
          .stems.map((s) =>
            btn('swap', bloomArt(s.id) + speciesName(kind(s.id)) + ' ×' + s.count, s.id, 'tile swap'),
          )
          .join('')}</div><p>${varietyName(f.id)}</p>`,
        'small',
      ),
  }
  function returnToEditor(id: string, replace?: string) {
    const result = pickColor(value(), id, ui.p.garden.known, replace)
    if (result === 'replace') {
      ui.open('replace', id)
      return
    }
    if (result === 'locked') {
      ui.open('recipe', id)
      return
    }
    confirmVariety(draft(), id)
    animate = true
    if (ui.save() || !ui.protected) ui.until('editor')
  }
  function leave(keep: boolean) {
    const source = draft().from
    if (!keep) delete ui.p.display.draft
    if (!ui.save() && ui.protected) return
    if (source === 'finale') ui.act('returnFinale')
    else ui.until('display')
  }
  const pageSize = 3
  const pageCount = () => Math.ceil((ui.p.display.entries.length + Number(!full())) / pageSize)
  ui.actions['show-page'] = (id) => {
    const n = Number(id)
    if (ui.top.page !== 'display' || !Number.isInteger(n) || n < 0 || n >= pageCount()) return
    ui.top.pick = id
    ui.draw()
  }
  ui.views.display = {
    label: displayLabel,
    html: (f) => {
      const p = ui.p,
        d = p.display
      const pages = pageCount()
      const page = Math.min(Number(f.pick) || 0, pages - 1)
      const rows = d.entries.map(({ bouquet: b, sales, revenue }) => {
        const ready = fits(b, pavilionStock(p))
        const featured = d.featured === b.id
        const edit = btn(
          'edit',
          bouquetArt(b) + '<b>' + escapeText(b.name) + '</b>' + icon('pencil'),
          b.id,
          'edit-card' + (b.name.length > 17 ? ' long-name' : ''),
          tr('Изменить', 'Edit') + ' · ' + b.name,
        )
        const feature = btn(
          'feature',
          img('star'),
          b.id,
          'round ' + (featured ? 'lime' : 'amber'),
          tr('Визитная карточка', 'Feature this bouquet'),
          false,
          featured,
        )
        const status = btn(
          'assortment',
          ready ? icon('check') + tr('В вёдрах', 'In stock') : tr('Сменить цветы', 'Change stock'),
          b.id,
          'pill teal',
        )
        return `<section class="tile show-item">
             ${edit}
             <div class="line sold-line">${tr('Продано', 'Sold')} ×${sales} · ${cash(revenue)}</div>
             <div class="choices">${feature}${status}</div>
             ${priceTag(b)}
           </section>`
      })
      if (!full())
        rows.push(
          btn(
            'new-design',
            icon('plus') + tr('Создать букет', 'Create bouquet'),
            '',
            'tile show-item create-card',
          ),
        )
      const actions =
        (d.draft
          ? btn('resume-editor', tr('Вернуться к букету', 'Return to bouquet'), '', 'pill lime')
          : '') +
        btn('greenhouse', img('garden') + tr('Теплица', 'Greenhouse'), '', 'pill teal') +
        (full() && d.rank < studio.display.length - 1 && ui.actions.invest
          ? btn('invest', img('upgrades') + tr('Расширить', 'Expand'), 'display', 'pill teal')
          : '') +
        (import.meta.env.DEV && ui.actions.previewShift && d.entries.length
          ? btn('previewShift', tr('Заказ в лавке', 'Shop order'), '', 'pill lime')
          : '')
      const count =
        tr('Фирменные букеты', 'Signature bouquets') + ' · ' + d.entries.length + '/' + studio.display[d.rank]
      const pagesNav =
        pages > 1
          ? `<div class="line shelf-pager">${btn('show-page', icon('left'), page - 1, 'round teal', tr('Предыдущая страница', 'Previous page'), page === 0)}<span>${page + 1} / ${pages}</span>${btn('show-page', icon('right'), page + 1, 'round teal', tr('Следующая страница', 'Next page'), page === pages - 1)}</div>`
          : ''
      return (
        shopRoom +
        panel(
          displayLabel(),
          `<div class="line shelf-title"><span>${count}</span>${pagesNav}</div><div class="gallery">${rows.slice(page * pageSize, (page + 1) * pageSize).join('')}</div><div class="choices shelf-links">${actions}</div>`,
          'display-panel',
          ui.stack.length > 1 ? 'back' : '',
        )
      )
    },
  }
  const openDraft = (d: Draft) => {
    if (ui.p.display.draft) {
      ui.notify(tr('Сначала завершите текущий черновик', 'Finish your draft first'))
      return
    }
    ui.p.display.draft = d
    if (ui.save() || !ui.protected) ui.open('editor')
  }
  ui.actions['scroll-left'] = (id) => scroll(id, -1)
  ui.actions['scroll-right'] = (id) => scroll(id, 1)
  ui.actions['leave-editor'] = () => ui.open('leave')
  ui.actions.keep = () => leave(true)
  ui.actions['cancel-draft'] = () => leave(false)
  ui.actions.minus = (id) => adjust(id, -1)
  ui.actions.plus = (id) => adjust(id, 1)
  ui.actions.accent = (id) => {
    accent(value(), id)
    animate = true
    ui.change()
  }
  ui.actions.shape = (id) => {
    if (cap(ui.p.cleared) < studio.shapeAt[shapes.indexOf(id as Shape)]) {
      ui.notify(tr('Эта форма откроется по сюжету', 'Unlock this shape in the story'))
      return
    }
    if (!reshape(value(), id as Shape)) {
      ui.notify(classicHint())
      return
    }
    animate = true
    ui.change()
  }
  ui.actions.trim = (key) => {
    const [section, id] = key.split('.')
    const group = sections.find((g) => g === section)!
    const allowed: string[] = supplies(
      group,
      cap(ui.p.cleared),
      draft().from === 'finale' ? 1 : tier(ui.p.reputation),
    )
    if (id !== 'none' && !allowed.includes(id)) {
      ui.notify(
        tr('Откроется с ростом репутации или по сюжету', 'Unlock through reputation or story progress'),
      )
      return
    }
    const b = value()
    if (group === 'paper' && materialIds(group).includes(id as Paper)) b.paper = id as Paper
    if (group === 'ribbon' && materialIds(group).includes(id as Ribbon)) b.ribbon = id as Ribbon
    if (group === 'charm') b.charm = id === 'none' ? null : (id as Charm)
    ui.change()
  }
  ui.actions.flowers = (id) => {
    const d = draft()
    const i = id ? kind(id) : d.selected
    ui.open('colors', 'editor:' + i, d.value.stems.find((s) => kind(s.id) === i)?.id ?? base(i))
  }
  ui.actions.species = (id) => {
    const f = ui.top,
      i = Number(id)
    const mode = colorsMode(f)
    previewed.delete(f)
    f.id = mode + ':' + i
    f.pick =
      (mode === 'editor' ? value().stems.find((s) => kind(s.id) === i)?.id : undefined) ??
      ui.p.garden.active[i]
    ui.draw()
  }
  ui.actions.color = (id) => {
    if (!known(id)) {
      ui.open('recipe', id)
      return
    }
    ui.top.pick = id
    previewed.add(ui.top)
    ui.draw()
  }
  ui.actions.choose = (id) => {
    if (colorsMode(ui.top) === 'editor') returnToEditor(id)
    else ui.act('choose-' + colorsMode(ui.top), id)
  }
  ui.actions.swap = (id) => returnToEditor(ui.top.id, id)
  ui.actions.commit = () => {
    if (draft().from === 'finale') {
      if (!keepFinale(ui.p)) return ui.notify(tr('Добавьте цветы и название', 'Add flowers and a name'))
      if (!ui.save() && ui.protected) return
      ui.play('star')
      ui.act('returnFinale')
      return
    }
    const index = ui.p.display.entries.findIndex((e) => e.bouquet.id === value().id)
    const result = saveBouquet(ui.p.display, ui.p.garden.known)
    if (result === 'saved') {
      ui.play('star')
      const display = ui.stack.find((f) => f.page === 'display')
      if (display)
        display.pick = String(Math.floor((index >= 0 ? index : ui.p.display.entries.length - 1) / pageSize))
      if (ui.save() || !ui.protected) ui.until('display')
    } else
      ui.notify(
        result === 'duplicate'
          ? tr('Такой состав и оформление уже на витрине', 'This combination is already on display')
          : result === 'full'
            ? tr('Витрина заполнена', 'Showcase full')
            : tr('Добавьте цветы и название', 'Add flowers and a name'),
      )
  }
  ui.actions.edit = (id) => {
    const entry = ui.p.display.entries.find((e) => e.bouquet.id === id)!
    openDraft({
      value: structuredClone(entry.bouquet),
      from: 'display',
      selected: kind(entry.bouquet.stems[0].id),
    })
  }
  ui.actions['new-design'] = () => openDraft({ value: bouquet([]), from: 'display', selected: 0 })
  ui.actions['resume-editor'] = () => {
    const pending = draftRequests(draft()).find(known)
    ui.open('editor')
    if (pending) ui.open('colors', 'editor:' + kind(pending), pending)
  }
  ui.actions.feature = (id) => {
    ui.p.display.featured = id
    ui.change()
  }
}
