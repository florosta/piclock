import type { IconName } from '../ui/Icon.tsx'

export interface ClockEntity {
  id: string
  type: 'weather' | 'temperature'
}

/**
 * The two readings at the top of the side bar. These stay explicit: the clock face
 * is not the place for whatever HA happens to return. Everything in the house
 * panel is discovered: see /api/ha/house and `configFor` below.
 */
export const CLOCK_ENTITIES: ClockEntity[] = [
  { id: 'weather.forecast_home', type: 'weather' },
  { id: 'sensor.home_outdoor_temperature', type: 'temperature' },
]

// ---------------------------------------------------------------------------
// Discovery — the house panel asks HA what exists rather than reading a list
// ---------------------------------------------------------------------------

/** One entity as /api/ha/house reports it. */
export interface DiscoveredEntity {
  entity_id: string
  domain: string
  name: string
  area: string
  device_class: string
  state: string
}

/**
 * Areas listed here come first, in this order; everything else follows
 * alphabetically. This is a bedside clock, so the bedroom leads.
 */
export const AREA_ORDER = ['Bedroom', 'Bathroom', 'Kitchen', 'Living Room', 'Outside']

/** Per-entity tweaks on top of what HA reports. Add a line to tidy something. */
export const OVERRIDES: Record<string, { label?: string; icon?: IconName; hide?: true }> = {
  // 'sensor.some_noisy_entity': { hide: true },
  // The alarm fires this one to wake you (it turns the SAD lamp on). It is not
  // something to tap at bedtime.
  'scene.alarm_wake_up': { hide: true },
}

/**
 * Scenes and scripts listed here lead the Scenes section, in this order;
 * everything else follows alphabetically. Goodnight is the nightly one.
 */
export const SCENE_ORDER = ['script.goodnight']

const SCENE_DOMAINS = new Set(['script', 'scene'])

/** Scripts and scenes are run, not switched: they get their own section. */
export function isScene(e: { domain: string }): boolean {
  return SCENE_DOMAINS.has(e.domain)
}

/** Returns true for entities that should appear in the house panel. */
export function showInHousePanel(e: DiscoveredEntity): boolean {
  if (OVERRIDES[e.entity_id]?.hide) return false
  // By domain, not area: scripts and scenes have no area in HA.
  if (isScene(e)) return true
  if (e.domain === 'light') return true
  if (e.domain === 'switch') return e.device_class === 'outlet' || e.device_class === 'plug'
  return false
}

/**
 * How the panel draws a discovered entity.
 * HA names an entity for the whole house ("Bedroom Left Bedside Light"); in a
 * panel already grouped by area that prefix is just noise, so it comes off.
 */
export function configFor(e: DiscoveredEntity): { label: string; icon: IconName } {
  const override = OVERRIDES[e.entity_id] ?? {}

  let label = override.label ?? e.name
  if (e.area && label.toLowerCase().startsWith(e.area.toLowerCase() + ' ')) {
    label = label.slice(e.area.length + 1)
  }
  // "Left Bedside Light" under a bulb icon says light twice.
  if (e.domain === 'light') label = label.replace(/\s+(light|lights|lamp)$/i, '')

  return {
    label: label || e.entity_id,
    icon: override.icon ?? (e.domain === 'switch' ? 'plug' : 'bulb'),
  }
}

/**
 * Every script and scene, wherever HA filed it (they usually
 * have no area, so they would otherwise land in Unassigned). SCENE_ORDER first,
 * then alphabetically by label.
 */
export function scenesIn(areas: { entities: DiscoveredEntity[] }[]): DiscoveredEntity[] {
  const rank = (id: string) => {
    const i = SCENE_ORDER.indexOf(id)
    return i === -1 ? SCENE_ORDER.length : i
  }
  return areas
    .flatMap(a => a.entities)
    .filter(isScene)
    .map(e => ({ e, label: configFor(e).label }))
    .sort((a, b) => rank(a.e.entity_id) - rank(b.e.entity_id) || a.label.localeCompare(b.label))
    .map(({ e }) => e)
}

/** Sort areas by AREA_ORDER, then alphabetically; Unassigned always last. */
export function sortAreas<T extends { area: string }>(areas: T[]): T[] {
  const rank = (a: string) => {
    if (a === 'Unassigned') return AREA_ORDER.length + 1
    const i = AREA_ORDER.indexOf(a)
    return i === -1 ? AREA_ORDER.length : i
  }
  return [...areas].sort((a, b) => rank(a.area) - rank(b.area) || a.area.localeCompare(b.area))
}

/** One word of at most 7 letters: the side bar's column holds "Thunder -10°" and no more. */
const SHORT_WEATHER: Record<string, string> = {
  'clear-night': 'Clear', 'cloudy': 'Cloudy', 'exceptional': 'Extreme', 'fog': 'Fog', 'hail': 'Hail',
  'lightning': 'Thunder', 'lightning-rainy': 'Thunder', 'partlycloudy': 'Fair', 'pouring': 'Pouring',
  'rainy': 'Rain', 'snowy': 'Snow', 'snowy-rainy': 'Sleet', 'sunny': 'Sunny',
  'windy': 'Windy', 'windy-variant': 'Windy',
}

/** A clock entity as the side bar shows it: a short word, or whole degrees. Empty if HA cannot say. */
export function shortValueFor({ type }: ClockEntity, state: string): string {
  if (type === 'weather') return SHORT_WEATHER[state] ?? ''
  const degrees = Math.round(parseFloat(state))
  return isNaN(degrees) ? '' : `${degrees}°`
}
