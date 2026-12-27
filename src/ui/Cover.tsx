import { u } from './stage'

/**
 * A list row's cover art, flush with its left. Not draggable: a native image drag from a mouse-type
 * pointer fires pointercancel and would end a row's swipe early. A cover that
 * fails to load is hidden and keeps its space, so the rows stay aligned.
 */
export default function Cover({ src }: { src: string }) {
  return (
    <img
      style={s.cover}
      src={src || undefined}
      alt=""
      draggable={false}
      onError={e => { (e.target as HTMLImageElement).style.visibility = 'hidden' }}
    />
  )
}

const s: Record<string, React.CSSProperties> = {
  cover: { width: u(108), height: u(108), objectFit: 'cover', flexShrink: 0 },
}
