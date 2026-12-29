import page from './index.module.css'

/** "4–2", read out as "4 won, 2 lost". */
export default function Tally({ wins, losses }: { wins: number; losses: number }) {
  return (
    <>
      <span aria-hidden="true">
        {wins}–{losses}
      </span>
      <span className={page.srOnly}>
        {wins} won, {losses} lost
      </span>
    </>
  )
}
