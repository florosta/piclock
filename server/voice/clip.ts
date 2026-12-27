/** Words → a WAV of Alba saying them, made by Piper (see install.sh). */
import { spawn } from 'child_process'
import { mkdirSync, renameSync, rmSync } from 'fs'
import { homedir } from 'os'
import path from 'path'
import { VOICE_MODEL, VOICE_PACE, VOICE_PAUSE_S, VOICE_TIMEOUT_MS } from '../../src/config/voice.ts'
import { errorText } from '../errorText.ts'

const INSTALLED = path.join(homedir(), 'piclock-voice')

/** The file, or null if it could not be made. Never throws: the alarm rings without it. */
export async function makeVoiceClip(text: string, file: string, { voice = INSTALLED, timeout = VOICE_TIMEOUT_MS } = {}): Promise<string | null> {
  const part = `${file}.part`
  try {
    mkdirSync(path.dirname(file), { recursive: true })
    // An older clip would say the wrong time.
    rmSync(file, { force: true })
    await new Promise<void>((resolve, reject) => {
      const proc = spawn(path.join(voice, 'venv/bin/piper'), [
        '-m', path.join(voice, VOICE_MODEL),
        '--length-scale', String(VOICE_PACE), '--sentence-silence', String(VOICE_PAUSE_S), '-f', part,
      ], { stdio: ['pipe', 'ignore', 'pipe'], timeout })
      let said = ''
      proc.stderr.on('data', (d: Buffer) => { said = (said + d).slice(-500) })
      proc.stdin.on('error', () => {}) // it went away before reading; 'close' says why
      proc.on('error', reject)
      proc.on('close', code => (code === 0 ? resolve() : reject(new Error(`piper stopped (${code}) ${said.trim()}`))))
      proc.stdin.end(`${text}\n`)
    })
    // Renamed into place, so a half-written file is never one that plays.
    renameSync(part, file)
    return file
  } catch (e) {
    rmSync(part, { force: true })
    console.error('no voice this time:', errorText(e))
    return null
  }
}
