'use client'

import { useState } from 'react'
import {
  BIKE_BARS,
  BIKE_COLORS,
  BIKE_HARDWARE,
  BIKE_PAINT,
  BIKE_TYPES,
  BIKE_WHEELS,
  getBikeBuild,
  getBikeType,
  logoBackground,
  pickOption,
  type BikeColorField,
  type BikeColumns,
} from '../../lib/bike'
import type { ProfileFormErrors } from '../../lib/profile'
import Bike from '../Bike'
import f from '../Form/form.module.css'
import ColorField from './ColorField'
import LogoField from './LogoField'
import OptionPicker from './OptionPicker'
import s from './BikeBuilder.module.css'

type Props = {
  id: string
  values: Record<keyof BikeColumns | 'color', string>
  onChange: (field: keyof BikeColumns, value: string) => void
  errors: ProfileFormErrors
}

const TYPE_OPTIONS = [
  { value: '', label: 'None' },
  ...BIKE_TYPES.map(({ value, label }) => ({
    value,
    label,
    // eslint-disable-next-line @next/next/no-img-element -- already small
    icon: <img className={s.thumb} src={`/bikes/${value}.png`} alt="" width={72} height={48} loading="lazy" />,
  })),
]

const GLOW_OPTIONS = [
  { value: '', label: 'Off' },
  { value: 'on', label: 'On' },
]

/** Picks a 3D bike, its parts and its colors. */
export default function BikeBuilder({ id, values, onChange, errors }: Props) {
  const [picked, setPicked] = useState<BikeColorField>('bike_frame_color')
  const type = getBikeType(values.bike_type)
  const build = getBikeBuild(values)
  // Not every bike has a separate fork or bars to paint, and underglow has to be on.
  const paintable = type?.paint.filter((field) => field !== 'bike_glow_color' || build?.glow) ?? []
  const painting = paintable.includes(picked) ? picked : 'bike_frame_color'
  const part = BIKE_PAINT[painting]
  // Handlebars and wheels share a row, unless this kind of bike only gives a choice of one.
  const half = [f.block, s.parts, type && type.bars.length > 1 && type.wheels.length > 1 && s.half].filter(Boolean).join(' ')

  function pickType(next: string) {
    onChange('bike_type', next)
    const nextType = getBikeType(next)
    if (!nextType) return
    // Keep the same parts if the new bike comes with them.
    onChange('bike_bars', pickOption(nextType.bars, values.bike_bars))
    onChange('bike_wheels', pickOption(nextType.wheels, values.bike_wheels))
  }

  return (
    <>
      <OptionPicker
        id={`${id}-bike_type`}
        name="bike_type"
        label="3D bike"
        options={TYPE_OPTIONS}
        value={values.bike_type}
        onChange={pickType}
        error={errors.bike_type}
        className={`${f.block} ${s.types}`}
        optional
      />

      {type && build && (
        <>
          <Bike build={build} className={s.viewer} />

          {type.bars.length > 1 ? (
            <OptionPicker
              id={`${id}-bike_bars`}
              name="bike_bars"
              label="Handlebars"
              options={type.bars.map((value) => ({ value, label: BIKE_BARS[value] }))}
              value={build.bars}
              onChange={(v) => onChange('bike_bars', v)}
              error={errors.bike_bars}
              className={half}
            />
          ) : (
            <input type="hidden" name="bike_bars" value={build.bars} />
          )}

          {type.wheels.length > 1 ? (
            <OptionPicker
              id={`${id}-bike_wheels`}
              name="bike_wheels"
              label="Wheels"
              options={type.wheels.map((value) => ({ value, label: BIKE_WHEELS[value] }))}
              value={build.wheels}
              onChange={(v) => onChange('bike_wheels', v)}
              error={errors.bike_wheels}
              className={half}
            />
          ) : (
            <input type="hidden" name="bike_wheels" value={build.wheels} />
          )}

          <OptionPicker
            id={`${id}-bike_hardware`}
            name="bike_hardware"
            label="Hardware"
            options={Object.entries(BIKE_HARDWARE).map(([value, { label, color }]) => ({
              value,
              label,
              icon: <Dot color={color} />,
            }))}
            value={build.hardware}
            onChange={(v) => onChange('bike_hardware', v)}
            error={errors.bike_hardware}
            className={`${f.block} ${s.half} ${s.parts}`}
          />

          <OptionPicker
            id={`${id}-bike_glow`}
            name="bike_glow"
            label="Underglow"
            options={GLOW_OPTIONS}
            value={build.glow ? 'on' : ''}
            onChange={(v) => {
              onChange('bike_glow_color', v && build.colors.glow)
              if (v) setPicked('bike_glow_color')
            }}
            className={`${f.block} ${s.half} ${s.parts}`}
          />

          <OptionPicker
            id={`${id}-bike_part`}
            name="bike_part"
            label="Paint"
            options={paintable.map((field) => ({
              value: field,
              label: BIKE_PAINT[field].label,
              icon: <Dot color={build.colors[BIKE_PAINT[field].material]} />,
            }))}
            value={painting}
            onChange={(v) => setPicked(v as BikeColorField)}
            className={`${f.block} ${s.parts}`}
          />
          <ColorField
            key={painting}
            id={`${id}-${painting}`}
            name="bike_paint"
            label={`${part.label} color`}
            colors={BIKE_COLORS}
            value={build.colors[part.material]}
            onChange={(v) => onChange(painting, v)}
            error={errors[painting]}
          />
          {/* Parts nobody has painted stay blank, so they keep following the defaults. */}
          {type.paint.map((field) => (
            <input key={field} type="hidden" name={field} value={values[field]} />
          ))}

          <LogoField
            id={`${id}-bike_logo`}
            label={`${type.logo} logo`}
            value={build.logo ?? ''}
            background={logoBackground(build)}
            onChange={(v) => onChange('bike_logo', v)}
            error={errors.bike_logo}
          />
        </>
      )}
    </>
  )
}

function Dot({ color }: { color: string }) {
  return <span className={s.dot} style={{ background: color }} aria-hidden="true" />
}
