import { STAGE } from '../config/clock'
import { configFor, iconFor, isScene, scenesIn, showInHousePanel, sortAreas, sortEntities } from '../config/ha'
import type { HouseState } from '../hooks/useHouse'
import { NO_ANSWER } from '../lib/okJson'
import { tileRows } from '../lib/tiles'
import Icon from '../ui/Icon'
import ListStatus from '../ui/ListStatus'
import Scroller from '../ui/Scroller'
import Sheet from '../ui/Sheet'
import { u } from '../ui/stage'
import { lines, ROW, s as sheet } from '../ui/styles'
import Touchable from '../ui/Touchable'

interface Props {
  house: HouseState
  onClose: () => void
}

export default function HADashboard({ house, onClose }: Props) {
  const { areas, loading, configured, failed, toggle, activate, activated } = house

  // Everything below is derived from what HA reported — no entity, area or
  // ordering is written down in this repo, bar SCENE_ORDER and AREA_ORDER.
  // Scripts and scenes lead: Goodnight is why the panel gets opened at night.
  const scenes = scenesIn(areas)
  const rooms = sortAreas(areas).map(({ area, entities }) => {
    const things = entities.filter(entity => showInHousePanel(entity) && !isScene(entity))
    return {
      area,
      things: sortEntities(things.map(configFor))
        .map(config => ({ config, entity: things.find(entity => entity.entity_id === config.id)! })),
    }
  }).filter(({ things }) => things.length > 0)

  return (
    <Sheet
      title="House"
      shown={String([...scenes, ...rooms.flatMap(({ things }) => things.map(({ entity }) => entity))].map(e => e.entity_id))}
      onClose={onClose}
    >
      <Scroller style={sheet.list}>
        <div style={sheet.rows}>
          {/* A scene's own state goes straight back to idle: lit is the hook's brief answer to the tap. */}
          <Tiles
            of={scenes}
            draw={entity => (
              <Touchable
                key={entity.entity_id}
                onClick={() => activate(entity)}
                active={activated === entity.entity_id}
                style={s.scene}
              >
                <span style={lines(2)}>{configFor(entity).label}</span>
              </Touchable>
            )}
          />

          {rooms.map(({ area, things }) => (
            <section key={area} style={sheet.rows}>
              <h3 style={s.room}>{area}</h3>
              <Tiles
                of={things}
                draw={({ config, entity }) => (
                  <Touchable
                    key={config.id}
                    onClick={() => toggle(entity)}
                    active={entity.state === 'on'}
                    aria-pressed={entity.state === 'on'}
                    style={s.thing}
                  >
                    <Icon name={iconFor(config)} size={u(34)} />
                    <span style={lines(2)}>{config.label}</span>
                  </Touchable>
                )}
              />
            </section>
          ))}
          <ListStatus
            loading={loading}
            error={!configured ? 'Home Assistant is not configured' : failed ? NO_ANSWER : null}
            empty={rooms.length === 0 && scenes.length === 0 ? 'No lights or scenes' : null}
          />
        </div>
      </Scroller>
    </Sheet>
  )
}

/** Each row fills the width, however few are in it. */
function Tiles<T>({ of, draw }: { of: T[]; draw: (tile: T) => React.ReactNode }) {
  return tileRows(of).map((row, i) => <div key={i} style={s.row}>{row.map(draw)}</div>)
}

const tile: React.CSSProperties = {
  flex: '1 1 0', minWidth: 0,
  justifyContent: 'flex-start', textAlign: 'left',
}

const s: Record<string, React.CSSProperties> = {
  row: { display: 'flex', gap: u(STAGE.gap) },
  scene: { ...tile, height: u(ROW), padding: `0 ${u(30)}`, fontSize: u(32), lineHeight: u(36) },
  thing: { ...tile, height: u(96), gap: u(18), padding: `0 ${u(24)} 0 ${u(30)}`, fontSize: u(28), lineHeight: u(32) },
  // Level with the words in the tiles, clear of their corners.
  room: { padding: `${u(18)} ${u(STAGE.inset)} 0`, fontSize: u(26), lineHeight: u(32), fontWeight: 'inherit', color: 'var(--quiet)' },
}
