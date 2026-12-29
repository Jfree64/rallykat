'use client'

import { useEffect, useRef } from 'react'
import CoursePlan from '../components/CourseMap/CoursePlan'
import type { CourseShape } from '../lib/courseShape'
import s from './page.module.css'

export interface IndexItem {
  key: string
  group: string
  name: string
  shape: CourseShape | null
}

// Room for the group's name, which sticks to the edge.
const GROUP_NAME = 48

type Props = {
  items: IndexItem[]
  selectedKey: string | undefined
  onSelect: (key: string) => void
}

/** Every course by its shape. A grid beside the map, or a strip to swipe on phones. */
export default function CourseIndex({ items, selectedKey, onSelect }: Props) {
  const ref = useRef<HTMLFieldSetElement>(null)
  const groups = [...new Set(items.map(({ group }) => group))]

  // Brings a course that was just drawn or uploaded into view, without scrolling the whole console.
  useEffect(() => {
    const index = ref.current
    const course = index?.querySelector('input:checked')?.closest('label')
    if (!index || !course) return
    const [view, cell] = [index.getBoundingClientRect(), course.getBoundingClientRect()]
    if (cell.top < view.top + GROUP_NAME || cell.bottom > view.bottom) index.scrollTop += cell.top - view.top - GROUP_NAME
    if (cell.left < view.left + GROUP_NAME || cell.right > view.right) index.scrollLeft += cell.left - view.left - GROUP_NAME
  }, [selectedKey])

  return (
    <fieldset ref={ref} className={s.index}>
      <legend className={s.srOnly}>Course</legend>
      {groups.map((group) => (
        <div key={group} className={s.group} role="group" aria-label={group}>
          <p className={s.groupName} aria-hidden="true">
            <span>{group}</span>
          </p>
          {items
            .filter((item) => item.group === group)
            .map(({ key, name, shape }) => (
              <label key={key} className={s.course}>
                <input
                  type="radio"
                  name="course"
                  value={key}
                  checked={key === selectedKey}
                  onChange={() => onSelect(key)}
                />
                <span className={s.face}>
                  {shape && <CoursePlan shape={shape} />}
                  <span className={s.courseName}>{name}</span>
                </span>
              </label>
            ))}
        </div>
      ))}
    </fieldset>
  )
}
