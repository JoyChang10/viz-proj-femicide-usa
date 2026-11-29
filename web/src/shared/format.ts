export const number = (n: number) => n.toLocaleString('en-US')

export function formatDate(value: string | null, detail: string | null): string {
  if (!value) return 'Not documented'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const options: Intl.DateTimeFormatOptions = { timeZone: 'UTC', year: 'numeric' }
  if (!detail?.includes('YEAR')) options.month = 'long'
  if (!detail?.includes('YEAR') && !detail?.includes('MONTH')) options.day = 'numeric'
  return new Intl.DateTimeFormat('en-US', options).format(date)
}
