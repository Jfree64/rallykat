// Sorts the Studio's one-line event info ("@ PULASKI PLAYGROUND. REG OPENS AT 8 PM. AGES 4+.")
// into the parts of the label on the homepage. Anything it doesn't recognize is kept as it is.

export interface EventInfo {
  venue: string | null
  /** "Reg opens at" / "8 PM" */
  times: { label: string; value: string }[]
  /** "Ages" / "4+" */
  ages: string | null
  other: string[]
}

export function parseEventInfo(info: string): EventInfo {
  const result: EventInfo = { venue: null, times: [], ages: null, other: [] }
  // A period after "P.M" isn't the end of a sentence. No lookbehind: Safari before 16.4 can't read it.
  const parts = info
    .replace(/([^.\s]{2})\.(?=\s|$)/g, '$1\n')
    .split(/\n+/)
    .map((part) => part.trim())
    .filter(Boolean)

  for (const part of parts) {
    const time = part.match(/^(.+?\s+at)\s+(\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?)$/i)
    const ages = part.match(/^ages?\s+(\d{1,2}(?:\s*[-–]\s*\d{1,2}|\+))$/i)
    if (part.startsWith('@') && !result.venue) result.venue = part.slice(1).trim()
    else if (time) result.times.push({ label: time[1], value: time[2] })
    else if (ages && !result.ages) result.ages = ages[1]
    else result.other.push(part)
  }
  return result
}
