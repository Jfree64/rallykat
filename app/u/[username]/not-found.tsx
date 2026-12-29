import NotFound from '../../components/NotFound'

// No rider, so no color.
export default function RiderNotFound() {
  return <NotFound title="Profile not found" text="Check the link and try again." href="/players" link="Browse players" />
}
