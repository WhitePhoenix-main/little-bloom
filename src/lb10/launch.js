// Inlined before the entry and its stylesheet. Keep this script readable by
// older browsers even when they cannot parse the game module or splash art.
;(function () {
  var root = document.documentElement
  var pending = 'data-launch-pending'
  root.setAttribute(pending, '')
  function stop(reason) {
    if (!root.hasAttribute(pending)) return
    root.removeAttribute(pending)
    root.setAttribute('data-launch-error', reason)
    // A late module failure can leave the splash's animation loop running.
    var picture = document.querySelector('#loading picture img')
    if (picture) picture.onload = null
    var layers = document.querySelectorAll('#loading canvas')
    for (var i = 0; i < layers.length; i++) layers[i].parentNode.removeChild(layers[i])
  }
  try {
    var canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    if (
      typeof Object.hasOwn !== 'function' ||
      typeof window.structuredClone !== 'function' ||
      typeof Array.prototype.at !== 'function' ||
      typeof String.prototype.at !== 'function' ||
      typeof window.AbortController !== 'function' ||
      typeof window.ResizeObserver !== 'function' ||
      typeof window.matchMedia !== 'function' ||
      typeof window.matchMedia('(orientation: portrait)').addEventListener !== 'function' ||
      !document.fonts ||
      !document.fonts.ready ||
      typeof window.Path2D !== 'function' ||
      typeof window.Path2D.prototype.roundRect !== 'function' ||
      typeof Element.prototype.animate !== 'function' ||
      typeof document.createElement('dialog').showModal !== 'function' ||
      !canvas.getContext('2d')
    )
      stop('browser')
  } catch (error) {
    stop('browser')
  }
  // An optional SDK, image, font or icon failing must not block launch.
  function inspect(event) {
    var node = event.target
    if (!node || !node.tagName) return
    var file = node.getAttribute('src') || node.getAttribute('href') || ''
    if (file.indexOf('./assets/') !== 0 && !/\/src\/lb10\/main\.ts(?:\?|$)/.test(file)) return
    if (
      (node.tagName === 'SCRIPT' && node.type === 'module') ||
      (node.tagName === 'LINK' && node.rel === 'stylesheet')
    )
      stop('files')
  }
  window.addEventListener('error', inspect, true)
  document.addEventListener('DOMContentLoaded', function () {
    window.removeEventListener('error', inspect, true)
    // Deferred modules start before DOMContentLoaded. A missing dependency,
    // empty 200 response or stylesheet without our marker leaves this pending.
    stop('files')
  })
})()
