import {CogIcon} from '@sanity/icons'
import type {StructureResolver} from 'sanity/structure'
import {docsListItem} from './docsStructure'

// Types edited as one fixed document (_id === type name) instead of a list.
export const singletonTypes = new Set(['siteSettings'])

// Listed by hand below, so left out of the automatic list of types.
const customTypes = new Set([...singletonTypes, 'docPage'])

export const structure: StructureResolver = (S, context) =>
  S.list()
    .title('Content')
    .items([
      S.listItem()
        .title('Site Settings')
        .id('siteSettings')
        .icon(CogIcon)
        .child(
          S.document().schemaType('siteSettings').documentId('siteSettings').title('Site Settings'),
        ),
      docsListItem(S, context),
      S.divider(),
      ...S.documentTypeListItems().filter((item) => !customTypes.has(item.getId() ?? '')),
    ])
