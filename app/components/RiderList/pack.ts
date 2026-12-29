import { seededRandom } from '../acid/random'

// Lays labels out on a sheet: always in order, every row filled edge to edge, sizes mixed.
//
// It works like setting justified type. From each label there are many ways to fill the next row,
// each with a cost: how badly the sizes suit the riders, and how much the row repeats the one
// above. Only the cheapest few sheets are carried from row to row, and the best one wins.

/** How a sheet is cut at one screen size. Heights are in half rows: a row is 2, a strip 1, a tall label 4. */
export interface SheetSize {
  columns: number
  /** Widths a label can have. The first is narrow: only short names and handles fit. */
  widths: number[]
  /** Widths of a stack of two strips. */
  strips: number[]
  /** Widths of a label two rows tall. */
  talls: number[]
  /** Roughly how many letters of a name fit across one column. */
  letters: number
}

export interface LabelFacts {
  id: string
  /** Letters in the name, and in its longest word. */
  name: number
  word: number
  /** Letters in the handle. */
  handle: number
  photo: boolean
  /** Starts with a cell for the letter of the alphabet, which takes room. */
  tab: boolean
  /** Edges that already have a shape of their own, so can't be cut to fit a neighbor's. */
  leftTaken: boolean
  rightTaken: boolean
  /** Can lose a lower corner. */
  notchable: boolean
}

export interface Placement {
  x: number
  y: number
  width: number
  height: number
  /** Edges cut to interlock with the label next to it. See index.module.css. */
  cuts: Cut[]
}

/**
 * slant: this edge leans at the same angle as Nord's italics, and so does the neighbor's.
 * notch: a tall label missing its lower corner on this side. tuck: the label that fills that corner.
 */
export type Cut = `${'slant' | 'notch' | 'tuck'}${'Left' | 'Right'}`

export interface Sheet {
  placements: Placement[]
  /** What's left of the last row, if anything. */
  rest: Placement | null
}

type Piece = { width: number; kind: 'label' | 'strips' | 'rest' }
type Row = { pieces: Piece[]; cost: number; count: number }
type State = {
  next: number
  y: number
  cost: number
  placed: Placement[]
  rest: Placement | null
  /** Where the row above was cut, to avoid cutting there again. */
  seams: number[]
  /** Where the last tall label was, so the next one goes on the other side. */
  lastTall: number
  /** A tall label standing in this row and the one above. */
  tall: { label: number; x: number; width: number } | null
}

const ROWS_KEPT = 4 // Per number of labels used.
const SHEETS_KEPT = 14

type Taste = 'tall' | 'narrow' | 'wide' | 'strip' | 'medium'

const tasteOf = (roll: number): Taste =>
  roll < 0.18 ? 'tall' : roll < 0.3 ? 'narrow' : roll < 0.5 ? 'wide' : roll < 0.72 ? 'strip' : 'medium'

export function packSheet(labels: LabelFacts[], size: SheetSize): Sheet {
  const { columns } = size
  const narrow = size.widths[0]
  const wide = size.widths[size.widths.length - 1]
  const rolls = labels.map(({ id }) => {
    const random = seededRandom(id)
    return { taste: tasteOf(random()), noise: random() }
  })

  const labelCost = (i: number, width: number, kind: 'label' | 'strip' | 'tall') => {
    const label = labels[i]
    const { taste } = rolls[i]
    const shape: Taste = kind !== 'label' ? kind : width === narrow ? 'narrow' : width === wide ? 'wide' : 'medium'
    // Names have two lines, beside the emoji and, on a strip, the handle.
    const line = width * size.letters * (kind === 'strip' ? 0.42 : 0.75) - (label.tab ? 3 : 0)
    let cost = taste === shape ? 0 : 1
    cost += (Math.max(0, label.word - line) + Math.max(0, label.name - line * 1.8)) * (kind === 'strip' ? 1 : 0.6)
    cost += Math.max(0, label.handle * 0.9 - width * size.letters * 0.62) * 0.3
    // Not too many big ones, or the sheet gets long.
    if (kind === 'label') cost += (0.6 * width) / columns
    if (label.handle > 5 && (shape === 'strip' || shape === 'narrow')) cost += (label.handle - 5) * 0.8
    if (label.photo && (shape === 'strip' || shape === 'narrow')) cost += 4
    return cost
  }

  const canNotch = (tall: number, tallWidth: number, label: number, width: number, tallOnLeft: boolean) =>
    labels[tall].notchable &&
    tallWidth > narrow &&
    width > narrow &&
    !(tallOnLeft ? labels[tall].rightTaken || labels[label].leftTaken : labels[tall].leftTaken || labels[label].rightTaken)

  // The best ways to fill `width` columns starting with label `i`.
  const memo = new Map<number, Row[]>()
  const fill = (i: number, width: number): Row[] => {
    if (width === 0) return [{ pieces: [], cost: 0, count: 0 }]
    if (i >= labels.length) return [{ pieces: [{ width, kind: 'rest' }], cost: width === 1 ? 9 : width * 0.55, count: 0 }]
    const key = i * 64 + width
    const known = memo.get(key)
    if (known) return known

    const rows: Row[] = []
    const add = (piece: Piece, used: number, cost: number) => {
      for (const after of fill(i + used, width - piece.width)) {
        const neighbor = after.pieces[0]
        const same = neighbor && neighbor.kind === piece.kind && neighbor.width === piece.width
        rows.push({
          pieces: [piece, ...after.pieces],
          cost: cost + after.cost + (same ? (piece.kind === 'strips' ? 3 : 0.9) : 0),
          count: used + after.count,
        })
      }
    }
    for (const w of size.widths) {
      if (w <= width) add({ width: w, kind: 'label' }, 1, labelCost(i, w, 'label'))
    }
    if (i + 1 < labels.length) {
      for (const w of size.strips) {
        if (w <= width) {
          add({ width: w, kind: 'strips' }, 2, labelCost(i, w, 'strip') + labelCost(i + 1, w, 'strip'))
        }
      }
    }

    rows.sort((a, b) => a.cost - b.cost)
    const kept = new Map<number, number>()
    const best = rows.filter((row) => {
      const n = kept.get(row.count) ?? 0
      kept.set(row.count, n + 1)
      return n < ROWS_KEPT
    })
    memo.set(key, best)
    return best
  }

  const place = (state: State, row: Row, from: number): State => {
    const placed = [...state.placed]
    const seams: number[] = []
    let rest = state.rest
    let x = from
    for (const { width, kind } of row.pieces) {
      if (x > 1) seams.push(x)
      if (kind === 'rest') rest = { x, y: state.y, width, height: 2, cuts: [] }
      else if (kind === 'label') placed.push({ x, y: state.y, width, height: 2, cuts: [] })
      else {
        placed.push({ x, y: state.y, width, height: 1, cuts: [] })
        placed.push({ x, y: state.y + 1, width, height: 1, cuts: [] })
      }
      x += width
    }
    const repeats = seams.filter((seam) => state.seams.includes(seam)).length
    const noise = state.next < rolls.length ? rolls[state.next].noise * 0.4 : 0
    return {
      next: state.next + row.count,
      y: state.y + 2,
      cost: state.cost + row.cost + repeats * 1.3 + noise,
      placed,
      rest,
      seams,
      lastTall: state.lastTall,
      tall: null,
    }
  }

  let states: State[] = [{ next: 0, y: 1, cost: 0, placed: [], rest: null, seams: [], lastTall: 0, tall: null }]
  const done: State[] = []

  while (states.length > 0) {
    const grown: State[] = []
    for (const state of states) {
      if (state.next >= labels.length && !state.tall) {
        done.push(state)
        continue
      }
      const { tall } = state
      if (tall) {
        // Under the first row beside a tall label: fill the second.
        const onLeft = tall.x === 1
        for (const row of fill(state.next, columns - tall.width)) {
          const beside = place(state, row, onLeft ? tall.width + 1 : 1)
          const piece = onLeft ? row.pieces[0] : row.pieces[row.pieces.length - 1]
          const label = onLeft ? state.next : state.next + row.count - 1
          if (piece.kind === 'label' && canNotch(tall.label, tall.width, label, piece.width, onLeft)) beside.cost -= 2
          grown.push(beside)
        }
        continue
      }
      for (const row of fill(state.next, columns)) grown.push(place(state, row, 1))
      // A tall label has to have something to stand next to.
      if (labels.length - state.next < 3) continue
      for (const width of size.talls) {
        const left = { x: 1, y: state.y, width, height: 4, cuts: [] }
        const start = {
          ...state,
          next: state.next + 1,
          cost: state.cost + labelCost(state.next, width, 'tall') + (state.lastTall === 1 ? 1 : 0),
          lastTall: 1,
          placed: [...state.placed, left],
        }
        for (const row of fill(start.next, columns - width)) {
          grown.push({ ...place(start, row, width + 1), tall: { label: state.next, x: 1, width } })
        }
        // On the right it's read after the first row, so it takes the label after that.
        for (const row of fill(state.next, columns - width)) {
          const i = state.next + row.count
          if (i >= labels.length) continue
          const beside = place(state, row, 1)
          const x = columns - width + 1
          grown.push({
            ...beside,
            next: i + 1,
            cost: beside.cost + labelCost(i, width, 'tall') + (state.lastTall > 1 ? 1 : 0),
            lastTall: x,
            placed: [...beside.placed, { x, y: state.y, width, height: 4, cuts: [] }],
            tall: { label: i, x, width },
          })
        }
      }
    }
    // Sheets differ in how many labels they've used so far, so compare the cost per label.
    grown.sort((a, b) => a.cost / Math.max(a.next, 1) - b.cost / Math.max(b.next, 1))
    states = grown.slice(0, SHEETS_KEPT)
  }

  const best = done.reduce<State | null>((a, b) => (a && a.cost <= b.cost ? a : b), null)
  if (!best) return { placements: [], rest: null }

  // Recut some of the edges between neighbors, so the sheet isn't all straight lines.
  const { placed } = best
  placed.forEach((a, i) => {
    placed.forEach((b, j) => {
      if (b.x !== a.x + a.width) return
      if (a.height === 4 && b.height === 2 && b.y === a.y + 2 && canNotch(i, a.width, j, b.width, true)) {
        a.cuts.push('notchRight')
        b.cuts.push('tuckLeft')
      } else if (b.height === 4 && a.height === 2 && a.y === b.y + 2 && canNotch(j, b.width, i, a.width, false)) {
        b.cuts.push('notchLeft')
        a.cuts.push('tuckRight')
      } else if (
        a.height === 2 &&
        b.height === 2 &&
        a.y === b.y &&
        Math.min(a.width, b.width) > narrow &&
        !labels[i].rightTaken &&
        !labels[j].leftTaken
      ) {
        a.cuts.push('slantRight')
        b.cuts.push('slantLeft')
      }
    })
  })
  return { placements: placed, rest: best.rest }
}
