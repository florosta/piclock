import { SAVE_DELAY_MS } from '../config/settings.ts'
import type { Settings } from '../config/settings.ts'

interface Deps {
  initial: Settings
  /** Saves a change and answers with everything as saved. Rejects if it was not. */
  send: (change: Partial<Settings>) => Promise<Settings>
  onChange: (settings: Settings) => void
}

/**
 * One page's view of the settings the server keeps. A change shows at once and is saved
 * shortly after the last one. Until then it stays on top of whatever the server says, so a
 * slider never jumps from under a finger; if it is not saved, it goes.
 */
export function createSettingsSync({ initial, send, onChange }: Deps) {
  let saved = initial
  let sending: Partial<Settings> = {}
  let unsent: Partial<Settings> = {}
  let timer: ReturnType<typeof setTimeout> | undefined
  // One send at a time, so an older one can never land last.
  let queue = Promise.resolve()

  const show = () => onChange({ ...saved, ...sending, ...unsent })

  async function sendUnsent() {
    if (Object.keys(unsent).length === 0) return
    sending = unsent
    unsent = {}
    try {
      saved = await send(sending)
    } catch (e) {
      console.error('Settings not saved', e)
    }
    sending = {}
    show()
  }

  /** Saves now. Resolves once nothing is unsaved, or could not be; never rejects. */
  function flush(): Promise<void> {
    clearTimeout(timer)
    queue = queue.then(sendUnsent)
    return queue
  }

  return {
    flush,
    change(change: Partial<Settings>) {
      unsent = { ...unsent, ...change }
      clearTimeout(timer)
      timer = setTimeout(flush, SAVE_DELAY_MS)
      show()
    },
    /** What the server has, whoever changed it. */
    receive(settings: Settings) {
      saved = settings
      show()
    },
  }
}
