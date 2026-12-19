// Parsers/type guards para dados da ONU.
// Nenhum `any` ou `as unknown as` aqui.

export type VoteValue = 'in_favour' | 'against' | 'abstention'
export type Status = 'open' | 'approved' | 'rejected' | 'vetoed' | 'tied'

export interface CountryLite {
  id: number
  name: string
  flag_emoji: string | null
  flag_url: string | null
  slug: string | null
}

export interface Resolution {
  id: string
  number: number
  title: string
  description: string
  author_country_id: number
  duration_minutes: number
  voting_ends_at: string
  status: Status
  vetoed_by_country_id: number | null
  closed_at: string | null
  created_at: string
  author: CountryLite | null
  vetoed_by: CountryLite | null
}

export interface VoteRow {
  vote: VoteValue
  country_id: number
  country: CountryLite | null
}

export interface MyStatus {
  is_p5: boolean
  cooldown_until: string | null
}

export interface RpcResult {
  success: boolean
  error?: string
  message?: string
  resolution_id?: string
  number?: number
  vetoed?: boolean
}

export interface VoteCountRow {
  resolution_id: string
  vote: string
}

export interface MyVoteRow {
  resolution_id: string
  vote: string
}

// ─── Guards primitivos ─────────────────────────────────────
export function isVoteValue(v: unknown): v is VoteValue {
  return v === 'in_favour' || v === 'against' || v === 'abstention'
}

export function isStatus(v: unknown): v is Status {
  return v === 'open' || v === 'approved' || v === 'rejected' || v === 'vetoed' || v === 'tied'
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function asStringOrNull(v: unknown): string | null {
  return typeof v === 'string' ? v : null
}

function asNumberOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

// ─── Parsers de entidade ────────────────────────────────────
export function parseCountryLite(v: unknown): CountryLite | null {
  if (!isRecord(v)) return null
  const id = asNumberOrNull(v.id)
  if (id === null || typeof v.name !== 'string') return null
  return {
    id,
    name: v.name,
    flag_emoji: asStringOrNull(v.flag_emoji),
    flag_url: asStringOrNull(v.flag_url),
    slug: asStringOrNull(v.slug),
  }
}

export function parseResolution(v: unknown): Resolution | null {
  if (!isRecord(v)) return null
  const id = asStringOrNull(v.id)
  const number = asNumberOrNull(v.number)
  const title = asStringOrNull(v.title)
  const description = asStringOrNull(v.description)
  const authorId = asNumberOrNull(v.author_country_id)
  const duration = asNumberOrNull(v.duration_minutes)
  const votingEnds = asStringOrNull(v.voting_ends_at)
  const createdAt = asStringOrNull(v.created_at)
  if (
    id === null || number === null || title === null || description === null ||
    authorId === null || duration === null || votingEnds === null ||
    createdAt === null || !isStatus(v.status)
  ) return null

  return {
    id, number, title, description,
    author_country_id: authorId,
    duration_minutes: duration,
    voting_ends_at: votingEnds,
    status: v.status,
    vetoed_by_country_id: asNumberOrNull(v.vetoed_by_country_id),
    closed_at: asStringOrNull(v.closed_at),
    created_at: createdAt,
    author: parseCountryLite(v.author),
    vetoed_by: parseCountryLite(v.vetoed_by),
  }
}

export function parseResolutionList(v: unknown): Resolution[] {
  if (!Array.isArray(v)) return []
  const out: Resolution[] = []
  for (const item of v) {
    const parsed = parseResolution(item)
    if (parsed) out.push(parsed)
  }
  return out
}

export function parseVoteRow(v: unknown): VoteRow | null {
  if (!isRecord(v)) return null
  const countryId = asNumberOrNull(v.country_id)
  if (countryId === null || !isVoteValue(v.vote)) return null
  return {
    vote: v.vote,
    country_id: countryId,
    country: parseCountryLite(v.country),
  }
}

export function parseVoteRows(v: unknown): VoteRow[] {
  if (!Array.isArray(v)) return []
  const out: VoteRow[] = []
  for (const item of v) {
    const parsed = parseVoteRow(item)
    if (parsed) out.push(parsed)
  }
  return out
}

export function parseVoteCountRows(v: unknown): VoteCountRow[] {
  if (!Array.isArray(v)) return []
  const out: VoteCountRow[] = []
  for (const item of v) {
    if (!isRecord(item)) continue
    const resolutionId = asStringOrNull(item.resolution_id)
    const vote = asStringOrNull(item.vote)
    if (resolutionId === null || vote === null) continue
    out.push({ resolution_id: resolutionId, vote })
  }
  return out
}

export function parseMyStatus(v: unknown): MyStatus {
  if (!isRecord(v)) return { is_p5: false, cooldown_until: null }
  return {
    is_p5: v.is_p5 === true,
    cooldown_until: asStringOrNull(v.cooldown_until),
  }
}

export function parseCouncilRows(v: unknown): CountryLite[] {
  if (!Array.isArray(v)) return []
  const out: CountryLite[] = []
  for (const item of v) {
    if (!isRecord(item)) continue
    const parsed = parseCountryLite(item.country)
    if (parsed) out.push(parsed)
  }
  return out
}

export function parseRpcResult(v: unknown): RpcResult {
  if (!isRecord(v)) return { success: false, error: 'Resposta inválida do servidor.' }
  const result: RpcResult = { success: v.success === true }
  if (typeof v.error === 'string') result.error = v.error
  if (typeof v.message === 'string') result.message = v.message
  if (typeof v.resolution_id === 'string') result.resolution_id = v.resolution_id
  if (typeof v.number === 'number') result.number = v.number
  if (typeof v.vetoed === 'boolean') result.vetoed = v.vetoed
  return result
}

export function isValidEmoji(v?: string | null): boolean {
  if (!v) return false
  return /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(v)
}

export function formatResolutionNumber(n: number): string {
  return `UN-RES-${String(n).padStart(3, '0')}`
}

export function formatTimeLeft(ms: number): string {
  if (ms <= 0) return '00:00'
  const total = Math.floor(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`
  return `${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`
}