// For the scripts that change Sanity. They can't use app/lib/sanity.ts, which only runs in Next.

const env = (name: string) => process.env[name]?.trim() || undefined
const projectId = env('NEXT_PUBLIC_SANITY_ID')
export const dataset = env('NEXT_PUBLIC_SANITY_DATASET')
export const token = env('SANITY_API_WRITE_TOKEN') ?? env('SANITY_WRITE_TOKEN')
// Only for trying a script against a copy.
const origin = env('SANITY_API_ORIGIN') ?? `https://${projectId}.api.sanity.io`

const TIMEOUT_MS = 20_000

export function checkEnv(write: boolean) {
  if (!projectId || !dataset) throw new Error('Set NEXT_PUBLIC_SANITY_ID and NEXT_PUBLIC_SANITY_DATASET.')
  if (write && !token) throw new Error('Set SANITY_API_WRITE_TOKEN to write.')
}

export async function request<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${origin}/v2023-05-03/data/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`Sanity answered ${response.status}: ${await response.text()}`)
  return response.json() as Promise<T>
}
