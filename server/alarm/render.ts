/**
 * Composes one day's alarm into <folder>/<name>-start.wav and -loop.wav, and
 * -open.wav: the start before its rise, for the voice to be mixed into.
 * Its own process, so seconds of arithmetic never hold up the server.
 *
 *   npx tsx server/alarm/render.ts <folder> '{"date":"2026-12-30","sky":"sunny","temperature":4}' [name]
 */
import { mkdirSync, renameSync, writeFileSync } from 'fs'
import path from 'path'
import { RISE_DARK_S, RISE_FROM_DB, RISE_S } from '../../src/config/alarmSound.ts'
import { perform, plan, type Day } from './compose.ts'
import { render, riseFrom, wav } from './synth.ts'

const [folder, json, name] = process.argv.slice(2)
const day = JSON.parse(json) as Day
const piece = plan(day)

const start = render(perform(piece, true))
const open = start.map(channel => channel.slice()) as typeof start
riseFrom(start, RISE_FROM_DB, day.dark ? RISE_DARK_S : RISE_S)
const loop = render(perform(piece, false))

mkdirSync(folder, { recursive: true })
for (const [part, sound] of [['open', open], ['loop', loop], ['start', start]] as const) {
  // Renamed into place, so a half-written file is never one that plays.
  const file = path.join(folder, `${name ?? day.date}-${part}.wav`)
  writeFileSync(`${file}.part`, wav(sound))
  renameSync(`${file}.part`, file)
}
