import { balance } from './shop'
import { tr } from './i18n'

// Percentages represent completed startup steps, not estimated download bytes.
export function loadingScreen(instant: boolean) {
  const screen = document.getElementById('loading')!
  const bar = screen.querySelector<HTMLElement>('.loading-bar')!
  const title = screen.querySelector<HTMLElement>('.loading-title')!
  const detail = screen.querySelector<HTMLElement>('.loading-step')!
  const picture = screen.querySelector<HTMLImageElement>('picture img')!
  const texture = screen.querySelector<SVGImageElement>('.loading-texture')!
  // Share the selected WebP, including its embedded copy in the offline edition.
  function useBouquet() {
    if (picture.currentSrc) texture.setAttribute('href', picture.currentSrc)
  }
  picture.addEventListener('load', useBouquet)
  useBouquet()
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const { start, module, profile, bloomStart, petalsOpen, fillMs, maxFrameMs, holdMs, fadeMs } =
    balance.loading
  let value = start
  let target = start
  let elapsed = 0
  let last = 0
  let frame = 0
  let complete: (() => void) | undefined

  function show(percent: number) {
    if (percent <= value) return
    if (value <= module && percent > module) detail.textContent = tr('Готовим сад', 'Preparing the garden')
    if (value <= profile && percent > profile) detail.textContent = tr('Открываем лавку', 'Opening the shop')

    // Keep sub-percent motion in the artwork. Only the displayed number is rounded.
    const growth = (percent - start) / (100 - start)
    const bloom = Math.max(0, (percent - bloomStart) / (100 - bloomStart))
    // The meter slows down near 100%. Compensate so the last petal takes
    // about as long as the first, without a timer running ahead of the bar.
    const opening = 1 - Math.sqrt(Math.min(1, (100 - percent) / (100 - petalsOpen)))
    bar.style.setProperty('--loaded', percent + '%')
    bar.style.setProperty('--growth', String(growth))
    bar.style.setProperty('--bloom', String(bloom))
    bar.style.setProperty('--open', String(opening))
    if (Math.floor(value) !== Math.floor(percent))
      bar.setAttribute('aria-valuenow', String(Math.floor(percent)))
    value = percent
    if (value === 100) {
      title.textContent = tr('Готово!', 'Ready!')
      detail.textContent = ''
      complete?.()
    }
  }

  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
    document.removeEventListener('visibilitychange', paint)
  }

  // One continuous curve across all milestones. A slow frame must not skip the bloom.
  function paint() {
    if (motion.matches || document.hidden) {
      show(target)
    } else {
      const now = performance.now()
      elapsed += Math.min(now - last, maxFrameMs)
      last = now
      const t = Math.min(1, elapsed / fillMs)
      const eased = t * (1 + t * (1 - t))
      show(Math.min(target, start + (100 - start) * eased))
    }
    if (value < target) frame = requestAnimationFrame(paint)
    else stop()
  }

  // Completed work raises the limit without waiting for the meter to catch up.
  function progress(step: 'module' | 'profile' | 'models' | 'frame' | 'ready') {
    target = step === 'ready' ? 100 : balance.loading[step]
    if (instant || document.hidden || motion.matches || !fillMs) {
      stop()
      show(target)
    } else if (!frame) {
      last = performance.now()
      frame = requestAnimationFrame(paint)
      document.addEventListener('visibilitychange', paint)
    }
  }
  return {
    screen,
    progress,
    language() {
      const label = tr('Загрузка', 'Loading')
      if (bar.getAttribute('aria-label') === label) return
      title.textContent = label
      detail.textContent = tr('Запускаем игру', 'Starting the game')
      bar.setAttribute('aria-label', label)
    },
    error(message: string) {
      stop()
      picture.removeEventListener('load', useBouquet)
      const alert = document.createElement('p')
      alert.setAttribute('role', 'alert')
      alert.textContent = message
      screen.querySelector('.loading-meter')!.replaceWith(alert)
    },
    async finish() {
      if (!instant) {
        const map = document.querySelector<HTMLImageElement>('.forest-picture')
        // Rotation can cancel the old picture's decode while a new source is selected.
        await map?.decode().catch(() => {})
      }
      progress('ready')
      if (value < 100) await new Promise<void>((resolve) => (complete = resolve))
      if (!instant && !motion.matches && !document.hidden) {
        const fade = screen.animate({ opacity: [1, 0] }, { delay: holdMs, duration: fadeMs })
        const skip = () => fade.finish()
        document.addEventListener('visibilitychange', skip)
        await fade.finished
        document.removeEventListener('visibilitychange', skip)
      }
      screen.hidden = true
      picture.removeEventListener('load', useBouquet)
      // Release the temporary sprite canvases and stop redrawing them on rotation.
      picture.onload = null
      screen.querySelectorAll('canvas').forEach((layer) => layer.remove())
    },
  }
}
