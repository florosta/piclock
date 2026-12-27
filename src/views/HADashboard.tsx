import { configFor, iconFor, isScene, scenesIn, showInHousePanel, sortAreas, sortEntities, valueFor } from '../config/ha'
import type { DiscoveredEntity, EntityConfig } from '../config/ha'
import type { HouseState } from '../hooks/useHouse'
import Icon from '../ui/Icon'
import Scroller from '../ui/Scroller'
import Sheet from '../ui/Sheet'
import { s as sheet } from '../ui/styles'
import Touchable from '../ui/Touchable'

interface Props {
  house: HouseState
  onClose: () => void
}

export default function HADashboard({ house, onClose }: Props) {
  const { areas, loading, configured, toggle, activate, activated } = house

  // Everything below is derived from what HA reported — no entity, area or
  // ordering is written down in this repo, bar SCENE_ORDER and AREA_ORDER.
  // Scripts and scenes lead, as their own section: Goodnight is why the panel
  // gets opened at night.
  const scenes = scenesIn(areas)
  const sections = sortAreas(areas).map(({ area, entities }) => {
    const withConfig = entities
      .filter(entity => showInHousePanel(entity) && !isScene(entity))
      .map(entity => ({ entity, config: configFor(entity) }))
      .filter(({ config }) => config.label)
    const order = sortEntities(withConfig.map(w => w.config))
    return {
      area,
      items: order
        .map(config => withConfig.find(w => w.config.id === config.id)!)
        .filter(Boolean),
    }
  }).filter(section => section.items.length > 0)

  return (
    <Sheet title="House" onClose={onClose}>
      {loading ? (
        <div style={sheet.status}>Loading…</div>
      ) : !configured ? (
        <div style={sheet.status}>Home Assistant is not configured</div>
      ) : sections.length === 0 && scenes.length === 0 ? (
        <div style={sheet.status}>Nothing to show</div>
      ) : (
        <Scroller style={{ ...sheet.body, minHeight: 0 }}>
          {scenes.length > 0 && (
            <div style={s.section}>
              <div style={sheet.sectionLabel}>Scenes</div>
              <div style={s.row}>
                {scenes.map(entity => (
                  <SceneTile
                    key={entity.entity_id}
                    entity={entity}
                    lit={activated === entity.entity_id}
                    onActivate={activate}
                  />
                ))}
              </div>
            </div>
          )}
          {sections.map(({ area, items }) => (
            <div key={area} style={s.section}>
              <div style={sheet.sectionLabel}>{area}</div>
              <div style={s.row}>
                {items.map(({ entity, config }) => (
                  <EntityTile
                    key={entity.entity_id}
                    entity={entity}
                    config={config}
                    onToggle={toggle}
                  />
                ))}
              </div>
            </div>
          ))}
        </Scroller>
      )}
    </Sheet>
  )
}

/**
 * A script or scene: twice a light's width, with a label you can read from the
 * pillow. Its own state goes straight back to idle, so the lit state is the
 * hook's brief acknowledgement of the tap, not HA's.
 */
function SceneTile({ entity, lit, onActivate }: {
  entity: DiscoveredEntity
  lit: boolean
  onActivate: (entity: DiscoveredEntity) => void
}) {
  const config = configFor(entity)
  return (
    <Touchable
      onClick={() => onActivate(entity)}
      active={lit}
      aria-label={config.label}
      style={{ ...s.tile, ...s.pressTile, ...s.sceneTile }}
    >
      <Icon name={iconFor(config, entity.state)} style={{ fontSize: 'var(--t-lg)' }} />
      <span style={s.sceneLabel}>{config.label}</span>
    </Touchable>
  )
}

function EntityTile({ entity, config, onToggle }: {
  entity: DiscoveredEntity
  config: EntityConfig
  onToggle: (entity: DiscoveredEntity) => void
}) {
  const icon = iconFor(config, entity.state)
  const on = entity.state === 'on' || entity.state === 'open' || entity.state === 'unlocked'

  if (config.type === 'toggle') {
    return (
      <Touchable
        onClick={() => onToggle(entity)}
        active={on}
        style={{ ...s.tile, ...s.pressTile, ...s.toggleTile }}
      >
        <Icon name={icon} style={{ fontSize: 'var(--t-md)', flexShrink: 0 }} />
        <span style={{ ...s.tileLabel, ...s.toggleLabel }}>{config.label}</span>
      </Touchable>
    )
  }

  // Every read-only tile shares one shape: icon, value, label. Weather reads as
  // words rather than a number, so it takes two columns and a smaller value.
  const wide = config.type === 'weather'
  const label =
    config.type === 'climate' && entity.attributes.temperature !== undefined
      ? `${config.label} ${entity.attributes.temperature}°`
      : config.label

  return (
    <div style={{ ...s.tile, ...(wide ? s.wideTile : {}) }}>
      <span style={s.tileIcon}><Icon name={icon} /></span>
      <span style={{ ...s.tileValue, ...(wide ? s.wordValue : {}) }}>
        {valueFor(config, entity.state, entity.attributes, entity.device_class)}
      </span>
      <span style={s.tileLabel}>{label}</span>
    </div>
  )
}

const TILE = '15vw'  // at least: a row's tiles share what is left over
const TILE_HEIGHT = '13vw'

const s: Record<string, React.CSSProperties> = {
  section: { display: 'flex', flexDirection: 'column', gap: 'var(--s-1)' },
  row: {
    display: 'grid',
    gridTemplateColumns: `repeat(auto-fill, minmax(${TILE}, 1fr))`,
    gap: 'var(--s-1)',
  },
  tile: {
    height: TILE_HEIGHT, width: '100%', minWidth: 0,
    borderRadius: 'var(--r-md)',
    display: 'flex', flexDirection: 'column',
    alignItems: 'center', justifyContent: 'center', gap: 'var(--s-1)',
    padding: '0 var(--s-2)',
    // A tile is a raised fill on the sheet — no outline.
    background: 'var(--surface-raised)',
    color: 'var(--amber)',
  },
  // Anything pressed: the icon left of the label, and no taller than a tap needs,
  // so more of the house fits before it scrolls.
  pressTile: {
    height: 'var(--tap)',
    flexDirection: 'row', justifyContent: 'flex-start',
  },
  // Less on the right: a long word beside the icon needs the room.
  toggleTile: { opacity: 'var(--o-secondary)', padding: '0 var(--s-1) 0 var(--s-2)' },
  // HA names entities for the whole house, so labels here run longer than a
  // hand-written list's ever did — two lines rather than an ellipsis.
  tileLabel: {
    fontSize: 'var(--t-xs)',
    letterSpacing: 'var(--track-label)',
    textAlign: 'center', lineHeight: 1.15,
    display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
    overflow: 'hidden', maxWidth: '100%',
  },
  toggleLabel: { textAlign: 'left', minWidth: 0 },
  wideTile: { gridColumn: 'span 2' },
  // Wide rather than tall: the row of scenes should not push the rooms off screen.
  sceneTile: { gridColumn: 'span 2', gap: 'var(--s-2)' },
  sceneLabel: {
    fontSize: 'var(--t-md)',
    textAlign: 'left', lineHeight: 1.15,
    display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
    overflow: 'hidden', minWidth: 0,
  },
  wordValue: { fontSize: 'var(--t-md)' },
  tileIcon: { fontSize: 'var(--t-md)', opacity: 'var(--o-secondary)', display: 'flex' },
  tileValue: {
    fontSize: 'var(--t-lg)', fontWeight: 200, lineHeight: 1,
    fontVariantNumeric: 'tabular-nums',
    textTransform: 'capitalize',
  },
}
