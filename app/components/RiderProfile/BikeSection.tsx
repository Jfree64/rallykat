import { BIKE_BARS, getBikeType, type BikeBuild, type describeGear } from '../../lib/bike'
import Fit from '../acid/Fit'
import Bike from '../Bike'
import Drivetrain from './Drivetrain'
import SectionTitle from './SectionTitle'
import page from './index.module.css'
import s from './BikeSection.module.css'

type Props = {
  build: BikeBuild
  brand?: string
  model?: string
  gear: ReturnType<typeof describeGear>
  chainring: number | null
  cog: number | null
}

export default function BikeSection({ build, brand, model, gear, chainring, cog }: Props) {
  const type = getBikeType(build.type)!
  // The other parts are only for looks. Bars that come one way on this kind of bike aren't worth listing.
  const specs = [
    { label: 'Kind', value: type.label },
    brand && { label: 'Brand', value: brand },
    model && { label: 'Model', value: model },
    type.bars.length > 1 && { label: 'Handlebars', value: BIKE_BARS[build.bars] },
  ].filter(Boolean) as { label: string; value: string }[]

  return (
    <section className={page.section} aria-labelledby="rider-bike">
      <SectionTitle id="rider-bike">Bike</SectionTitle>
      <div className={s.bike}>
        <Bike build={build} autoSpin className={s.stage} />
        <dl className={s.specs}>
          {gear && (
            <div className={s.gear}>
              <dt>Gear ratio</dt>
              <dd>
                <Fit wide={20} narrow={20}>
                  {gear.ratio}
                </Fit>{' '}
                <span className={s.teeth}>{gear.teeth}</span>
                {chainring && cog && <Drivetrain chainring={chainring} cog={cog} className={s.drivetrain} />}
              </dd>
            </div>
          )}
          {specs.map((spec) => (
            <div key={spec.label} className={s.spec}>
              <dt>{spec.label}</dt>
              <dd>{spec.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
