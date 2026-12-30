import type {SchemaTypeDefinition} from 'sanity'
import player from './player'
import heat from './heat'
import event from './event'
import series from './series'
import siteSettings from './siteSettings'
import raceNight from './raceNight'

// The original types are untyped object literals whose narrow preview.prepare params trip the
// Studio's types; they're valid at runtime, so assert them rather than rewrite them.
const legacyTypes = [player, heat, event, series] as SchemaTypeDefinition[]

export const schemaTypes: SchemaTypeDefinition[] = [...legacyTypes, siteSettings, raceNight]
