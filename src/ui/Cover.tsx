import { s } from './styles'

/**
 * A list row's cover art. Not draggable: a native image drag from a mouse-type
 * pointer fires pointercancel and would end a row's swipe early. A cover that
 * fails to load is hidden and keeps its space, so the rows stay aligned.
 */
export default function Cover({ src }: { src: string }) {
  return (
    <img
      style={s.cover}
      src={src}
      alt=""
      draggable={false}
      onError={e => { (e.target as HTMLImageElement).style.visibility = 'hidden' }}
    />
  )
}
