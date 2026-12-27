import { useEffect, useState } from 'react'
import { CLOCK_ENTITIES } from '../config/ha'
import { okJson } from '../lib/okJson'

interface HAState {
  entity_id: string
  state: string
}

/** The clock face shows weather, so HA is polled rather than fetched only when
 *  the house panel opens. Ten minutes: outdoor temperature and conditions do
 *  not move faster than that, and the Pi should not be chattering at HA. */
const POLL_MS = 10 * 60 * 1000

export function useHA(): HAState[] {
  const [states, setStates] = useState<HAState[]>([])

  useEffect(() => {
    const refresh = () => {
      fetch(`/api/ha/states?ids=${CLOCK_ENTITIES.map(e => e.id).join(',')}`)
        .then(okJson)
        .then(setStates)
        .catch(() => {})
    }
    refresh()
    const id = setInterval(refresh, POLL_MS)
    return () => clearInterval(id)
  }, [])

  return states
}
