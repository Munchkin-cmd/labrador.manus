const NUMBER_SUFFIXES = [
  { value: 1e33, symbol: 'D' },  // Decilhão
  { value: 1e30, symbol: 'N' },  // Nonilhão
  { value: 1e27, symbol: 'O' },  // Octilhão
  { value: 1e24, symbol: 'Sp' }, // Septilhão
  { value: 1e21, symbol: 'Sx' }, // Sextilhão
  { value: 1e18, symbol: 'Qi' }, // Quintilhão
  { value: 1e15, symbol: 'Q' },  // Quatrilhão
  { value: 1e12, symbol: 'T' },  // Trilhão
  { value: 1e9, symbol: 'B' },   // Bilhão
  { value: 1e6, symbol: 'M' },   // Milhão
]

const integerFormatter = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 0,
})

const compactFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

function formatBaseNumber(value: number): string {
  if (!Number.isFinite(value)) return '0'
  return integerFormatter.format(Math.round(value))
}

function formatAbbreviatedNumber(value: number): string {
  if (!Number.isFinite(value)) return '0'

  const absoluteValue = Math.abs(value)
  const tier = NUMBER_SUFFIXES.find(
    (item) => absoluteValue >= item.value,
  )

  if (!tier) {
    return formatBaseNumber(value)
  }

  const formattedValue = compactFormatter.format(value / tier.value)

  return `${formattedValue}${tier.symbol}`
}

export function formatMoney(value: number): string {
  if (!Number.isFinite(value)) return '$0'

  return `$${formatAbbreviatedNumber(value)}`
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '0'

  return formatAbbreviatedNumber(value)
}

export function formatPopulation(value: number): string {
  if (!Number.isFinite(value)) return '0 hab'

  return `${formatAbbreviatedNumber(value)} hab`
}

export function formatTime(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const diff = Math.floor(
    (now.getTime() - date.getTime()) / 1000,
  )

  if (diff < 60) return 'agora'
  if (diff < 3600) return `${Math.floor(diff / 60)}m`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`

  return `${Math.floor(diff / 86400)}d`
}