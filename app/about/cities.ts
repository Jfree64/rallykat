export interface City {
  name: string
  instagram: string
  host: { name: string; instagram: string }
  lat: number
  lon: number
  /** Which side of its dot the name goes on. New York and Philadelphia are too close to share one. */
  label: 'above' | 'below'
}

export const CITIES: City[] = [
  {
    name: 'New York',
    instagram: 'rallykat.nyc',
    host: { name: 'Jono Freeman', instagram: 'worstknowntime' },
    lat: 40.7,
    lon: -74,
    label: 'above',
  },
  {
    name: 'Los Angeles',
    instagram: 'rallykatworldwide',
    host: { name: 'Colin Valee', instagram: 'nameyourfavoritebread' },
    lat: 34.05,
    lon: -118.24,
    label: 'above',
  },
  {
    name: 'Philadelphia',
    instagram: 'rallykat.phl',
    host: { name: 'Russell Abernethy', instagram: 'russell_abernethy_' },
    lat: 39.95,
    lon: -75.17,
    label: 'below',
  },
  {
    name: 'Cologne',
    instagram: 'rallykat.cgn',
    host: { name: 'TK Hansen', instagram: 'tkhasencore' },
    lat: 50.94,
    lon: 6.96,
    label: 'above',
  },
  {
    name: 'Mexico City',
    instagram: 'rallykat.cdmx',
    host: { name: 'Ana Lala Escobar', instagram: 'analala.escobar' },
    lat: 19.43,
    lon: -99.13,
    label: 'below',
  },
]
