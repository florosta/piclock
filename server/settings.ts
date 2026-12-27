import { existsSync, readFileSync } from 'fs'
import path from 'path'
import { DEFAULT_SETTINGS } from '../src/config/settings.ts'
import type { SavedSettings, Settings } from '../src/config/settings.ts'
import { readSaved } from '../src/lib/settings.ts'
import { errorText } from './errorText.ts'
import { writeJson } from './jsonFile.ts'

/**
 * Everything chosen in Settings, in settings.json. Read once, at startup: the alarm
 * asks for its volume as it rings, and must not wait on the disk.
 */
export function createSettings(dir: string) {
  const file = path.join(dir, 'settings.json')

  function load(): Partial<Settings> {
    if (!existsSync(file)) return {}
    try {
      return readSaved(JSON.parse(readFileSync(file, 'utf8')))
    } catch (e) {
      console.error('settings.json could not be read:', errorText(e))
      return {}
    }
  }

  // Only what was changed, so a new default still reaches everything else.
  let chosen = load()
  let version = 0
  const get = (): Settings => ({ ...DEFAULT_SETTINGS, ...chosen })
  const saved = (): SavedSettings => ({ version, settings: get() })

  return {
    get,
    /** For pages, which use the version to tell an old answer from a new one. */
    saved,
    /** Throws if the write fails, and nothing changes: the page must hear that it was not saved. */
    update(change: Partial<Settings>): SavedSettings {
      const next = { ...chosen, ...change }
      writeJson(file, next)
      chosen = next
      version++
      return saved()
    },
  }
}
