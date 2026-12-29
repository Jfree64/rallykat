import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'
import {visionTool} from '@sanity/vision'
import {docsTemplates} from './docsStructure'
import {schemaTypes} from './schemaTypes'
import {singletonTypes, structure} from './structure'

// Singletons are edited in place: no create, duplicate, delete or unpublish. The release
// actions (discardVersion, schedule) stay so versions in a release can still be managed.
const singletonActions = new Set([
  'publish',
  'discardChanges',
  'restore',
  'discardVersion',
  'schedule',
])

export default defineConfig({
  name: 'default',
  title: 'rallykat',

  projectId: 'vfgeo3o3',
  dataset: 'production',

  plugins: [structureTool({structure}), visionTool()],

  schema: {
    types: schemaTypes,
    templates: (prev) => [...prev, ...docsTemplates],
  },

  document: {
    newDocumentOptions: (prev) => prev.filter((item) => !singletonTypes.has(item.templateId)),
    actions: (prev, {schemaType}) =>
      singletonTypes.has(schemaType)
        ? prev.filter(({action}) => action && singletonActions.has(action))
        : prev,
  },
})
