type Props = { chainring: number; cog: number; className?: string }

const PITCH = 4 // One tooth and one gap, measured around the rim.

/** The rider's gear, drawn to scale: every tooth on the chainring and the cog, joined by the chain. */
export default function Drivetrain({ chainring, cog, className }: Props) {
  const radius = (teeth: number) => (teeth * PITCH) / (Math.PI * 2)
  const big = radius(chainring)
  const small = radius(cog)
  const reach = big + small + 34
  const rim = PITCH / 2 // From the middle of a tooth to its tip.
  const height = (big + rim * 2) * 2
  const left = big + rim * 2
  // The chain touches both rims where the line from their middles turns by this much.
  const lean = Math.acos((big - small) / reach)
  const [dx, dy] = [Math.cos(lean), Math.sin(lean)]
  const chain = (side: 1 | -1) =>
    `M${left + dx * (big + rim)} ${side * dy * (big + rim)}L${left + reach + dx * (small + rim)} ${side * dy * (small + rim)}`

  const gear = (x: number, r: number, teeth: number) => (
    <g transform={`translate(${x} 0)`}>
      <circle r={r} strokeWidth={PITCH} strokeDasharray={`${PITCH / 2}`} />
      <circle r={r - PITCH / 2} strokeWidth={1.2} />
      {/* The hole in the middle. */}
      <circle r={Math.max(1.4, teeth / 14)} fill="currentColor" stroke="none" />
    </g>
  )

  return (
    <svg
      className={className}
      viewBox={`0 ${-height / 2} ${left + reach + small + rim * 2} ${height}`}
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {gear(left, big, chainring)}
      {gear(left + reach, small, cog)}
      <path d={chain(1) + chain(-1)} strokeWidth={1.6} strokeDasharray={`${PITCH * 0.7} ${PITCH * 0.3}`} />
    </svg>
  )
}
