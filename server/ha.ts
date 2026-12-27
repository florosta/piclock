export interface HA { url?: string; token?: string }

/** Asks Home Assistant's REST API: a POST if there is a body. Rejects if there is no answer. */
export function askHA({ url, token }: HA, path: string, { body, signal, request = fetch }: {
  body?: unknown
  signal?: AbortSignal
  request?: typeof fetch
} = {}): Promise<Response> {
  return request(`${url}/api/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal,
  })
}
