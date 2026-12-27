const MOST = 3  // in a row

/** Tiles shared out into rows, as even as they can be, the fuller ones first. */
export function tileRows<T>(tiles: T[]): T[][] {
  const rows = Math.ceil(tiles.length / MOST)
  if (rows === 0) return []
  const first = Math.ceil(tiles.length / rows)
  return [tiles.slice(0, first), ...tileRows(tiles.slice(first))]
}
