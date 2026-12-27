/** What a panel says when its list could not be had. */
export const NO_ANSWER = 'No answer'

/** An answer's contents; throws for a failed one, which has none worth reading. */
export function okJson(res: Response) {
  if (!res.ok) throw new Error(String(res.status))
  return res.json()
}
