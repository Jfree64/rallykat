// Dates are plain days (YYYY-MM-DD), which parse as UTC midnight. Format them in UTC too, or
// they show a day early anywhere west of it, like New York.
export const formatDate = (dateString: string) => {
  const date = new Date(dateString)
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}
