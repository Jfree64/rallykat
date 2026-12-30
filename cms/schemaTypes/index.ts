import type {SchemaTypeDefinition} from 'sanity'
import player from './player'
import heat from './heat'
import event from './event'
import course from './course'
import series from './series'
import raceResult from './raceResult'
import carriedPoints from './carriedPoints'
import siteSettings from './siteSettings'
import docPage from './docPage'
import raceNight from './raceNight'

// The original types are untyped object literals whose narrow preview.prepare params trip the
// Studio's types; they're valid at runtime, so assert them rather than rewrite them.
const legacyTypes = [player, heat, event, course, series, raceResult, carriedPoints] as SchemaTypeDefinition[]

export const schemaTypes: SchemaTypeDefinition[] = [...legacyTypes, siteSettings, docPage, raceNight]
