import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tileRows } from './tiles.ts'

const shape = (count: number) => tileRows(Array.from({ length: count }, (_, i) => i)).map(row => row.length)

test('tileRows: at most three in a row, as even as they can be', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 10].map(shape), [
    [], [1], [2], [3], [2, 2], [3, 2], [3, 3], [3, 2, 2], [3, 3, 2], [3, 3, 2, 2],
  ])
})

test('tileRows: keeps the order', () => {
  assert.deepEqual(tileRows(['a', 'b', 'c', 'd', 'e']), [['a', 'b', 'c'], ['d', 'e']])
})
