import {AddIcon, BookIcon, EditIcon} from '@sanity/icons'
import {distinctUntilChanged, map, type Observable, shareReplay} from 'rxjs'
import type {Template} from 'sanity'
import type {IntentParameters} from 'sanity/router'
import type {ListBuilder, StructureBuilder, StructureResolverContext} from 'sanity/structure'

const API_VERSION = '2024-01-01'
const SUBPAGE_TEMPLATE = 'docPage-subpage'

type DocNode = {_id: string; title: string | null; parent: string | null; order: number | null}

// Lets the + button inside a page's list create a subpage with the parent already filled in.
export const docsTemplates: Template[] = [
  {
    id: SUBPAGE_TEMPLATE,
    title: 'Docs page',
    schemaType: 'docPage',
    parameters: [{name: 'parentId', title: 'Parent page', type: 'string'}],
    value: ({parentId}: {parentId: string}) => ({
      parent: {
        _type: 'reference',
        _ref: parentId,
        // The parent may still be an unpublished draft, which a strong reference can't point to.
        _weak: true,
        _strengthenOnPublish: {type: 'docPage'},
      },
    }),
  },
]

// Every page under its published ID, with a draft's edits taking priority.
function toPages(rows: DocNode[]): DocNode[] {
  const pages = new Map<string, DocNode>()
  for (const row of rows) {
    const isDraft = row._id.startsWith('drafts.')
    const id = row._id.replace(/^drafts\./, '')
    if (isDraft || !pages.has(id)) pages.set(id, {...row, _id: id})
  }
  return [...pages.values()].sort(
    (a, b) =>
      (a.order ?? Infinity) - (b.order ?? Infinity) || (a.title ?? '').localeCompare(b.title ?? ''),
  )
}

export function docsListItem(S: StructureBuilder, context: StructureResolverContext) {
  const pages$: Observable<DocNode[]> = context.documentStore
    .listenQuery(
      '*[_type == "docPage" && !(_id in path("versions.**"))]{_id, title, "parent": parent._ref, order}',
      {},
      {apiVersion: API_VERSION, perspective: 'raw'},
    )
    .pipe(
      map(toPages),
      // Most edits don't touch the tree, so don't rebuild it for them.
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
      shareReplay({bufferSize: 1, refCount: true}),
    )

  const newPageButton = (params: IntentParameters) =>
    S.menuItem().title('New page').icon(AddIcon).intent({type: 'create', params})

  const pageItem = (pages: DocNode[], page: DocNode) => {
    const item = S.documentListItem().id(page._id).schemaType('docPage')
    // Pages with subpages open a list; the rest open straight in the editor.
    return pages.some(({parent}) => parent === page._id)
      ? item.child(() => pages$.pipe(map((latest) => subpageList(latest, page._id))))
      : item
  }

  const subpageList = (pages: DocNode[], parentId: string): ListBuilder => {
    const title = pages.find(({_id}) => _id === parentId)?.title ?? 'Untitled'
    return S.list()
      .id(parentId)
      .title(title)
      .menuItems([newPageButton([{type: 'docPage', template: SUBPAGE_TEMPLATE}, {parentId}])])
      .items([
        S.listItem()
          .id(`${parentId}-page`)
          .title(`Edit “${title}”`)
          .icon(EditIcon)
          .child(S.document().schemaType('docPage').documentId(parentId)),
        S.divider(),
        ...pages.filter(({parent}) => parent === parentId).map((page) => pageItem(pages, page)),
      ])
  }

  return S.listItem()
    .id('docs')
    .title('Docs')
    .icon(BookIcon)
    .child(() =>
      pages$.pipe(
        map((pages) => {
          const ids = new Set(pages.map(({_id}) => _id))
          return S.list()
            .id('docs')
            .title('Docs')
            .menuItems([newPageButton({type: 'docPage', template: 'docPage'})])
            .items(
              pages
                .filter(({parent}) => !parent || !ids.has(parent))
                .map((page) => pageItem(pages, page)),
            )
        }),
      ),
    )
}
