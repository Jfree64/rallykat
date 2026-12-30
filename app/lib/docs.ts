import { toPlainText, type PortableTextBlock } from 'next-sanity'
import { cache } from 'react'
import { client, isBuildPhase } from './sanity'

export interface DocImage {
  _type: 'image'
  _key: string
  url: string | null
  width: number | null
  height: number | null
  alt?: string
  caption?: string
}

export type DocBody = (PortableTextBlock | DocImage)[]

interface RawDocPage {
  _id: string
  title: string | null
  slug: string | null
  parent: string | null
  order: number | null
  body: DocBody | null
}

export interface DocPage {
  id: string
  title: string
  slug: string
  body: DocBody | null
  children: DocPage[]
}

export const docHref = (page: Pick<DocPage, 'slug'>) => `/docs/${encodeURIComponent(page.slug)}`

/** No text yet, on the page or on any under it, so it's listed as coming soon instead of linked. */
export const isUnwritten = (page: DocPage): boolean => !page.body && page.children.every(isUnwritten)

// Same order as the Studio (cms/docsStructure.ts): by `order`, blanks last, then by title.
const byOrder = (a: RawDocPage, b: RawDocPage) =>
  (a.order ?? Infinity) - (b.order ?? Infinity) || (a.title ?? '').localeCompare(b.title ?? '', 'en')

function toTree(rows: RawDocPage[]): DocPage[] {
  const ids = new Set(rows.map((row) => row._id))
  const sorted = [...rows].sort(byOrder)
  const under = (parent: string | null): DocPage[] =>
    sorted
      .filter((row) => (row.parent && ids.has(row.parent) ? row.parent : null) === parent)
      .map((row) => ({
        id: row._id,
        title: row.title ?? 'Untitled',
        slug: row.slug ?? row._id,
        body: row.body?.length ? row.body : null,
        children: under(row._id),
      }))
  return under(null)
}

/** The docs as a tree of sections. Leaves out each page's `todo`, which is only for editors. */
export const getDocs = cache(async (): Promise<DocPage[]> => {
  const query = `*[_type == "docPage"]{
    _id,
    title,
    "slug": slug.current,
    "parent": parent._ref,
    order,
    body[]{
      ...,
      _type == "image" => {
        "url": asset->url,
        "width": asset->metadata.dimensions.width,
        "height": asset->metadata.dimensions.height
      }
    }
  }`
  try {
    return toTree(await client.fetch<RawDocPage[]>(query, {}, { next: { revalidate: 60 } }))
  } catch (error) {
    if (!isBuildPhase()) throw error
    console.error('Error fetching docs:', error)
    return []
  }
})

/** Every page in reading order. */
const flatten = (pages: DocPage[]): DocPage[] =>
  pages.flatMap((page) => [page, ...flatten(page.children)])

function findTrail(pages: DocPage[], slug: string): DocPage[] | null {
  for (const page of pages) {
    if (page.slug === slug) return [page]
    const rest = findTrail(page.children, slug)
    if (rest) return [page, ...rest]
  }
  return null
}

export interface DocEntry {
  page: DocPage
  /** The pages it sits under, outermost first. */
  ancestors: DocPage[]
  /** The nearest pages with text, in reading order. */
  previous: DocPage | null
  next: DocPage | null
}

export async function getDoc(slug: string): Promise<DocEntry | null> {
  const docs = await getDocs()
  const trail = findTrail(docs, slug)
  if (!trail) return null
  const page = trail[trail.length - 1]
  const all = flatten(docs)
  const index = all.indexOf(page)
  return {
    page,
    ancestors: trail.slice(0, -1),
    previous: all.slice(0, index).findLast((other) => other.body) ?? null,
    next: all.slice(index + 1).find((other) => other.body) ?? null,
  }
}

/** The page's opening paragraph, for link previews, search results and the lists it's in. */
export function docSummary(page: DocPage): string | null {
  const first = page.body?.find((block) => block._type === 'block')
  return first ? toPlainText(first as PortableTextBlock) : null
}
