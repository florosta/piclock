import { useCallback, useEffect, useRef, useState } from 'react'
import { sceneCall } from '../config/ha'
import type { DiscoveredEntity } from '../config/ha'
import { okJson } from '../lib/okJson'
import { sendJson } from '../lib/sendJson'

/**
 * The house as HA knows it, not as a list in this repo describes it.
 *
 * One call returns every entity worth showing, already grouped by HA area, so
 * adding a room or a lamp in Home Assistant is enough — nothing here changes.
 * Fetched when the panel opens and on demand, not polled: it is a full states
 * dump, and nobody is looking at it while the clock is on screen.
 */

export interface HouseArea {
  area: string
  entities: DiscoveredEntity[]
}

export interface HouseState {
  areas: HouseArea[]
  loading: boolean
  configured: boolean
  /** The last try to fetch it failed: the tiles are from before, if there are any. */
  failed: boolean
  refresh: () => void
  toggle: (entity: DiscoveredEntity) => void
  /** Run a script or scene. Only ever on a tap: nothing here runs one by itself.
   *  Anything else is ignored, as is a repeat tap while the first is in flight or lit. */
  activate: (entity: DiscoveredEntity) => void
  /** The script or scene HA just accepted, lit for SCENE_FEEDBACK_MS; null otherwise.
   *  A call that fails never lights. */
  activated: string | null
}

/**
 * How long a scene tile stays lit after a tap. A script's own state goes back
 * to idle at once, so without this the tap would show nothing.
 */
const SCENE_FEEDBACK_MS = 1500

/**
 * turn_on returns as soon as HA has started a script, not when it has finished
 * switching things, so the panel looks again this long after the tap (and once
 * more when the tile goes out).
 */
const SCENE_SETTLE_MS = 1500

/** Domains do not share one on/off service — a cover opens, a lock locks. */
function serviceFor(domain: string, state: string): { domain: string; service: string } | null {
  switch (domain) {
    case 'cover': return { domain, service: state === 'open' ? 'close_cover' : 'open_cover' }
    case 'lock':  return { domain, service: state === 'locked' ? 'unlock' : 'lock' }
    case 'light': case 'switch': case 'fan': case 'input_boolean':
      return { domain, service: state === 'on' ? 'turn_off' : 'turn_on' }
    default: return null
  }
}

/** What the entity's state becomes once the service call lands. */
function optimisticState(domain: string, state: string): string {
  if (domain === 'cover') return state === 'open' ? 'closed' : 'open'
  if (domain === 'lock') return state === 'locked' ? 'unlocked' : 'locked'
  return state === 'on' ? 'off' : 'on'
}

export function useHouse(): HouseState {
  const [areas, setAreas] = useState<HouseArea[]>([])
  const [loading, setLoading] = useState(true)
  const [configured, setConfigured] = useState(true)
  const [failed, setFailed] = useState(false)

  // No loading flag on refresh: blanking a panel you are looking at to say
  // "Loading…" is worse than letting the tiles update under you.
  const refresh = useCallback(() => {
    fetch('/api/ha/house')
      .then(okJson)
      .then((data: { areas?: HouseArea[]; configured?: boolean }) => {
        setAreas(data.areas ?? [])
        setConfigured(data.configured !== false)
        setFailed(false)
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { refresh() }, [refresh])

  const toggle = useCallback((entity: DiscoveredEntity) => {
    const call = serviceFor(entity.domain, entity.state)
    if (!call) return
    const show = (state: string) => setAreas(prev => prev.map(a => ({
      ...a,
      entities: a.entities.map(e => e.entity_id === entity.entity_id ? { ...e, state } : e),
    })))
    show(optimisticState(entity.domain, entity.state))
    sendJson('POST', '/api/ha/service', { ...call, entity_id: entity.entity_id })
      .then(r => r.ok, () => false)
      .then(ok => {
        if (ok) return
        // Back to what it was, then to what it is, if that can be had.
        show(entity.state)
        refresh()
      })
  }, [refresh])

  const [activated, setActivated] = useState<string | null>(null)
  // The scene in flight or lit: a ref, so a second tap in the same frame sees it.
  const running = useRef<string | null>(null)
  const sceneTimers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => () => sceneTimers.current.forEach(clearTimeout), [])
  const after = useCallback((ms: number, fn: () => void) => {
    sceneTimers.current.push(setTimeout(fn, ms))
  }, [])

  const activate = useCallback((entity: DiscoveredEntity) => {
    const call = sceneCall(entity)
    const id = entity.entity_id
    if (!call || running.current === id) return
    running.current = id
    after(SCENE_SETTLE_MS, refresh)
    // Lit only once HA has accepted the call: a failed tap leaves the tile idle.
    // useHouse has no error state to report it through, so idle is the signal.
    sendJson('POST', '/api/ha/service', call)
      .then(r => r.ok, () => false)
      .then(ok => {
        if (!ok) {
          if (running.current === id) running.current = null
          return
        }
        setActivated(id)
        after(SCENE_FEEDBACK_MS, () => {
          setActivated(current => (current === id ? null : current))
          if (running.current === id) running.current = null
          refresh()
        })
      })
  }, [refresh, after])

  return { areas, loading, configured, failed, refresh, toggle, activate, activated }
}
