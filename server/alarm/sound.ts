/**
 * What the alarm plays: the day's own piece, made ahead of time, or the bundled
 * one if that is missing. It repeats until someone answers. Ringing never
 * waits: by then everything is a file on disk. The voice is a second version of
 * the start, used only if it was ready in time.
 */
import { spawn, spawnSync, type ChildProcess } from 'child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import {
  ALARM_VOLUME, COMPOSE_ATTEMPTS, COMPOSE_LEAD_MS, COMPOSE_TIMEOUT_MS, RISE_DARK_S, RISE_S,
} from '../../src/config/alarmSound.ts'
import { VOICE_ATTEMPTS, VOICE_FRESH_MS } from '../../src/config/voice.ts'
import { mixOpening, readWav } from '../voice/opening.ts'
import type { Say } from '../voice/say.ts'
import type { Day } from './compose.ts'
import { localDate } from './day.ts'
import { wav } from './synth.ts'

/** Plays start once, then loop over and over. */
interface Sound { start: string; loop: string }

const RETRY_MS = 2000
/** Marks our players, so one that outlived its server can be found and stopped. */
const PLAYER_MARK = '--title=piclock-alarm'
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')

export interface AlarmSoundDeps {
  /** Where the day's piece is kept. */
  cache: string
  /** Where the bundled sounds are. */
  sounds: string
  /** ALARM_SOUND: a file to play instead of composing. */
  override?: string
  volume?: number
  setVolume: (percent: number) => void
  readDay: (at: Date) => Promise<Day>
  compose?: (folder: string, day: Day) => Promise<void>
  /** Makes the clip of the voice. Without it the alarm is music alone. */
  say?: Say
  play?: (args: string[]) => ChildProcess
  now?: () => Date
}

/** ALARM_VOLUME as a percent; the default if it is missing or makes no sense. */
export function parseVolume(text: string | undefined): number {
  const n = Number(text)
  return text?.trim() && n > 0 && n <= 100 ? n : ALARM_VOLUME
}

/** In its own low-priority process: the maths takes a while and must not hold up the server. */
function composeApart(folder: string, day: Day): Promise<void> {
  return new Promise((resolve, reject) => {
    const args = ['-n', '10', process.execPath, '--import', 'tsx', 'server/alarm/render.ts', folder, JSON.stringify(day)]
    const proc = spawn('nice', args, { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'], timeout: COMPOSE_TIMEOUT_MS })
    proc.on('error', reject)
    proc.on('close', code => (code === 0 ? resolve() : reject(new Error(`composer stopped (${code})`))))
  })
}

const playWithMpv = (args: string[]) => spawn('mpv', args, { stdio: ['ignore', 'pipe', 'pipe'] })

/** A server that died mid-alarm leaves its player going, with nothing left to stop it. */
export function stopStrayPlayers() {
  spawnSync('pkill', ['-f', '--', PLAYER_MARK], { timeout: 2000 })
}

export function createAlarmSound(deps: AlarmSoundDeps) {
  const { compose = composeApart, play = playWithMpv, now = () => new Date() } = deps
  const volume = deps.volume ?? ALARM_VOLUME
  const pair = (folder: string, name: string, ext: string): Sound => ({
    start: path.join(folder, `${name}-start.${ext}`), loop: path.join(folder, `${name}-loop.${ext}`),
  })
  const own = () => (deps.override && existsSync(deps.override) ? deps.override : null)
  const present = (s: Sound) => existsSync(s.start) && existsSync(s.loop)
  const bundled = pair(deps.sounds, 'morning', 'mp3')
  const voicedStart = (date: string) => path.join(deps.cache, `${date}-voiced.wav`)

  let player: ChildProcess | null = null
  let retry: ReturnType<typeof setTimeout> | undefined
  let preparing = false
  const attempts = new Map<string, number>()
  // Which alarm the voiced start was made for. Only in memory: after a restart the time in it may be wrong.
  let voicedFor: number | null = null
  let voiceTries = { at: 0, count: 0 }

  function silence() {
    clearTimeout(retry)
    const proc = player
    player = null
    proc?.kill()
  }

  /** Plays the first sound; if its player stops by itself, moves on to the next. The last repeats. */
  function playFrom(queue: Sound[]) {
    silence()
    const [sound, ...rest] = queue
    deps.setVolume(volume)
    // The loop has an end, so that no player goes on for ever by itself.
    const proc = play([PLAYER_MARK, '--no-video', '--msg-level=all=error', sound.start, '--{', '--loop-file=500', sound.loop, '--}'])
    player = proc
    let over = false
    const next = () => {
      if (over || player !== proc) return
      over = true
      retry = setTimeout(playFrom, RETRY_MS, rest.length ? rest : queue)
    }
    for (const out of [proc.stdout, proc.stderr]) out?.on('data', (d: Buffer) => console.error('mpv:', d.toString().trim()))
    proc.on('error', e => { console.error('mpv failed to start:', e.message); next() })
    proc.on('close', next)
  }

  async function prepareMusic(next: Date) {
    const date = localDate(next)
    const tried = attempts.get(date) ?? 0
    if (tried >= COMPOSE_ATTEMPTS || present(pair(deps.cache, date, 'wav'))) return
    attempts.set(date, tried + 1)
    try {
      mkdirSync(deps.cache, { recursive: true })
      for (const file of readdirSync(deps.cache)) {
        if (!file.startsWith(date)) rmSync(path.join(deps.cache, file), { force: true })
      }
      const day = await deps.readDay(next)
      await compose(deps.cache, day)
      console.log('alarm composed:', JSON.stringify(day))
    } catch (e) {
      console.error('alarm not composed:', e instanceof Error ? e.message : e)
    }
  }

  async function prepareVoice(next: Date, snoozed: boolean) {
    const at = next.getTime(), date = localDate(next)
    if (!deps.say || voicedFor === at || !present(pair(deps.cache, date, 'wav'))) return
    if (voiceTries.at !== at) voiceTries = { at, count: 0 }
    if (voiceTries.count >= VOICE_ATTEMPTS) return
    voiceTries.count++
    voicedFor = null
    try {
      const said = await deps.say(next, snoozed)
      if (!said) return
      const open = readWav(readFileSync(path.join(deps.cache, `${date}-open.wav`)))
      const mixed = mixOpening(open, readWav(readFileSync(said.clip)), said.dark ? RISE_DARK_S : RISE_S)
      const file = voicedStart(date)
      writeFileSync(`${file}.part`, wav(mixed))
      renameSync(`${file}.part`, file)
      voicedFor = at
    } catch (e) {
      console.error('alarm voice not added:', e instanceof Error ? e.message : e)
    }
  }

  return {
    ring() {
      const queue: Sound[] = []
      const file = own()
      if (file) queue.push({ start: file, loop: file })
      else {
        if (deps.override) console.error(`Alarm sound not found, playing the day's piece: ${deps.override}`)
        const today = pair(deps.cache, localDate(now()), 'wav')
        if (present(today)) {
          const late = voicedFor === null ? Infinity : now().getTime() - voicedFor
          const voiced = voicedStart(localDate(now()))
          if (late >= 0 && late <= VOICE_FRESH_MS && existsSync(voiced)) queue.push({ start: voiced, loop: today.loop })
          queue.push(today)
        }
      }
      playFrom([...queue, bundled])
    },

    stop: silence,

    /**
     * Call often, with when it next rings and whether that is the end of a snooze:
     * composes the day's piece once it is close, then adds the voice.
     */
    async prepare(next: Date | null, snoozed = false): Promise<void> {
      if (!next || preparing || own() || next.getTime() - now().getTime() > COMPOSE_LEAD_MS) return
      preparing = true
      try {
        await prepareMusic(next)
        await prepareVoice(next, snoozed)
      } finally {
        preparing = false
      }
    },
  }
}
