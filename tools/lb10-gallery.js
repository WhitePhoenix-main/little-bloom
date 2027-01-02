// The file works under file://. It needs no server, user profile or network.
;(() => {
  const by = (id) => document.getElementById(id)
  const { sections, photos, cues } = JSON.parse(by('data').textContent)
  const player = by('footage')
  const film = by('film')
  if (cues) {
    const watch = by('watch')
    const close = by('close-film')
    const buttons = [...film.querySelectorAll('.cues button')]
    function seek(index) {
      if (!player.getAttribute('src')) player.src = './Little-Bloom.mp4'
      player.currentTime = cues[index]
      player.play().catch(() => {
        /* Keep the native play and download controls available. */
      })
    }
    // Enter moves focus between these buttons. A held key must not also
    // activate the newly focused button on the other side of the dialog.
    for (const button of [watch, close]) {
      button.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && event.repeat) event.preventDefault()
      })
    }
    watch.hidden = false
    watch.onclick = () => {
      film.showModal()
      seek(0)
    }
    close.onclick = () => film.close()
    film.onclose = () => {
      if (!film.open) player.pause()
    }
    buttons.forEach((button, i) => (button.onclick = () => seek(i)))
    player.ontimeupdate = () => {
      const current = cues.findLastIndex((time) => player.currentTime >= time)
      buttons.forEach((button, i) => {
        if (i === current) button.setAttribute('aria-current', 'true')
        else button.removeAttribute('aria-current')
      })
    }
  }
  const groups = { all: 'Все', ...sections }
  const pad = (n) => String(n).padStart(2, '0')
  const historyKey = () => location.hash.slice(1).split('/')
  let selected,
    visible,
    topic,
    grid = false
  const topics = by('topics'),
    rail = by('strip'),
    mode = by('mode'),
    wall = by('grid')
  // Some touch browsers report both pointer events but lose the compatibility
  // click after a swipe. Activate a completed tap once and keep native keyboard
  // and mouse clicks. Scrolling, dragging out and multi-touch are not taps.
  let pressed,
    handled = false
  document.addEventListener(
    'pointerdown',
    (event) => {
      handled = false
      const control = event.target.closest('button, a[href]')
      pressed =
        control && event.pointerType === 'touch' && event.isPrimary && !control.disabled
          ? { control, id: event.pointerId, x: event.clientX, y: event.clientY }
          : null
    },
    true,
  )
  function moved(event) {
    return Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 10
  }
  document.addEventListener(
    'pointermove',
    (event) => {
      if (pressed?.id === event.pointerId && moved(event)) pressed = null
    },
    true,
  )
  document.addEventListener(
    'pointercancel',
    () => {
      pressed = null
    },
    true,
  )
  document.addEventListener(
    'pointerup',
    (event) => {
      if (pressed?.id !== event.pointerId) return
      const { control } = pressed
      const tap = !moved(event) && control.contains(document.elementFromPoint(event.clientX, event.clientY))
      pressed = null
      if (!tap) return
      handled = true
      control.focus({ preventScroll: true })
      control.click()
    },
    true,
  )
  document.addEventListener(
    'click',
    (event) => {
      if (!handled || !event.detail) return
      handled = false
      event.preventDefault()
      event.stopImmediatePropagation()
    },
    true,
  )
  const left = by('topics-back'),
    right = by('topics-more')
  function topicArrows() {
    const room = topics.parentElement.clientWidth
    const more = topics.scrollWidth > room + 1
    left.hidden = right.hidden = !more
    left.disabled = topics.scrollLeft <= 1
    right.disabled = topics.scrollLeft + topics.clientWidth >= topics.scrollWidth - 1
  }
  function scrollTopics(sign) {
    topics.scrollLeft += sign * Math.max(100, topics.clientWidth * 0.8)
  }
  left.onclick = () => scrollTopics(-1)
  right.onclick = () => scrollTopics(1)
  topics.addEventListener('scroll', topicArrows, { passive: true })
  function reveal(container, item) {
    if (container.clientWidth === 0) return
    const a = container.getBoundingClientRect()
    const b = item.getBoundingClientRect()
    const edge = container === topics ? 16 : 3
    if (b.right > a.right - edge || b.left < a.left + edge)
      container.scrollLeft += b.left - a.left + (b.width - a.width) / 2
  }
  function show(id, focus = false) {
    const current = visible.find((o) => o.id === id) ?? visible[0]
    const { file, title, description, chapter, source, width, height, lang } = current
    selected = current.id
    const index = visible.indexOf(current)
    by('section').textContent = sections[chapter]
    by('title').textContent = title
    by('caption').textContent = description
    by('source').textContent = source
    by('spec').textContent = width + ' × ' + height + ' · ' + lang + ' · PNG'
    by('number').textContent = pad(index + 1) + ' / ' + pad(visible.length)
    by('open').href = by('original').href = file
    by('photo').alt = title + ' — ' + description
    by('photo').src = file
    by('photo').width = width
    by('photo').height = height
    for (const host of [rail, wall]) {
      host.querySelector('[aria-current]')?.removeAttribute('aria-current')
      const button = host.children[index]
      if (button) button.setAttribute('aria-current', 'true')
    }
    const hash = '#' + topic + '/' + selected
    if (location.hash !== hash) history.replaceState(null, '', hash)
    if (!grid) {
      const thumbnail = rail.children[index]
      reveal(rail, thumbnail)
      if (focus) by('open').focus({ preventScroll: true })
      else if (rail.contains(document.activeElement)) thumbnail.focus({ preventScroll: true })
    }
  }
  function build(host, withTitle) {
    host.replaceChildren(
      ...visible.map((row, i) => {
        const b = document.createElement('button')
        b.type = 'button'
        b.setAttribute('aria-label', i + 1 + '. ' + row.title)
        const image = document.createElement('img')
        image.loading = 'lazy'
        image.decoding = 'async'
        image.alt = ''
        image.src = row.file
        b.append(image)
        if (withTitle) {
          const caption = document.createElement('span')
          caption.textContent = row.title
          b.append(caption)
        }
        b.addEventListener('click', () => {
          if (grid) {
            toggle(false)
            show(row.id, true)
            window.scrollTo(0, 0)
          } else show(row.id)
        })
        return b
      }),
    )
  }
  function filter(key, id) {
    topic = Object.hasOwn(groups, key) ? key : 'all'
    visible = photos.filter((o) => topic === 'all' || o.chapter === topic)
    for (const b of topics.children) {
      const on = b.value === topic
      b.setAttribute('aria-pressed', String(on))
      if (on) reveal(topics, b)
    }
    build(rail, false)
    if (grid) build(wall, true)
    else wall.replaceChildren()
    show(id)
  }
  function move(delta) {
    const i = visible.findIndex((o) => o.id === selected)
    const next = (i + visible.length + delta) % visible.length
    show(visible[next].id)
  }
  function toggle(value) {
    grid = value
    by('album').hidden = grid
    wall.hidden = !grid
    mode.setAttribute('aria-pressed', String(grid))
    mode.querySelector('span').textContent = grid ? 'Кадр' : 'Сетка'
    if (grid) build(wall, true)
    show(selected)
  }
  for (const [key, title] of Object.entries(groups)) {
    const b = document.createElement('button')
    b.type = 'button'
    b.value = key
    b.textContent = title
    b.onclick = () => filter(key)
    topics.append(b)
  }
  by('prev').onclick = () => move(-1)
  by('next').onclick = () => move(1)
  mode.onclick = () => toggle(!grid)
  window.addEventListener('keydown', (e) => {
    if (film.open || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (grid) {
      if (e.key === 'Escape') {
        toggle(false)
        mode.focus()
      }
      return
    }
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    if (e.key === 'Home') show(visible[0].id)
    else if (e.key === 'End') show(visible.at(-1).id)
    else move(e.key === 'ArrowRight' ? 1 : -1)
  })
  let touch,
    dragged = false
  const mat = by('open')
  mat.addEventListener('pointerdown', (e) => {
    dragged = false
    if (e.isPrimary && e.pointerType !== 'mouse') {
      touch = { x: e.clientX, y: e.clientY, id: e.pointerId }
      mat.setPointerCapture(e.pointerId)
    }
  })
  mat.addEventListener('pointerup', (e) => {
    if (e.pointerId !== touch?.id) return
    const dx = e.clientX - touch.x,
      dy = e.clientY - touch.y
    touch = undefined
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      dragged = true
      move(dx > 0 ? -1 : 1)
    }
  })
  mat.addEventListener('pointercancel', () => {
    touch = undefined
  })
  mat.addEventListener('click', (e) => {
    if (dragged && e.detail) e.preventDefault()
    dragged = false
  })
  window.addEventListener('hashchange', () => filter(...historyKey()))
  window.addEventListener('resize', () => {
    topicArrows()
    reveal(topics, topics.querySelector('[aria-pressed="true"]'))
    if (!grid) reveal(rail, rail.querySelector('[aria-current]'))
  })
  filter(...historyKey())
  function fitTopics() {
    topicArrows()
    reveal(topics, topics.querySelector('[aria-pressed="true"]'))
    topicArrows()
  }
  fitTopics()
  document.fonts.ready.then(fitTopics)
})()
