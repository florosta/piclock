import { useCallback, useEffect, useState } from 'react'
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

export function useHA() {
  const [states, setStates] = useState<HAState[]>([])

  const refresh = useCallback(() => {
    fetch(`/api/ha/states?ids=${CLOCK_ENTITIES.map(e => e.id).join(',')}`)
      .then(okJson)
      .then((data: HAState[]) => setStates(data))
      .catch(() => {})
  }, [])

  useEffect(() => {
    refresh()
    const id = setInterval(refresh, POLL_MS)
    return () => clearInterval(id)
  }, [refresh])

  return { states }
}
