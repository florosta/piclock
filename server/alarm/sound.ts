/**
 * What the alarm plays: the day's own piece, made ahead of time, then the
 * bundled one if that is missing, then the backstop. Ringing never waits: by
 * then everything is a file on disk.
 */
import { spawn, spawnSync, type ChildProcess } from 'child_process'
import { existsSync, mkdirSync, readdirSync, rmSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import {
  ALARM_VOLUME, BACKSTOP_AFTER_MS, BACKSTOP_VOLUME, COMPOSE_ATTEMPTS, COMPOSE_LEAD_MS, COMPOSE_TIMEOUT_MS,
} from '../../src/config/alarmSound.ts'
import type { Day } from './compose.ts'
import { localDate } from './day.ts'

/** Plays start once, then loop over and over. */
interface Sound { start: string; loop: string; volume: number }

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
    start: path.join(folder, `${name}-start.${ext}`), loop: path.join(folder, `${name}-loop.${ext}`), volume,
  })
  const own = () => (deps.override && existsSync(deps.override) ? deps.override : null)
  const present = (s: Sound) => existsSync(s.start) && existsSync(s.loop)
  const backstopFile = path.join(deps.sounds, 'backstop.mp3')
  const backstop: Sound = { start: backstopFile, loop: backstopFile, volume: BACKSTOP_VOLUME }

  let player: ChildProcess | null = null
  let retry: ReturnType<typeof setTimeout> | undefined
  let escalate: ReturnType<typeof setTimeout> | undefined
  let composing = false
  const attempts = new Map<string, number>()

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
    deps.setVolume(sound.volume)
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

  return {
    ring() {
      clearTimeout(escalate)
      const queue: Sound[] = []
      const file = own()
      if (file) queue.push({ start: file, loop: file, volume })
      else {
        if (deps.override) console.error(`Alarm sound not found, playing the day's piece: ${deps.override}`)
        queue.push(...[pair(deps.cache, localDate(now()), 'wav'), pair(deps.sounds, 'morning', 'mp3')].filter(present))
      }
      escalate = setTimeout(playFrom, BACKSTOP_AFTER_MS, [backstop])
      playFrom([...queue, backstop])
    },

    stop() {
      clearTimeout(escalate)
      silence()
    },

    /** Call often, with when the next alarm is: composes its piece once it is close. */
    async prepare(next: Date | null): Promise<void> {
      if (!next || composing || own() || next.getTime() - now().getTime() > COMPOSE_LEAD_MS) return
      const date = localDate(next)
      const tried = attempts.get(date) ?? 0
      if (tried >= COMPOSE_ATTEMPTS || present(pair(deps.cache, date, 'wav'))) return
      composing = true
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
      } finally {
        composing = false
      }
    },
  }
}
