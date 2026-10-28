import { s } from './styles'

/**
 * The status lines at the top of a sheet's list: loading, the error, or what to
 * say when there is nothing to list. `empty` is that message when the list is
 * empty, null otherwise; it shows only once nothing is loading or failed.
 */
export default function ListStatus({ loading, error, empty }: {
  loading: boolean
  error: string | null
  empty: string | null
}) {
  return (
    <>
      {loading && <div style={s.status}>Loading…</div>}
      {error && <div style={s.status}>{error}</div>}
      {empty !== null && !loading && !error && <div style={s.status}>{empty}</div>}
    </>
  )
}
