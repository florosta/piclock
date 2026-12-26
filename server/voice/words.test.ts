import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CONDITIONS, clockTime, daySentence, morningLine, number, snoozeLine, temperatureSentence, type Hour } from './words.ts'

// 2027-01-05 is a Tuesday.
const at = (h: number, m = 0) => new Date(2027, 0, 5, h, m)
/** One entry per hour from `from`: "rainy*3 cloudy*12". */
const hours = (from: number, text: string, over: Partial<Hour> = {}): Hour[] =>
  text.split(' ').flatMap(part => {
    const [condition, n = '1'] = part.split('*')
    return Array.from({ length: Number(n) }, () => condition)
  }).map((condition, i) => ({ at: at(from + i), condition, ...over }))
const day = (from: number, text: string) =>
  daySentence(hours(from, text).map(h => ({ hour: h.at.getHours(), sky: CONDITIONS[h.condition!] })))

test('clockTime', () => {
  const said = ([[7, 30], [7, 0], [7, 40], [7, 45], [6, 15], [7, 5], [7, 3], [7, 32], [0, 0], [12, 0], [12, 50], [23, 45]] as const)
    .map(([h, m]) => clockTime(at(h, m)))
  assert.deepEqual(said, ['half past seven', "seven o'clock", 'twenty to eight', 'quarter to eight', 'quarter past six',
    'five past seven', 'seven oh three', 'seven thirty-two', 'midnight', 'midday', 'ten to one', 'quarter to twelve'])
})

test('number', () => assert.deepEqual([-12, 0, 19, 20, 34].map(number), ['minus twelve', 'zero', 'nineteen', 'twenty', 'thirty-four']))

test('every condition has words, all day and arriving', () => {
  assert.equal(Object.keys(CONDITIONS).length, 15)
  for (const c of Object.keys(CONDITIONS)) {
    for (const text of [`${c}*15`, `cloudy*6 ${c}*9`, `${c}*6 cloudy*9`, `cloudy*5 ${c} cloudy*9`, `${c}*2 cloudy*4 ${c}*2 cloudy*7`]) {
      assert.match(day(7, text)!, /^(It'll|There'll|There's) [a-z ,']+\.$/, text)
    }
  }
})

test('dry days: the usual sky, and brightening but not clouding over', () => {
  assert.equal(day(7, 'sunny*10 clear-night*5'), "It'll be sunny all day.")
  assert.equal(day(7, 'sunny*4 cloudy*11'), "It'll be cloudy all day.")
  assert.equal(day(7, 'cloudy*7 sunny*8'), "It'll be cloudy this morning, with sunshine from about two.")
  assert.equal(day(7, 'fog*3 sunny*12'), "It'll be foggy first thing, with sunshine from about ten.")
  assert.equal(day(13, 'cloudy*9'), "It'll be cloudy for the rest of the day.")
})

test('wet beats dry: starting, stopping, passing through', () => {
  assert.equal(day(7, 'sunny*7 rainy*8'), "It'll be dry this morning, with rain from about two.")
  assert.equal(day(7, 'cloudy*10 pouring*5'), "It'll be dry most of the day, with heavy rain from about five.")
  assert.equal(day(7, 'rainy*6 cloudy*9'), "It'll be rainy this morning, but dry from about one.")
  assert.equal(day(7, 'snowy*2 cloudy*13'), "It'll be snowy first thing, but dry from about nine.")
  assert.equal(day(7, 'rainy*10 cloudy*5'), "It'll be rainy until about five, then dry.")
  assert.equal(day(7, 'cloudy*5 rainy*3 cloudy*7'), "It'll be dry this morning, with rain between midday and three.")
  assert.equal(day(7, 'cloudy*7 rainy cloudy*7'), "It'll be mostly dry, with a bit of rain around two.")
  assert.equal(day(7, 'rainy*15'), "It'll be rainy all day.")
})

test('on and off: one dry hour does not count as a gap, more do', () => {
  assert.equal(day(7, 'cloudy*7 rainy*2 cloudy rainy*5'), "It'll be dry this morning, with rain from about two.")
  assert.equal(day(7, 'rainy cloudy*4 rainy*2 cloudy*8'), "There'll be showers on and off.")
})

test('a storm in the rain is what gets named', () => {
  assert.equal(day(7, 'cloudy*7 rainy*5 lightning-rainy rainy*2'), "It'll be dry this morning, with thunderstorms from about two.")
})

test('temperatureSentence', () => {
  assert.equal(temperatureSentence(4.2, [4, 9.1]), "It's four degrees now, and it'll get up to nine.")
  assert.equal(temperatureSentence(9, [8, 11]), "It's nine degrees, and it'll stay about there.")
  assert.equal(temperatureSentence(9, [9, 2]), "It's nine degrees now, and it'll get colder.")
  assert.equal(temperatureSentence(-1, []), "It's minus one degree.")
  assert.equal(temperatureSentence(-0.3, []), "It's zero degrees.")
  assert.equal(temperatureSentence(undefined, [4]), null)
})

test('morningLine: only the hours from the alarm until ten at night', () => {
  const forecast = [...hours(3, 'rainy*4'), ...hours(7, 'cloudy*7 rainy*8 snowy*2')]
  assert.equal(morningLine({ at: at(7, 30), temperature: 4, hours: forecast }),
    "It's half past seven on Tuesday. It'll be dry this morning, with rain from about two. It's four degrees.")
})

test('morningLine: wind and ice only when they matter', () => {
  const line = (over: Partial<Hour>) => morningLine({ at: at(7, 30), hours: hours(7, 'cloudy*15', over) })
  assert.match(line({ windKmh: 45 }), /cloudy all day\. And it'll be windy\.$/)
  assert.match(line({ temperature: -1, humidity: 90 }), /It might be icy first thing\.$/)
  assert.doesNotMatch(line({ temperature: -1, humidity: 60, windKmh: 20 }), /icy|windy/)
})

test('morningLine: nothing from HA, or a word it has never used', () => {
  assert.equal(morningLine({ at: at(7, 30) }), "It's half past seven on Tuesday.")
  assert.equal(morningLine({ at: at(7, 30), temperature: 4, hours: hours(7, 'frogs*15') }), "It's half past seven on Tuesday. It's four degrees.")
})

test('snoozeLine', () => assert.equal(snoozeLine(at(7, 39)), "It's seven thirty-nine now."))
