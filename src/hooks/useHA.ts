import { useCallback, useEffect, useState } from 'react'
import { HA_ENTITY_IDS } from '../config/ha'

export interface HAState {
  entity_id: string
  state: string
  attributes: Record<string, unknown>
}

/** The clock face shows weather, so HA is polled rather than fetched only when
 *  the house panel opens. Ten minutes: outdoor temperature and conditions do
 *  not move faster than that, and the Pi should not be chattering at HA. */
const POLL_MS = 10 * 60 * 1000

export function useHA() {
  const [states, setStates] = useState<HAState[]>([])

  const refresh = useCallback(() => {
    fetch(`/api/ha/states?ids=${HA_ENTITY_IDS.join(',')}`)
      .then(r => r.json())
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
