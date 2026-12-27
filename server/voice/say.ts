import path from 'path'
import { readDay } from '../alarm/day.ts'
import type { HA } from '../ha.ts'
import { makeVoiceClip } from './clip.ts'
import { readForecast } from './forecast.ts'
import { morningLine, snoozeLine } from './words.ts'

export interface Said { clip: string; dark?: boolean }
/** Makes the clip for an alarm at `at`. Null if there is no voice this time. */
export type Say = (at: Date, snoozed: boolean) => Promise<Said | null>

export function createSay(folder: string, ha: HA): Say {
  return async (at, snoozed) => {
    const [{ temperature, dark }, hours] = await Promise.all([readDay(at, ha), snoozed ? [] : readForecast(ha)])
    const line = snoozed ? snoozeLine(at) : morningLine({ at, temperature, hours })
    const clip = await makeVoiceClip(line, path.join(folder, 'voice.wav'))
    if (clip) console.log('alarm voice:', line)
    return clip ? { clip, dark } : null
  }
}
