interface Props {
  /** The black face with its glow; otherwise nothing is drawn and only taps are caught. */
  dark: boolean
}

/**
 * Over everything but a ringing alarm while the screen is asleep. By night it
 * hides the time: no clock to watch at 3am. The touch that wakes the screen
 * lands here, not on whatever key happens to be under it.
 */
export default function NightFace({ dark }: Props) {
  return <div style={{ ...s.root, ...(dark ? s.dark : {}) }} aria-hidden />
}

const s: Record<string, React.CSSProperties> = {
  root: { position: 'fixed', inset: 0, zIndex: 15 },
  dark: { background: 'radial-gradient(circle at 50% 100%, var(--amber-faint), transparent 22%) var(--night)' },
}
