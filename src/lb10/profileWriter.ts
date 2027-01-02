// Checkpoints are synchronous, including the last one on pagehide. Acquire
// the turn *before* opening the journal and hold it while the page can write.
// The channel only asks the current owner to leave. It never grants access
// and carries no profile data. Web Locks provide the actual exclusion.
export const writerKey = 'little-bloom:17:writer'
const timestamp = () => performance.timeOrigin + performance.now()
type Handover = () => void | boolean
export interface ProfileWriter {
  readonly writable: boolean
  onRequest: (pause: Handover, canPause?: () => boolean) => void
  retry: () => void
  close: () => void
}

type Coordination = {
  locks: Pick<LockManager, 'request'>
  key: string
  channel?: BroadcastChannel
  visible: () => boolean
}
function coordination(): Coordination | undefined {
  try {
    if (!navigator.locks?.request) return
    // File builds can have independent storage for each path.
    const key = writerKey + (location.protocol === 'file:' ? ':' + location.pathname : '')
    const features: Coordination = { key, locks: navigator.locks, visible: () => !document.hidden }
    try {
      features.channel = new BroadcastChannel(key)
    } catch {
      // Without a channel another tab can still open on the saved copy,
      // but cannot request an immediate handover.
    }
    return features
  } catch {
    // Embedded and non-secure contexts can restrict access to Web Locks.
  }
}

// Undefined denotes a browser without locking. The journal's pair comparison
// and storage events remain active there. A busy lock must never fall back.
export async function acquireWriter(
  waitMs: number,
  features = coordination(),
  cancel?: AbortSignal,
): Promise<ProfileWriter | undefined> {
  if (!features) return
  const { locks, key, channel, visible } = features
  return new Promise<ProfileWriter | undefined>((resolve) => {
    const signal = new AbortController()
    const deadline = timestamp() + waitMs
    let owner = false,
      closed = false,
      requested = false,
      busy = false
    // The tag matches a reply to the latest question. No private information
    // is exchanged, and only the browser lock can give the next page a turn.
    let tag = ''
    let pause: Handover | undefined
    let canPause = () => true
    let release: (() => void) | undefined

    function close() {
      if (closed) return
      closed = true
      owner = false
      clearTimeout(timer)
      cancel?.removeEventListener('abort', deny)
      channel?.close()
      signal.abort()
      release?.()
    }
    function send(data: unknown) {
      try {
        channel?.postMessage(data)
      } catch {
        // Wait for a normal page exit or the deadline, keeping exclusion.
      }
    }
    function checkRequest() {
      if (!owner || !requested || !pause || !canPause()) return
      requested = false
      // The requester may have gone away while this page was asleep.
      // Ask a still-visible, waiting tab to confirm before stopping play.
      tag = timestamp() + '-' + Math.random()
      send({ probe: tag })
    }
    const turn: ProfileWriter = {
      get writable() {
        return owner
      },
      onRequest(stop, ready = () => true) {
        pause = stop
        canPause = ready
        turn.retry()
      },
      retry: checkRequest,
      close,
    }
    function grant() {
      if (closed) return
      if (busy && (!visible() || timestamp() >= deadline)) return deny()
      clearTimeout(timer)
      cancel?.removeEventListener('abort', deny)
      owner = true
      requested = busy
      const hold = new Promise<void>((end) => (release = end))
      resolve(turn)
      return hold
    }
    function deny() {
      close()
      resolve(turn)
    }
    const timer = setTimeout(deny, waitMs)
    if (cancel?.aborted) return deny()
    cancel?.addEventListener('abort', deny, { once: true })
    if (channel) {
      channel.onmessage = ({ data }) => {
        if (closed) return
        if (!owner) {
          if (busy && visible() && timestamp() < deadline && typeof data?.probe === 'string')
            send({ reply: data.probe, deadline })
          return
        }
        if (data === 'request') {
          requested = true
          checkRequest()
        } else if (
          tag &&
          data?.reply === tag &&
          Number.isFinite(data.deadline) &&
          timestamp() < data.deadline
        ) {
          tag = ''
          if (!pause || !canPause()) requested = true
          // A failed final checkpoint leaves the only live copy here.
          else if (pause() !== false) close()
        }
      }
    }
    async function request() {
      await locks.request(key, { ifAvailable: true }, (lock) => {
        if (lock) return grant()
        busy = true
      })
      if (closed || !busy) return
      if (!visible()) return deny()
      const next = locks.request(key, { signal: signal.signal }, grant)
      send('request')
      await next
    }
    request().catch(() => {
      if (closed) return
      if (owner) {
        close()
        pause?.()
        return
      }
      close()
      resolve(busy ? turn : undefined)
    })
  })
}
