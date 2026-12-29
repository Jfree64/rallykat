'use client'

import { useState } from 'react'
import ColorPicker from '../components/ColorPicker'
import { parseColor, type CourseColors } from '../components/CourseMap/course'
import s from './page.module.css'

type Props = {
  colors: CourseColors
  onChange: (colors: CourseColors) => void
}

/** The two colors of the course line. */
export default function ColorFields({ colors, onChange }: Props) {
  // What's typed, which isn't always a color yet.
  const [text, setText] = useState(colors)

  const change = (end: keyof CourseColors, value: string) => {
    setText({ ...text, [end]: value })
    const color = parseColor(value)
    if (color) onChange({ ...colors, [end]: color })
  }

  return (
    <div className={s.colors}>
      <div className={s.color}>
        <span className={s.swatch} style={{ background: colors.start }} />
        <ColorPicker
          label="Color 1"
          value={text.start}
          onChange={(value) => change('start', value)}
          inputClassName={s.input}
          placeholder="Start color (#RRGGBB or name)"
        />
      </div>
      <div className={s.color}>
        <span className={s.swatch} style={{ background: colors.end }} />
        <ColorPicker
          label="Color 2"
          value={text.end}
          onChange={(value) => change('end', value)}
          inputClassName={s.input}
          placeholder="End color (#RRGGBB or name)"
        />
      </div>
    </div>
  )
}
