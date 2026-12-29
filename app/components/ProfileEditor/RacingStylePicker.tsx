'use client'

import { RACING_STYLES } from '../../lib/profile'
import f from '../Form/form.module.css'
import OptionPicker from './OptionPicker'
import s from './RacingStylePicker.module.css'

type Props = {
  id: string
  value: string
  onChange: (value: string) => void
  error?: string
}

const OPTIONS = [
  { value: '', label: 'None' },
  ...RACING_STYLES,
]

export default function RacingStylePicker(props: Props) {
  return (
    <OptionPicker
      {...props}
      name="racing_style"
      label="Racing style"
      options={OPTIONS}
      className={`${f.block} ${s.styles}`}
      optional
    />
  )
}
