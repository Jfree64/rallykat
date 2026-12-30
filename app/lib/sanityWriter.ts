import 'server-only'
import type { PatchOperations, SanityClient } from 'next-sanity'
import { writeToken } from './raceNight/server/http'
import { client } from './sanity'

/** Reads drafts too, and can save. Null without a write token, such as on a deploy preview. */
export function sanityWriter(): SanityClient | null {
  const token = writeToken()
  return token ? client.withConfig({ token, useCdn: false, perspective: 'raw' }) : null
}

export const isDraft = (id: string) => id.startsWith('drafts.')

/** Changes a document and its open draft, or publishing the draft later would undo the change. */
export async function patchWithDraft(writer: SanityClient, id: string, change: PatchOperations): Promise<void> {
  const ids = await writer.fetch<string[]>('*[_id in [$id, "drafts." + $id]]._id', { id }, { cache: 'no-store' })
  await ids.reduce((transaction, each) => transaction.patch(each, change), writer.transaction()).commit()
}
