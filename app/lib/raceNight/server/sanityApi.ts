// A small Sanity HTTP client for the organizer routes. The site's own client
// reads through the CDN, which can lag behind a write, and can't use a token.

const API_VERSION = '2024-01-01'
const TIMEOUT_MS = 5000

/** Something changed since it was read, so nothing was written. */
export class SanityConflict extends Error {}
/** No clear answer. A write may or may not have gone through. */
export class SanityUnavailable extends Error {}
/** Sanity refused the request, and will again. */
export class SanityRefused extends Error {}

export type Mutation = Record<string, unknown>

export interface SanityApi {
  query<T>(groq: string, params?: Record<string, unknown>): Promise<T>
  /** One transaction: all of it is written, or none. */
  mutate(mutations: Mutation[]): Promise<void>
}

interface Options {
  projectId: string
  dataset: string
  /** Without one, only published public documents can be read. */
  token?: string
  fetch?: typeof fetch
}

export function createSanityApi({ projectId, dataset, token, fetch: send = fetch }: Options): SanityApi {
  const base = `https://${projectId}.api.sanity.io/v${API_VERSION}/data`

  async function post<T>(path: string, body: unknown): Promise<T> {
    let response: Response
    let text: string
    try {
      response = await send(`${base}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(body),
        cache: 'no-store',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      text = await response.text()
    } catch {
      throw new SanityUnavailable('Sanity didn’t answer.')
    }
    if (response.status === 409) throw new SanityConflict('Something changed online at the same moment.')
    if (response.status >= 500 || response.status === 429 || response.status === 408) {
      throw new SanityUnavailable(`Sanity is having trouble (${response.status}).`)
    }
    if (!response.ok) {
      // The body can name the project or the token's role, so it goes to the log only.
      console.error('Sanity refused a race night request:', response.status, text.slice(0, 500))
      throw new SanityRefused(
        response.status === 401 || response.status === 403
          ? 'Sanity refused the write token. Check SANITY_API_WRITE_TOKEN and its permissions.'
          : `Sanity refused the request (${response.status}).`,
      )
    }
    try {
      return JSON.parse(text) as T
    } catch {
      throw new SanityUnavailable('Sanity sent an unreadable answer.')
    }
  }

  return {
    async query<T>(groq: string, params: Record<string, unknown> = {}) {
      // `raw` also sees drafts, so queries here have to ask for exact ids or leave drafts out.
      const { result } = await post<{ result: T }>(`/query/${dataset}?perspective=${token ? 'raw' : 'published'}`, {
        query: groq,
        params,
      })
      return result
    },
    async mutate(mutations) {
      await post(`/mutate/${dataset}?visibility=sync`, { mutations })
    },
  }
}
