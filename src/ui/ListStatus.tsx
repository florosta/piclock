import { s } from './styles'

/**
 * The line under a panel's list, where it moves no row: the error or, with nothing to list, that it
 * is loading or what `empty` says. `empty` is null when there is something: a list that is only being fetched
 * again must not jump under a finger.
 */
export default function ListStatus({ loading, error, empty }: {
  loading: boolean
  error: string | null
  empty: string | null
}) {
  const line = error ?? (empty !== null && loading ? 'Loading…' : empty)
  return line === null ? null : <div style={s.status}>{line}</div>
}
