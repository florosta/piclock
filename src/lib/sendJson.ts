export const sendJson = (
  method: 'POST' | 'PATCH' | 'DELETE', path: string, body: unknown,
  more: Pick<RequestInit, 'signal' | 'keepalive'> = {},
) => fetch(path, {
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
  ...more,
})
