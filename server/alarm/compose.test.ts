import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CHORDS, perform, plan, type Plan, type Song } from './compose.ts'

const DAYS = 400
const dates = Array.from({ length: DAYS }, (_, i) => new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10))
const plans = dates.map(date => plan({ date, sky: 'cloudy', temperature: 10 }))
const songs = plans.filter((p): p is Song => p.kind === 'song')
const steps = (p: Song) => p.tune.flat().map(([step]) => step)
const leaps = (p: Song) => steps(p).slice(1).map((s, i) => Math.abs(s - steps(p)[i]))

test('the same day is always the same piece', () => {
  const day = { date: '2026-12-30', sky: 'snowy', temperature: -1 }
  assert.deepEqual(plan(day), plan(day))
  assert.deepEqual(perform(plan(day), true), perform(plan(day), true))
})

test('every tune is singable: no big leaps, in range, ends at home', () => {
  assert.ok(songs.length > DAYS / 2)
  for (const p of songs) {
    assert.ok(Math.max(...leaps(p)) <= 4)
    assert.ok(Math.min(...steps(p)) >= -3 && Math.max(...steps(p)) <= 7)
    assert.ok([0, 7].includes(p.tune[7][0][0]))
  }
})

test('every bar opens on its chord, and the last chord is home', () => {
  for (const p of songs) {
    p.chords.forEach((chord, i) => assert.ok(CHORDS[chord].includes((p.tune[i][0][0] + 7) % 7)))
    assert.equal(p.chords[7], 'I')
  }
})

test('no key, beat or tuneless day two days running', () => {
  for (let i = 1; i < DAYS; i++) {
    const [a, b] = [plans[i - 1], plans[i]] as [Plan, Plan]
    assert.notEqual(a.semitones, b.semitones, dates[i])
    assert.ok(a.kind === 'song' || b.kind === 'song', dates[i])
  }
})

test('tunes do not repeat, and days near each other share little', () => {
  const heard = songs.map(p => new Set(p.tune.flatMap((bar, i) => bar.map(n => `${i}/${n}`))))
  assert.equal(new Set(songs.map(p => JSON.stringify(p.tune))).size, songs.length)
  let total = 0, pairs = 0
  heard.forEach((a, i) => heard.slice(i + 1, i + 8).forEach(b => {
    const both = [...a].filter(n => b.has(n)).length
    total += both / (a.size + b.size - both)
    pairs++
  }))
  assert.ok(total / pairs < 0.15, `${total / pairs}`)
})

test('the weather and an unknown sky change the playing, never break it', () => {
  const at = (sky?: string) => perform(plan({ date: '2026-12-28', sky }), true).strikes.length
  assert.ok(at('sunny') > at('fog'))
  assert.ok(at('unavailable') > 0 && at() > 0)
})

test('the intro has every layer in within 15 seconds; the repeat has them from the start', () => {
  for (const p of songs.slice(0, 60)) {
    assert.ok(4 * p.barSeconds * p.pace <= 15)
    const first = (intro: boolean) => perform(p, intro).strikes.filter(s => s.at < 0.3).length
    assert.ok(first(false) >= 2 && first(true) === 1)
  }
})

test('notes stay where a small speaker can play them', () => {
  const warm = dates.slice(0, 100).map(date => plan({ date, sky: 'sunny', temperature: 30 }))
  for (const p of [...plans.slice(0, 100), ...warm]) for (const s of perform(p, true).strikes) {
    assert.ok(s.hz > 110 && s.hz < 1000, `${s.hz}`)
    assert.ok(s.at >= 0 && s.gain > 0)
  }
})
