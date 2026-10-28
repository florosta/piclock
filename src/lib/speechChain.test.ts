import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contextOutcome, createSpeechChain } from './speechChain.ts'
import { HIGH_PASS_HZ, HIGH_PASS_Q_DB, LEVELLER, LIMITER, MAKEUP_GAIN } from '../config/audio.ts'

// A stand-in AudioContext: just enough of each node to record what the chain
// sets and wires, with no browser behind it.
interface StubNode {
  kind: string
  [param: string]: unknown
}

function stubContext() {
  const connects: [StubNode, StubNode][] = []
  const live = new Set<string>()
  const ids = new Map<StubNode, number>()
  const key = (from: StubNode, to: StubNode) => `${ids.get(from)}>${ids.get(to)}`

  function node(kind: string, params: string[], extra: Record<string, unknown> = {}): StubNode {
    const n: StubNode = { kind, ...extra }
    ids.set(n, ids.size)
    for (const p of params) n[p] = { value: 0 }
    n.connect = (to: StubNode) => {
      assert.ok(!live.has(key(n, to)), `${n.kind} connected to ${to.kind} twice`)
      connects.push([n, to])
      live.add(key(n, to))
      return to
    }
    n.disconnect = (to: StubNode) => {
      assert.ok(live.delete(key(n, to)), `${n.kind} disconnected from ${to.kind} while not connected`)
    }
    return n
  }

  const ctx = {
    createBiquadFilter: () => node('biquad', ['frequency', 'Q', 'gain'], { type: 'lowpass' }),
    createDynamicsCompressor: () => node('compressor', ['threshold', 'knee', 'ratio', 'attack', 'release']),
    createGain: () => node('gain', ['gain'], {}),
  }
  const source = node('source', [])
  const isLive = (from: unknown, to: unknown) => live.has(key(from as StubNode, to as StubNode))
  const liveFrom = (from: unknown) => [...ids.keys()].filter(to => isLive(from, to))
  return { ctx: ctx as unknown as AudioContext, source: source as unknown as AudioNode, connects, isLive, liveFrom }
}

const value = (n: unknown, param: string) => ((n as Record<string, { value: number }>)[param]).value

// Follows the single live connection out of each node from the source onward.
function path(stub: ReturnType<typeof stubContext>): unknown[] {
  const nodes: unknown[] = [stub.source]
  for (;;) {
    const next = stub.liveFrom(nodes[nodes.length - 1])
    if (next.length === 0) return nodes
    assert.equal(next.length, 1, 'a node in the chain feeds more than one node')
    nodes.push(next[0])
  }
}

test('createSpeechChain wires source -> high-pass -> leveller -> makeup -> limiter -> output', () => {
  const stub = stubContext()
  const chain = createSpeechChain(stub.ctx, stub.source)
  const nodes = path(stub) as StubNode[]
  assert.deepEqual(nodes.map(n => n.kind), ['source', 'biquad', 'compressor', 'gain', 'compressor', 'gain'])
  assert.equal(nodes[1], chain.input)
  assert.equal(nodes[5], chain.output)
})

test('createSpeechChain sets every parameter from config/audio', () => {
  const stub = stubContext()
  createSpeechChain(stub.ctx, stub.source)
  const [, highPass, leveller, makeup, limiter, output] = path(stub) as StubNode[]
  assert.equal(highPass.type, 'highpass')
  assert.equal(value(highPass, 'frequency'), HIGH_PASS_HZ)
  assert.equal(value(highPass, 'Q'), HIGH_PASS_Q_DB)
  for (const [node, settings] of [[leveller, LEVELLER], [limiter, LIMITER]] as const) {
    assert.equal(value(node, 'threshold'), settings.thresholdDb)
    assert.equal(value(node, 'knee'), settings.kneeDb)
    assert.equal(value(node, 'ratio'), settings.ratio)
    assert.equal(value(node, 'attack'), settings.attackS)
    assert.equal(value(node, 'release'), settings.releaseS)
  }
  assert.equal(value(makeup, 'gain'), MAKEUP_GAIN)
  // The output is a plain junction: the stub starts params at 0, and the chain
  // leaves this one at the browser's default of unity.
  assert.equal(value(output, 'gain'), 0)
})

test('createSpeechChain leaves the output for the caller to connect', () => {
  const stub = stubContext()
  const chain = createSpeechChain(stub.ctx, stub.source)
  assert.deepEqual(stub.liveFrom(chain.output), [])
})

test('setEnabled(false) connects the source straight to the output', () => {
  const stub = stubContext()
  const chain = createSpeechChain(stub.ctx, stub.source)
  chain.setEnabled(false)
  assert.deepEqual(stub.liveFrom(stub.source), [chain.output])
  assert.equal(stub.isLive(stub.source, chain.input), false)
})

test('setEnabled(true) after a bypass restores the chain', () => {
  const stub = stubContext()
  const chain = createSpeechChain(stub.ctx, stub.source)
  chain.setEnabled(false)
  chain.setEnabled(true)
  const nodes = path(stub) as StubNode[]
  assert.deepEqual(nodes.map(n => n.kind), ['source', 'biquad', 'compressor', 'gain', 'compressor', 'gain'])
  assert.equal(stub.isLive(stub.source, chain.output), false)
})

test('no node is connected twice to the same node, however often it is toggled', () => {
  const stub = stubContext()
  const chain = createSpeechChain(stub.ctx, stub.source)
  chain.setEnabled(true)
  chain.setEnabled(false)
  chain.setEnabled(false)
  chain.setEnabled(true)
  chain.setEnabled(true)
  // The processing nodes are wired once, at creation.
  const inner = stub.connects.filter(([from]) => from !== stub.source)
  assert.equal(inner.length, 4)
  // The source is connected again only after it was disconnected: one per change.
  const fromSource = stub.connects.filter(([from]) => from === stub.source)
  assert.deepEqual(fromSource.map(([, to]) => to), [chain.input, chain.output, chain.input])
})

test('contextOutcome: before the wrap, only a running context is wrapped', () => {
  assert.equal(contextOutcome('running', false), 'wrap')
  assert.equal(contextOutcome('suspended', false), 'abandon')
  assert.equal(contextOutcome('closed', false), 'abandon')
})

test('contextOutcome: after the wrap, anything but running is unrecoverable', () => {
  assert.equal(contextOutcome('running', true), 'ok')
  assert.equal(contextOutcome('suspended', true), 'unrecoverable')
  assert.equal(contextOutcome('closed', true), 'unrecoverable')
})
