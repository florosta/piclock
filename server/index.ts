import 'dotenv/config'
import express from 'express'
import path from 'path'
import { Readable } from 'stream'
import { pipeline } from 'stream/promises'
import { fileURLToPath } from 'url'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { execFile, spawn, execSync } from 'child_process'
import { ALARM_TICK_MS } from '../src/config/alarms.ts'
import { MAX_LEVEL } from '../src/config/screen.ts'
import { findNextAlarm } from '../src/lib/alarms.ts'
import { parseSettings } from '../src/lib/settings.ts'
import { readDay } from './alarm/day.ts'
import { createAlarmSound, stopStrayPlayers } from './alarm/sound.ts'
import { createAlarmClock, parseAlarmInput } from './alarms.ts'
import { createSay } from './voice/say.ts'
import { isSafeId, loadEpisodes, registerLibrary, seg } from './library.ts'
import { createSettings } from './settings.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const PORT = 3000
const ABS = `http://localhost:13378`
const TOKEN = process.env.ABS_TOKEN!
const HA_URL = process.env.HA_URL
const HA_TOKEN = process.env.HA_TOKEN
const HA_SCENE = process.env.HA_SCENE

app.use(express.json())

// ---------------------------------------------------------------------------
// SSE — server-push to browser
// ---------------------------------------------------------------------------

type SSESend = (event: string, data: unknown) => void
const sseClients = new Set<SSESend>()

function broadcast(event: string, data: unknown) {
  for (const send of sseClients) send(event, data)
}

const settings = createSettings(path.join(__dirname, '..'))

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders()

  const send: SSESend = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  }
  sseClients.add(send)
  send('settings', settings.saved())
  // Where things stand, so a page that loads or reconnects mid-alarm can stop it.
  const ringing = alarmClock.ringing()
  if (ringing) send('alarm', { alarm: ringing })
  else send('alarm-dismissed', {})
  send('snooze', { snooze: alarmClock.snoozed() })
  req.on('close', () => sseClients.delete(send))
})

// ---------------------------------------------------------------------------
// Settings — every page hears of a change, whichever one made it
// ---------------------------------------------------------------------------

app.patch('/api/settings', (req, res) => {
  const change = parseSettings(req.body)
  if (!change) return res.status(400).json({ error: 'invalid settings' })
  let saved
  try {
    saved = settings.update(change)
  } catch (e) {
    console.error('settings.json not saved:', e instanceof Error ? e.message : e)
    return res.status(500).json({ error: 'not saved' })
  }
  broadcast('settings', saved)
  res.json(saved)
})

// ---------------------------------------------------------------------------
// Alarms — the store, the schedule and what is ringing live in alarms.ts
// ---------------------------------------------------------------------------

const alarmClock = createAlarmClock({
  dir: path.join(__dirname, '..'),
  startSound: startAlarmAudio,
  stopSound: stopAlarmAudio,
  onRing: alarm => {
    broadcast('alarm', { alarm })
    activateScene()
    // Dismiss and Snooze are on the clock, which may have been left for the desktop.
    void startUnit('piclock-kiosk')
  },
  onQuiet: () => broadcast('alarm-dismissed', {}),
  onSnooze: snooze => broadcast('snooze', { snooze }),
})

app.get('/api/alarms', (_req, res) => res.json(alarmClock.list()))

app.post('/api/alarms', (req, res) => {
  const input = parseAlarmInput(req.body)
  if (!input?.time) return res.status(400).json({ error: 'time must be HH:MM' })
  res.json(alarmClock.add({ time: input.time, days: input.days ?? [], enabled: input.enabled ?? true }))
})

app.patch('/api/alarms/:id', (req, res) => {
  const input = parseAlarmInput(req.body)
  if (!input) return res.status(400).json({ error: 'invalid alarm' })
  const alarm = alarmClock.update(req.params.id, input)
  if (!alarm) return res.status(404).json({ error: 'not found' })
  res.json(alarm)
})

app.delete('/api/alarms/:id', (req, res) => {
  alarmClock.remove(req.params.id)
  res.json({ ok: true })
})

// ---------------------------------------------------------------------------
// Audio
// ---------------------------------------------------------------------------

// What the alarm plays, and making it ahead of time, live in alarm/sound.ts
const alarmCache = path.join(tmpdir(), 'piclock-alarm')
const alarmSound = createAlarmSound({
  cache: alarmCache,
  sounds: path.join(__dirname, '../sounds'),
  override: process.env.ALARM_SOUND,
  volume: () => settings.get().alarmVolume,
  setVolume: setAlarmVolume,
  readDay: at => readDay(at, { url: HA_URL, token: HA_TOKEN }),
  say: createSay(alarmCache, { url: HA_URL, token: HA_TOKEN }),
  voice: () => settings.get().alarmVoice,
})
if (process.env.ALARM_SOUND) console.log(`alarm: ALARM_SOUND is set, so nothing is composed: ${process.env.ALARM_SOUND}`)

// Bounded: these run on the way to ringing, and a stuck sound server must not stop it.
const run = (cmd: string) => execSync(cmd, { timeout: 2000 }).toString()

/** The current level, in the form restoreVolume takes; null if it cannot be read. */
function readVolume(): string | null {
  try {
    if (volumeBackend.kind === 'wpctl') {
      return run('wpctl get-volume @DEFAULT_AUDIO_SINK@').match(/Volume:\s+([\d.]+)/)?.[1] ?? null
    }
    if (volumeBackend.kind === 'amixer') {
      const { card, control } = volumeBackend
      const percent = run(`amixer -M -c ${card} get "${control}"`).match(/\[(\d+)%\]/)?.[1]
      return percent ? `${percent}%` : null
    }
  } catch {}
  return null
}

/** Percent on the volume slider's scale. */
function setAlarmVolume(percent: number) {
  try {
    if (volumeBackend.kind === 'wpctl') {
      run(`wpctl set-volume @DEFAULT_AUDIO_SINK@ ${sliderToWpctl(percent)}`)
      run('wpctl set-mute @DEFAULT_AUDIO_SINK@ 0')
    } else if (volumeBackend.kind === 'amixer') {
      const { card, control } = volumeBackend
      run(`amixer -M -c ${card} set "${control}" ${percent}% unmute`)
    }
  } catch {}
}

function restoreVolume(volume: string) {
  try {
    if (volumeBackend.kind === 'wpctl') {
      run(`wpctl set-volume @DEFAULT_AUDIO_SINK@ ${volume}`)
    } else if (volumeBackend.kind === 'amixer') {
      const { card, control } = volumeBackend
      run(`amixer -M -c ${card} set "${control}" ${volume}`)
    }
  } catch {}
}

/** Starts the alarm's sound. Returns the level to go back to: the one already held, or the current one. */
function startAlarmAudio(held: string | null): string | null {
  const volume = held ?? readVolume()
  alarmSound.ring()
  return volume
}

function stopAlarmAudio(volume: string | null) {
  alarmSound.stop()
  if (volume) restoreVolume(volume)
}

function activateScene() {
  if (!HA_URL || !HA_TOKEN || !HA_SCENE) return
  const domain = HA_SCENE.split('.')[0]
  fetch(`${HA_URL}/api/services/${domain}/turn_on`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${HA_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ entity_id: HA_SCENE }),
  }).catch(e => console.warn('HA scene call failed:', e.message))
}

// ---------------------------------------------------------------------------
// Home Assistant proxy
// ---------------------------------------------------------------------------

function haHeaders() {
  return { Authorization: `Bearer ${HA_TOKEN}`, 'Content-Type': 'application/json' }
}

interface HAState {
  entity_id: string
  state: string
  attributes: Record<string, unknown>
}

/** Domains a bedside panel can show or act on. Everything else is noise. */
const KEEP_DOMAINS = new Set([
  'light', 'switch', 'fan', 'cover', 'lock', 'input_boolean',
  'climate', 'weather', 'media_player', 'sensor', 'binary_sensor',
  // Run, not switched: Goodnight turns the house off from the bed.
  'script', 'scene',
])

/** Sensor device classes worth a tile. */
const KEEP_DEVICE_CLASSES = new Set([
  'temperature', 'humidity', 'power', 'energy', 'battery', 'illuminance',
  'pressure', 'carbon_dioxide', 'pm25', 'monetary', 'door', 'window',
  'motion', 'occupancy', 'moisture', 'problem',
])

app.get('/api/ha/states', async (req, res) => {
  if (!HA_URL || !HA_TOKEN) return res.json([])
  const ids = String(req.query.ids || '').split(',').map(s => s.trim()).filter(Boolean)
  if (ids.length === 0) return res.json([])
  const results = await Promise.all(
    ids.map(id =>
      fetch(`${HA_URL}/api/states/${id}`, { headers: haHeaders() })
        .then(r => r.json())
        .catch(() => null)
    )
  )
  res.json(results.filter(Boolean))
})

/**
 * Everything in the house, grouped by Home Assistant area.
 *
 * Areas are the awkward part: HA's REST API exposes states but not the area
 * registry, which lives behind the WebSocket API. Rather than take a WebSocket
 * dependency for one lookup, we ask HA to tell us itself — the template
 * endpoint has `area_name(entity_id)`, so one POST returns the whole mapping.
 *
 * The client decides how to draw each entity; this only decides what is worth
 * sending. An HA install has hundreds of entities — automations, update
 * checkers, diagnostics — and a bedside panel wants none of them.
 */
app.get('/api/ha/house', async (_req, res) => {
  if (!HA_URL || !HA_TOKEN) return res.json({ areas: [], configured: false })

  const template = `{% for s in states %}{{ s.entity_id }}\t{{ area_name(s.entity_id) or '' }}\t{{ s.name }}
{% endfor %}`

  const [states, areaText] = await Promise.all([
    fetch(`${HA_URL}/api/states`, { headers: haHeaders() })
      .then(r => (r.ok ? r.json() as Promise<HAState[]> : null))
      .catch(() => null),
    fetch(`${HA_URL}/api/template`, {
      method: 'POST',
      headers: haHeaders(),
      body: JSON.stringify({ template }),
    })
      .then(r => (r.ok ? r.text() : ''))
      .catch(() => ''),
  ])

  // Down, or refusing: not a house with nothing in it.
  if (!states) return res.status(502).json({ ok: false })

  // entity_id -> { area, name }. Absent if the template call failed, in which
  // case everything lands in one group rather than the endpoint failing.
  const meta = new Map<string, { area: string; name: string }>()
  for (const line of areaText.split('\n')) {
    const [id, area, name] = line.split('\t')
    if (id?.includes('.')) meta.set(id.trim(), { area: (area ?? '').trim(), name: (name ?? '').trim() })
  }

  const entities = states
    .filter(s => KEEP_DOMAINS.has(s.entity_id.split('.')[0]))
    .filter(s => s.state !== 'unavailable')
    .filter(s => {
      const domain = s.entity_id.split('.')[0]
      if (domain !== 'sensor' && domain !== 'binary_sensor') return true
      // Sensors are where the noise lives: keep the ones we can render as a
      // number with a unit, or that carry a device_class we have a mark for.
      const dc = String(s.attributes?.device_class ?? '')
      return KEEP_DEVICE_CLASSES.has(dc) || (domain === 'sensor' && !!s.attributes?.unit_of_measurement)
    })
    .map(s => ({
      entity_id: s.entity_id,
      domain: s.entity_id.split('.')[0],
      name: meta.get(s.entity_id)?.name || String(s.attributes?.friendly_name ?? s.entity_id),
      area: meta.get(s.entity_id)?.area || '',
      device_class: String(s.attributes?.device_class ?? ''),
      unit: String(s.attributes?.unit_of_measurement ?? ''),
      state: s.state,
      attributes: s.attributes,
    }))

  const byArea = new Map<string, typeof entities>()
  for (const e of entities) {
    const key = e.area || 'Unassigned'
    if (!byArea.has(key)) byArea.set(key, [])
    byArea.get(key)!.push(e)
  }

  res.json({
    configured: true,
    areas: [...byArea.entries()].map(([area, entities]) => ({ area, entities })),
  })
})

app.post('/api/ha/service', async (req, res) => {
  if (!HA_URL || !HA_TOKEN) return res.status(503).json({ error: 'HA not configured' })
  const { domain, service, entity_id, data } = req.body
  const r = await fetch(`${HA_URL}/api/services/${domain}/${service}`, {
    method: 'POST',
    headers: haHeaders(),
    body: JSON.stringify({ entity_id, ...data }),
  }).catch(() => null)
  res.status(r?.status ?? 502).json({ ok: r?.ok ?? false })
})

// Requires passwordless sudo for shutdown:
//   echo "florence ALL=(ALL) NOPASSWD: /sbin/shutdown" | sudo tee /etc/sudoers.d/piclock
app.post('/api/system/shutdown', (_req, res) => {
  res.json({ ok: true })
  setTimeout(() => {
    spawn('sudo', ['shutdown', '-h', 'now']).on('error', e => console.error('shutdown failed:', e.message))
  }, 500)
})

/** Starts one of the user services in systemd/. True once it is up; never rejects. */
function startUnit(name: string): Promise<boolean> {
  return new Promise(resolve => {
    // Longer than the kiosk's TimeoutStopSec: opening the desktop waits for it to stop.
    execFile('systemctl', ['--user', 'start', name], { timeout: 15_000 }, err => {
      if (err) console.error(`${name} did not start:`, err.message)
      resolve(!err)
    })
  })
}

// Leaves the clock for the Pi's desktop. systemd/piclock-desktop.service brings it back.
app.post('/api/system/desktop', async (req, res) => {
  if (alarmClock.ringing()) return res.status(409).json({ error: 'an alarm is ringing' })
  if (!await startUnit('piclock-desktop')) return res.status(500).json({ error: 'the desktop did not open' })
  // One that began while the desktop was opening may have found the clock still up.
  if (alarmClock.ringing()) {
    void startUnit('piclock-kiosk')
    return res.status(409).json({ error: 'an alarm is ringing' })
  }
  // Only now: the clock's page has closed, so it cannot dim the screen again.
  const { brightness } = req.body as { brightness: number }
  if (Number.isFinite(brightness)) setBacklight(brightness)
  res.json({ ok: true })
})

app.post('/api/alarm/dismiss', (_req, res) => {
  alarmClock.dismiss()
  res.json({ ok: true })
})

app.post('/api/alarm/snooze', (req, res) => {
  const asked = req.body?.minutes
  const minutes = Number.isFinite(asked) && asked > 0 ? asked : settings.get().snoozeMinutes
  alarmClock.snooze(minutes)
  res.json({ ok: true, snoozeMinutes: minutes })
})

// ---------------------------------------------------------------------------
// Audiobookshelf
// ---------------------------------------------------------------------------

function absHeaders(extra: Record<string, string> = {}) {
  return { Authorization: `Bearer ${TOKEN}`, ...extra }
}

const abs = { base: ABS, headers: absHeaders }
registerLibrary(app, abs)

app.get('/api/episodes', async (_req, res) => {
  try {
    res.json(await loadEpisodes(abs))
  } catch {
    res.status(502).json({ ok: false })
  }
})

app.patch('/api/abs-progress/:itemId/:episodeId', async (req, res) => {
  const { itemId, episodeId } = req.params
  if (!isSafeId(itemId) || !isSafeId(episodeId)) return res.status(400).json({ ok: false })
  const r = await fetch(`${ABS}/api/me/progress/${seg(itemId)}/${seg(episodeId)}`, {
    method: 'PATCH',
    headers: absHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(req.body),
  }).catch(() => null)
  res.status(r?.ok ? 200 : 500).json({ ok: r?.ok ?? false })
})

app.get('/api/stream/:itemId/:ino', async (req, res) => {
  const { itemId, ino } = req.params
  if (!isSafeId(itemId) || !isSafeId(ino)) return res.status(400).json({ ok: false })
  const url = `${ABS}/api/items/${seg(itemId)}/file/${seg(ino)}`
  const headers = absHeaders(req.headers.range ? { Range: req.headers.range } : {})
  const upstream = await fetch(url, { headers }).catch(() => null)
  if (!upstream) return res.status(502).json({ ok: false })
  res.status(upstream.status)
  for (const key of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
    const val = upstream.headers.get(key)
    if (val) res.setHeader(key, val)
  }
  if (!upstream.body) return res.end()
  // Either end may go away mid-episode: ABS restarting, or the player switching.
  // Unhandled, that error would take the server down, and the alarms with it.
  await pipeline(Readable.fromWeb(upstream.body as any), res).catch(() => {})
})

// ---------------------------------------------------------------------------
// Volume
// ---------------------------------------------------------------------------

// Detect the right volume backend at startup. Preference: wpctl (PipeWire
// native, works on Trixie) → amixer scanned across all cards → unsupported.
// The server already has XDG_RUNTIME_DIR and DBUS_SESSION_BUS_ADDRESS in its
// environment (systemd's user manager sets them), so wpctl can
// reach the PipeWire socket without any extra env setup.
type VolumeBackend =
  | { kind: 'wpctl' }
  | { kind: 'amixer'; card: number; control: string }
  | { kind: 'unsupported' }

const ALSA_CONTROLS = ['Master', 'PCM', 'Speaker', 'Headphone', 'Digital', 'Playback']

const volumeBackend: VolumeBackend = (() => {
  // 1. wpctl — correct layer for PipeWire; one control covers both Chromium
  //    and mpv because they share the same default sink.
  try {
    const out = execSync('wpctl get-volume @DEFAULT_AUDIO_SINK@', { timeout: 2000 }).toString()
    if (/^Volume:\s+[\d.]+/.test(out)) return { kind: 'wpctl' }
  } catch {}

  // 2. amixer — scan every card; card 0 is often HDMI with no controls.
  try {
    const cardNums = [...execSync('cat /proc/asound/cards').toString()
      .matchAll(/^\s*(\d+)\s/gm)].map(m => parseInt(m[1]))
    for (const card of cardNums) {
      try {
        const names = [...execSync(`amixer -c ${card} scontrols`).toString()
          .matchAll(/'([^']+)'/g)].map(m => m[1])
        const control = ALSA_CONTROLS.find(c => names.includes(c)) ?? names[0] ?? null
        if (control) return { kind: 'amixer', card, control }
      } catch {}
    }
  } catch {}

  return { kind: 'unsupported' }
})()

console.log(
  volumeBackend.kind === 'wpctl'    ? 'volume: using wpctl (@DEFAULT_AUDIO_SINK@)' :
  volumeBackend.kind === 'amixer'   ? `volume: using amixer -c ${volumeBackend.card} '${volumeBackend.control}'` :
                                      'volume: no backend found — clients will fall back to player gain'
)

// wpctl's range for the volume slider. wpctl cubes the number it is given to get the
// amplitude, and sliderToWpctl squares the percent first, so low percents are very quiet.
// MAX is where the Pi's output saturates; MIN is 0 (full silence at 0%).
const WPCTL_MIN = 0
const WPCTL_MAX = 0.25

const sliderToWpctl = (percent: number) => (WPCTL_MIN + ((percent / 100) ** 2) * (WPCTL_MAX - WPCTL_MIN)).toFixed(4)

app.get('/api/volume', (_req, res) => {
  if (volumeBackend.kind === 'unsupported') return res.json({ value: 50, supported: false })
  try {
    if (volumeBackend.kind === 'wpctl') {
      const out = execSync('wpctl get-volume @DEFAULT_AUDIO_SINK@').toString()
      const match = out.match(/Volume:\s+([\d.]+)/)
      const raw = match ? parseFloat(match[1]) : WPCTL_MIN
      const ui = Math.round(Math.max(0, Math.min(100, Math.sqrt((raw - WPCTL_MIN) / (WPCTL_MAX - WPCTL_MIN)) * 100)))
      return res.json({ value: ui, supported: true, control: 'wpctl' })
    }
    const { card, control } = volumeBackend
    const out = execSync(`amixer -M -c ${card} get "${control}"`).toString()
    const match = out.match(/\[(\d+)%\]/)
    return res.json({ value: match ? parseInt(match[1]) : 50, supported: true, control: `amixer:${control}` })
  } catch {
    return res.json({ value: 50, supported: false })
  }
})

app.post('/api/volume', (req, res) => {
  const { value } = req.body as { value: number }
  const clamped = Math.round(Math.max(0, Math.min(100, value)))
  if (volumeBackend.kind === 'unsupported') return res.json({ ok: false, value: clamped })
  try {
    if (volumeBackend.kind === 'wpctl') {
      execSync(`wpctl set-volume -l ${WPCTL_MAX} @DEFAULT_AUDIO_SINK@ ${sliderToWpctl(clamped)}`)
      execSync('wpctl set-mute @DEFAULT_AUDIO_SINK@ 0')
      return res.json({ ok: true, value: clamped })
    }
    const { card, control } = volumeBackend
    // -M: mapped (perceptual) scale; unmute so a muted control doesn't swallow the change
    execSync(`amixer -M -c ${card} set "${control}" ${clamped}% unmute`)
    return res.json({ ok: true, value: clamped })
  } catch {
    return res.json({ ok: false, value: clamped })
  }
})

// ---------------------------------------------------------------------------
// Backlight
// ---------------------------------------------------------------------------

const BACKLIGHT = '/sys/class/backlight/panel_backlight@1/brightness'
const hasBacklight = existsSync(BACKLIGHT)

function setBacklight(value: number) {
  if (hasBacklight) writeFileSync(BACKLIGHT, String(Math.round(Math.max(0, Math.min(MAX_LEVEL, value)))))
}

app.get('/api/brightness', (_req, res) => {
  const value = hasBacklight ? parseInt(readFileSync(BACKLIGHT, 'utf8').trim()) : 15
  res.json({ value, max: MAX_LEVEL, supported: hasBacklight })
})

app.post('/api/brightness', (req, res) => {
  const { value } = req.body as { value: number }
  setBacklight(value)
  res.json({ ok: true })
})

// ---------------------------------------------------------------------------
// Static frontend
// ---------------------------------------------------------------------------

if (process.env.NODE_ENV === 'production') {
  const dist = path.join(__dirname, '../dist')
  app.use(express.static(dist))
  app.get('/{*path}', (_req, res) => res.sendFile(path.join(dist, 'index.html')))
}

app.listen(PORT, '0.0.0.0', err => {
  // Exit rather than run without a screen to dismiss from: systemd tries again.
  if (err) { console.error(`could not listen on :${PORT}:`, err.message); process.exit(1) }
  console.log(`piclock on :${PORT}`)
  // Only now, so two servers can never both ring.
  stopStrayPlayers()
  alarmClock.start()
  const tick = () => {
    alarmClock.tick()
    const snooze = alarmClock.snoozed()
    const at = findNextAlarm(alarmClock.list(), new Date(), snooze)?.at ?? null
    void alarmSound.prepare(at, at?.getTime() === snooze?.until)
  }
  tick()
  setInterval(tick, ALARM_TICK_MS)
})
