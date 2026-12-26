import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { makeVoiceClip } from './clip.ts'

/** A stand-in for Piper: a shell script. `$out` is where it was told to write. */
function setup(t: TestContext, script?: string) {
  t.mock.method(console, 'error', () => {})
  const voice = mkdtempSync(path.join(tmpdir(), 'piclock-voice-'))
  t.after(() => rmSync(voice, { recursive: true, force: true }))
  mkdirSync(path.join(voice, 'venv/bin'), { recursive: true })
  if (script) writeFileSync(path.join(voice, 'venv/bin/piper'), `#!/bin/sh\nfor out; do :; done\n${script}\n`, { mode: 0o755 })
  return { voice, file: path.join(voice, 'clips/morning.wav') }
}

test('makeVoiceClip: Piper is given the words, and its file lands in place', async t => {
  const { voice, file } = setup(t, 'cat > "$out"')
  assert.equal(await makeVoiceClip("It's midday now.", file, { voice }), file)
  assert.equal(readFileSync(file, 'utf8'), "It's midday now.\n")
})

test('makeVoiceClip: a failure is null, and leaves no old or half-made clip', async t => {
  const { voice, file } = setup(t, 'echo half > "$out"; exit 1')
  mkdirSync(path.dirname(file)); writeFileSync(file, 'yesterday')
  assert.equal(await makeVoiceClip('Hello.', file, { voice }), null)
  assert.deepEqual(readdirSync(path.dirname(file)), [])
})

test('makeVoiceClip: not installed, or stuck, is null too', async t => {
  const missing = setup(t)
  assert.equal(await makeVoiceClip('Hello.', missing.file, { voice: missing.voice }), null)
  const stuck = setup(t, 'exec sleep 20')
  assert.equal(await makeVoiceClip('Hello.', stuck.file, { voice: stuck.voice, timeout: 100 }), null)
  assert.ok(!existsSync(stuck.file))
})
