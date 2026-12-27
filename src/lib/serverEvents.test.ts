import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServerEvents } from './serverEvents.ts'

class Stream extends EventTarget {
  closed = false
  close() { this.closed = true }
  say(type: string, data: unknown) { this.dispatchEvent(new MessageEvent(type, { data: JSON.stringify(data) })) }
}

function setup() {
  const streams: Stream[] = []
  const listen = createServerEvents(() => { const s = new Stream(); streams.push(s); return s })
  return { listen, streams }
}

test('everything on a page shares one stream', () => {
  const { listen, streams } = setup()
  const heard: unknown[] = []
  listen({ alarm: d => heard.push(['alarm', d]) })
  listen({ settings: d => heard.push(['settings', d]), open: () => heard.push('open') })
  assert.equal(streams.length, 1)
  streams[0].dispatchEvent(new Event('open'))
  streams[0].say('alarm', { id: 'a' }); streams[0].say('settings', { version: 1 })
  assert.deepEqual(heard, ['open', ['alarm', { id: 'a' }], ['settings', { version: 1 }]])
})

test('it closes with the last listener, and opens again for the next', () => {
  const { listen, streams } = setup()
  const heard: unknown[] = []
  const stopFirst = listen({ alarm: d => heard.push(d) })
  const stopSecond = listen({ alarm: () => {} })
  stopFirst(); streams[0].say('alarm', 1)
  assert.deepEqual(heard, []); assert.ok(!streams[0].closed)
  stopSecond(); assert.ok(streams[0].closed)
  listen({}); assert.equal(streams.length, 2)
})
