import { DEFAULT_SETTINGS, SAVE_DELAY_MS } from '../config/settings.ts'
import type { SavedSettings, Settings } from '../config/settings.ts'
import { readSaved } from './settings.ts'

interface Deps {
  initial: Settings
  /** Saves a change and answers with everything as saved. Rejects if it was not. */
  send: (change: Partial<Settings>) => Promise<SavedSettings>
  onChange: (settings: Settings) => void
}

/** What the server sends, checked: during a deploy, an older one still answers the new page. */
const checked = ({ version, settings }: SavedSettings): SavedSettings =>
  ({ version, settings: { ...DEFAULT_SETTINGS, ...readSaved(settings) } })

/**
 * One page's view of the settings the server keeps. A change shows at once and is sent at
 * once, as browsers drop much of what a closing page sends. More that follow closely, as in
 * a drag, are sent together once they stop. Until saved, a change stays on top of whatever the server says, so a
 * slider never jumps from under a finger; if it is not saved, it goes.
 */
export function createSettingsSync({ initial, send, onChange }: Deps) {
  let saved: SavedSettings = { version: -1, settings: initial }
  let sending: Partial<Settings> = {}
  let unsent: Partial<Settings> = {}
  let timer: ReturnType<typeof setTimeout> | undefined
  // One send at a time, so an older one can never land last.
  let queue = Promise.resolve()

  const show = () => onChange({ ...saved.settings, ...sending, ...unsent })

  async function sendUnsent() {
    if (Object.keys(unsent).length === 0) return
    sending = unsent
    unsent = {}
    try {
      const answer = await send(sending)
      // One held up on the way is older than what receive() has since been told.
      if (answer.version >= saved.version) saved = checked(answer)
    } catch (e) {
      console.error('Settings not saved', e)
    }
    sending = {}
    show()
  }

  /** Saves now. Resolves once nothing is unsaved, or could not be; never rejects. */
  function flush(): Promise<void> {
    clearTimeout(timer)
    timer = undefined
    queue = queue.then(sendUnsent)
    return queue
  }

  return {
    flush,
    change(change: Partial<Settings>) {
      unsent = { ...unsent, ...change }
      show()
      if (timer === undefined) void flush()
      clearTimeout(timer)
      timer = setTimeout(flush, SAVE_DELAY_MS)
    },
    /** What the server has, whoever changed it. Always believed: these arrive in order. */
    receive(latest: SavedSettings) {
      saved = checked(latest)
      show()
    },
  }
}
