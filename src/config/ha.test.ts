import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CONDITIONS } from '../../server/voice/words.ts'
import { CLOCK_ENTITIES, configFor, iconFor, isScene, sceneCall, scenesIn, shortValueFor, showInHousePanel } from './ha.ts'
import type { DiscoveredEntity } from './ha.ts'

function entity(entity_id: string, name = entity_id, extra: Partial<DiscoveredEntity> = {}): DiscoveredEntity {
  return {
    entity_id, domain: entity_id.split('.')[0], name, area: '',
    device_class: '', unit: '', state: 'off', attributes: {},
    ...extra,
  }
}

test('showInHousePanel keeps lights and plug switches, as before', () => {
  assert.equal(showInHousePanel(entity('light.lamp')), true)
  assert.equal(showInHousePanel(entity('switch.kettle', 'Kettle', { device_class: 'outlet' })), true)
  assert.equal(showInHousePanel(entity('switch.thing')), false)
  assert.equal(showInHousePanel(entity('sensor.temp')), false)
})

test('showInHousePanel lets scripts and scenes through, with no area', () => {
  assert.equal(showInHousePanel(entity('script.goodnight', 'Goodnight')), true)
  assert.equal(showInHousePanel(entity('scene.movie_night', 'Movie Night')), true)
})

test('the alarm wake-up scene is hidden from the panel', () => {
  assert.equal(showInHousePanel(entity('scene.alarm_wake_up', 'Alarm Wake Up')), false)
})

test('isScene is by domain', () => {
  assert.equal(isScene(entity('script.goodnight')), true)
  assert.equal(isScene(entity('scene.movie_night')), true)
  assert.equal(isScene(entity('light.lamp')), false)
})

test('scenesIn pins SCENE_ORDER first, then alphabetical by label', () => {
  const areas = [
    { area: 'Bedroom', entities: [entity('light.lamp', 'Lamp')] },
    { area: 'Unassigned', entities: [
      entity('scene.movie_night', 'Movie Night'),
      entity('script.all_on', 'All On'),
      entity('script.goodnight', 'Goodnight'),
      entity('scene.alarm_wake_up', 'Alarm Wake Up'),
    ] },
  ]
  assert.deepEqual(scenesIn(areas).map(e => e.entity_id), [
    'script.goodnight', 'script.all_on', 'scene.movie_night',
  ])
})

test('scenesIn finds scenes whatever area they report', () => {
  const areas = [{ area: 'Living Room', entities: [entity('scene.tv', 'TV', { area: 'Living Room' })] }]
  assert.deepEqual(scenesIn(areas).map(e => e.entity_id), ['scene.tv'])
})

test('what plugs in is drawn with a plug, a light with a bulb', () => {
  const icon = (e: DiscoveredEntity) => iconFor(configFor(e), e.state)
  assert.equal(icon(entity('switch.kettle', 'Kettle', { device_class: 'outlet' })), 'plug')
  assert.equal(icon(entity('switch.fan', 'Fan', { device_class: 'plug' })), 'plug')
  assert.equal(icon(entity('light.lamp', 'Lamp')), 'bulb')
})

test('a script or scene is drawn with the moon', () => {
  const config = configFor(entity('script.goodnight', 'Goodnight'))
  assert.equal(config.type, 'scene')
  assert.equal(iconFor(config, 'off'), 'moon')
  assert.equal(iconFor(configFor(entity('scene.movie_night', 'Movie Night')), 'unknown'), 'moon')
})

test('sceneCall runs a script or scene with turn_on', () => {
  assert.deepEqual(sceneCall(entity('script.goodnight')),
    { domain: 'script', service: 'turn_on', entity_id: 'script.goodnight' })
  assert.deepEqual(sceneCall(entity('scene.movie_night')),
    { domain: 'scene', service: 'turn_on', entity_id: 'scene.movie_night' })
})

test('sceneCall refuses anything that is not a script or scene', () => {
  assert.equal(sceneCall(entity('light.lamp')), null)
  assert.equal(sceneCall(entity('switch.kettle')), null)
})

const [weather, outside] = CLOCK_ENTITIES

test('every condition has a short word, of at most 7 letters', () => {
  for (const condition of Object.keys(CONDITIONS))
    assert.match(shortValueFor(weather, condition), /^[A-Z][a-z]{2,6}$/, condition)
})

test('the temperature is in whole degrees, and never minus zero', () => {
  assert.deepEqual(['8.4', '8.6', '-10.2', '-0.3'].map(t => shortValueFor(outside, t)), ['8°', '9°', '-10°', '0°'])
})

test('what HA cannot say is empty', () => {
  for (const config of [weather, outside])
    for (const state of ['unavailable', 'unknown', '']) assert.equal(shortValueFor(config, state), '')
})
