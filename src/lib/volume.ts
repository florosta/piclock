// The volume a stepper press lands on: whole percent, never outside 0–100.
// An unknown value (NaN) counts as silence, so a press always lands somewhere.
export function stepVolume(value: number, delta: number): number {
  const from = Number.isNaN(value) ? 0 : value
  return Math.max(0, Math.min(100, Math.round(from + delta)))
}
