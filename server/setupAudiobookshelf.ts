/** A new Audiobookshelf → an account, a podcast library, and the API key the clock uses.
 *  Run by install.sh: ABS_USER and ABS_PASSWORD in, the key alone on stdout. */
import { pathToFileURL } from 'node:url'

export type NewAccount = { username: string; password: string }

export async function setUpAudiobookshelf(
  base: string, account: NewAccount, fetchFn: typeof fetch = fetch,
): Promise<string> {
  // An error names the step and the status, never the body: it can echo the account.
  const post = async (step: string, path: string, body: unknown, token?: string): Promise<Response> => {
    const res = await fetchFn(`${base}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: JSON.stringify(body),
    })
    if (!res.ok) throw new Error(`${step}: Audiobookshelf answered ${res.status}`)
    return res
  }

  await post('creating the account', '/init', { newRoot: account })
  const { user } = await (await post('signing in', '/login', account)).json() as
    { user: { id: string; accessToken: string } }
  await post('creating the podcast library', '/api/libraries', {
    name: 'Podcasts', mediaType: 'podcast', provider: 'itunes', icon: 'podcast',
    folders: [{ fullPath: '/podcasts' }],
  }, user.accessToken)
  const { apiKey } = await (await post('creating the API key', '/api/api-keys', {
    name: 'piclock', userId: user.id, isActive: true,
  }, user.accessToken)).json() as { apiKey: { apiKey: string } }
  if (!apiKey?.apiKey) throw new Error('creating the API key: Audiobookshelf sent none')
  return apiKey.apiKey
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { ABS_USER: username, ABS_PASSWORD: password } = process.env
  if (!username || !password) throw new Error('ABS_USER and ABS_PASSWORD are needed')
  try {
    console.log(await setUpAudiobookshelf('http://localhost:13378', { username, password }))
  } catch (e) {
    console.error(e instanceof Error ? e.message : 'failed')
    process.exitCode = 1
  }
}
