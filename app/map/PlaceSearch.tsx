'use client'

import { useState, type FormEvent } from 'react'
import type { Map as MapboxMap } from 'mapbox-gl'
import { MAPBOX_TOKEN } from '../components/CourseMap/course'
import s from './page.module.css'

interface Place {
  id: string
  name: string
  detail: string
  center: [number, number]
}

interface SearchFeature {
  geometry: { coordinates: [number, number] }
  properties: { mapbox_id: string; name: string; place_formatted?: string }
}

async function findPlaces(query: string, near: { lng: number; lat: number }): Promise<Place[]> {
  const params = new URLSearchParams({
    q: query,
    proximity: `${near.lng.toFixed(4)},${near.lat.toFixed(4)}`,
    limit: '4',
    access_token: MAPBOX_TOKEN ?? '',
  })
  const response = await fetch(`https://api.mapbox.com/search/searchbox/v1/forward?${params}`)
  if (!response.ok) throw new Error(`Place search failed: ${response.status}`)
  const { features } = (await response.json()) as { features: SearchFeature[] }
  return features.map(({ geometry, properties }) => ({
    id: properties.mapbox_id,
    name: properties.name,
    detail: properties.place_formatted ?? '',
    center: geometry.coordinates,
  }))
}

/** Finds a park or address and moves the map there. */
export default function PlaceSearch({ map }: { map: MapboxMap | null }) {
  const [query, setQuery] = useState('')
  const [places, setPlaces] = useState<Place[] | null>(null)
  const [failed, setFailed] = useState(false)

  const search = async (e: FormEvent) => {
    e.preventDefault()
    if (!map || !query.trim()) return
    setFailed(false)
    try {
      setPlaces(await findPlaces(query.trim(), map.getCenter()))
    } catch (error) {
      console.error(error)
      setPlaces(null)
      setFailed(true)
    }
  }

  const go = (place: Place) => {
    map?.jumpTo({ center: place.center, zoom: 18 })
    setPlaces(null)
  }

  return (
    <form className={s.search} role="search" onSubmit={search}>
      <div className={s.searchRow}>
        <div className={s.field}>
          <label className={s.label} htmlFor="place">Find a place</label>
          <input
            id="place"
            type="search"
            className={s.input}
            value={query}
            placeholder="Park or address"
            autoComplete="off"
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button type="submit" className={s.button}>Go</button>
      </div>
      {failed && <p className={s.error} role="alert">Unable to search right now. Try again.</p>}
      {places && !places.length && <p className={s.hint} role="status">No places found.</p>}
      {places && places.length > 0 && (
        <ul className={s.places}>
          {places.map((place) => (
            <li key={place.id}>
              <button type="button" onClick={() => go(place)}>
                {place.name}
                <span>{place.detail}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  )
}
