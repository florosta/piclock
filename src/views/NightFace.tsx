interface Props {
  /** Dims what is under it; otherwise nothing is drawn and only taps are caught. */
  dark: boolean
}

/**
 * Over everything but a ringing alarm while the screen is asleep. By night it
 * takes the contrast of all of it right down, the time still showing. The touch that
 * wakes the screen lands here, not on whatever key happens to be under it.
 */
export default function NightFace({ dark }: Props) {
  return <div style={{ ...s.root, ...(dark ? s.dark : {}) }} aria-hidden />
}

const s: Record<string, React.CSSProperties> = {
  root: { position: 'fixed', inset: 0, zIndex: 15 },
  dark: { background: 'var(--night)' },
}
