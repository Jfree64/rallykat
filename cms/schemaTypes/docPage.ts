import {DocumentTextIcon} from '@sanity/icons'
import {defineArrayMember, defineField, defineType} from 'sanity'

const API_VERSION = '2024-01-01'

const baseId = (id: string) => id.replace(/^drafts\./, '')

type ParentLink = {_id: string; parent: string | null}

// One page of the RallyKat docs. Pages nest through `parent`, and docsStructure.ts turns that
// into the tree in the Studio.
export default defineType({
  name: 'docPage',
  title: 'Docs page',
  type: 'document',
  icon: DocumentTextIcon,
  fieldsets: [{name: 'placement', title: 'Placement'}],
  fields: [
    defineField({
      name: 'title',
      title: 'Title',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'body',
      title: 'Body',
      type: 'array',
      of: [
        defineArrayMember({
          type: 'block',
          styles: [
            {title: 'Normal', value: 'normal'},
            {title: 'Heading', value: 'h2'},
            {title: 'Subheading', value: 'h3'},
          ],
        }),
        defineArrayMember({
          type: 'image',
          fields: [
            defineField({
              name: 'alt',
              title: 'Alt text',
              type: 'string',
              description: "What the image shows, for people who can't see it.",
              validation: (rule) => rule.required().warning(),
            }),
            defineField({name: 'caption', title: 'Caption', type: 'string'}),
          ],
        }),
      ],
    }),
    defineField({
      name: 'todo',
      title: 'To do',
      type: 'text',
      rows: 4,
      description:
        "What's missing or needs checking. For editors, not part of the page. Clear it when the page is done.",
    }),
    defineField({
      name: 'parent',
      title: 'Parent page',
      type: 'reference',
      fieldset: 'placement',
      to: [{type: 'docPage'}],
      description: 'The page this one sits under. Leave blank for a top-level section.',
      options: {
        filter: ({document}) => ({filter: '_id != $self', params: {self: baseId(document._id)}}),
      },
      // A loop would cut its pages off from the tree.
      validation: (rule) =>
        rule.custom(async (value, context) => {
          const self = baseId(context.document?._id ?? '')
          if (!value?._ref || !self) return true
          const links = await context
            .getClient({apiVersion: API_VERSION})
            .fetch<ParentLink[]>('*[_type == "docPage"]{_id, "parent": parent._ref}')
          const parents = new Map(links.map((link) => [link._id, link.parent]))
          const seen = new Set<string>()
          let next: string | null | undefined = value._ref
          while (next && !seen.has(next)) {
            if (next === self) return "A page can't sit under itself or one of its own subpages."
            seen.add(next)
            next = parents.get(next)
          }
          return true
        }),
    }),
    defineField({
      name: 'order',
      title: 'Order',
      type: 'number',
      fieldset: 'placement',
      description: 'Position among its neighbors, lowest first. Leave blank to put it last.',
    }),
    defineField({
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      fieldset: 'placement',
      options: {source: 'title', maxLength: 96},
      validation: (rule) => rule.required(),
    }),
  ],
  preview: {
    select: {title: 'title', todo: 'todo'},
    prepare: ({title, todo}) => ({title, subtitle: todo ? `To do: ${todo}` : undefined}),
  },
})
