import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CLOCK_FACES, findClockFace } from './clockFaces.ts'

test('findClockFace: the stored face, or Alien Block when there is none or it is gone', () => {
  assert.equal(findClockFace('modak').label, 'Modak')
  assert.equal(findClockFace(null).id, 'alien-block')
  assert.equal(findClockFace('no-longer-here').id, 'alien-block')
})

test('every face has its own id, and a font that index.css loads', () => {
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8')
  assert.equal(new Set(CLOCK_FACES.map(face => face.id)).size, CLOCK_FACES.length)
  for (const { font } of CLOCK_FACES) assert.ok(css.includes(`font-family: '${font}'`), font)
})
