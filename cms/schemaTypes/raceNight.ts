import {defineArrayMember, defineField, defineType} from 'sanity'

// Written by the race night app (/race-night). Its _id contains a dot, which
// keeps it out of unauthenticated queries on this public dataset. Read-only
// here: editing it by hand would make the organizer's phone stop and ask.
export default defineType({
  name: 'raceNight',
  title: 'Race night (app data)',
  type: 'document',
  readOnly: true,
  fields: [
    defineField({name: 'event', title: 'Event', type: 'reference', to: [{type: 'event'}], weak: true}),
    defineField({name: 'phase', title: 'Phase', type: 'string'}),
    defineField({name: 'riderCount', title: 'Riders', type: 'number'}),
    defineField({name: 'updatedAt', title: 'Last saved', type: 'datetime'}),
    defineField({
      name: 'applied',
      title: 'Season points added',
      type: 'object',
      description: 'What this night has added to season totals. Stops points being added twice.',
      fields: [
        defineField({name: 'field', title: 'Added to', type: 'string'}),
        defineField({name: 'at', title: 'Added at', type: 'datetime'}),
        defineField({
          name: 'points',
          title: 'Points',
          type: 'array',
          of: [
            defineArrayMember({
              type: 'object',
              name: 'appliedPoints',
              fields: [
                defineField({name: 'rider', title: 'Player ID', type: 'string'}),
                defineField({name: 'points', title: 'Points', type: 'number'}),
              ],
              preview: {select: {title: 'rider', subtitle: 'points'}},
            }),
          ],
        }),
      ],
    }),
    defineField({name: 'deviceId', title: 'Phone ID', type: 'string'}),
    defineField({name: 'version', title: 'Version', type: 'number'}),
    defineField({name: 'heatsPrint', title: 'Fingerprint of the published heats', type: 'string'}),
    defineField({name: 'snapshot', title: 'Full copy of the night (JSON)', type: 'text', rows: 4}),
  ],
  preview: {
    select: {title: 'event.name', updatedAt: 'updatedAt', riders: 'riderCount'},
    prepare: ({title, updatedAt, riders}) => ({
      title: title ?? 'Race night',
      subtitle: `${riders ?? 0} riders · saved ${updatedAt ? new Date(updatedAt).toLocaleString() : 'never'}`,
    }),
  },
})
