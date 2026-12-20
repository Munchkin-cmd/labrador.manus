import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useAuthStore } from '@/store/authStore'
import { Database } from '@/lib/database'

export type CountrySummary = {
  id: number
  name: string
  flag_emoji: string | null
  flag_url: string | null
}

export type RegionSummary = {
  id: string
  name: string
  image_url: string | null
  biome: string | null
  relief: string | null
  is_coast: boolean
  coat_of_arms_source_url: string | null
}

export type WarParticipant = {
  id?: string
  country_id: number
  side: 'attacker' | 'defender' | string
  role: 'primary' | 'ally' | string
  damage_dealt: number
  last_attack_at: string | null
  country: CountrySummary | null
}

export interface War {
  id: string
  attacker_id: number
  defender_id: number
  status: string
  started_at: string
  ends_at: string
  ended_at: string | null
  winner_id: number | null
  winner_side: string | null
  damage_to_attacker: number | null
  damage_to_defender: number | null
  pending_peace_from: number | null
  attacker_region_id: string
  defender_region_id: string
  pledged_region_id: string
  attacker: CountrySummary | null
  defender: CountrySummary | null
  attacker_region: RegionSummary | null
  defender_region: RegionSummary | null
  participants: WarParticipant[]
}

type MilitaryRow = Database['public']['Tables']['military']['Row']
type CombatXPRow = Database['public']['Tables']['combat_xp']['Row']

export type CombatXP = CombatXPRow

export type RpcSimpleResult = {
  success: boolean
  message?: string
  error?: string
}

export type RpcAttackResult = RpcSimpleResult & {
  damage?: number
  attack_id?: string
  money_cost?: number
  food_cost?: number
  water_cost?: number
  oil_cost?: number
  land_border?: boolean
  naval_access?: boolean
}

type AttackItem = {
  unit_type: string
  quantity: number
}

type UnknownRecord = Record<string, unknown>

const AUTO_FINALIZE_HOURS = 12
const AUTO_FINALIZE_CHECK_MS = 5 * 60 * 1000 // 5 min

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null
}

function readString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function readNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const numberValue = Number(value)
    return Number.isFinite(numberValue) ? numberValue : null
  }
  return null
}

function readBoolean(value: unknown): boolean {
  return value === true
}

function parseCountry(value: unknown): CountrySummary | null {
  if (!isRecord(value)) return null

  const id = readNumber(value.id)
  const name = readString(value.name)
  if (id === null || name === null) return null

  return {
    id,
    name,
    flag_emoji: readString(value.flag_emoji),
    flag_url: readString(value.flag_url),
  }
}

function parseRegion(value: unknown): RegionSummary | null {
  if (!isRecord(value)) return null

  const name = readString(value.name)
  if (name === null) return null

  return {
    id: readString(value.id) ?? '',
    name,
    image_url: readString(value.image_url),
    biome: readString(value.biome),
    relief: readString(value.relief),
    is_coast: readBoolean(value.is_coast),
    coat_of_arms_source_url: readString(value.coat_of_arms_source_url),
  }
}

function parseParticipant(value: unknown): WarParticipant | null {
  if (!isRecord(value)) return null

  const countryId = readNumber(value.country_id)
  const side = readString(value.side)
  const role = readString(value.role)
  if (countryId === null || side === null || role === null) return null

  return {
    id: readString(value.id) ?? undefined,
    country_id: countryId,
    side,
    role,
    damage_dealt: readNumber(value.damage_dealt) ?? 0,
    last_attack_at: readString(value.last_attack_at),
    country: parseCountry(value.country),
  }
}

function parseWar(value: unknown): War | null {
  if (!isRecord(value)) return null

  const id = readString(value.id)
  const attackerId = readNumber(value.attacker_id)
  const defenderId = readNumber(value.defender_id)
  const status = readString(value.status)
  const startedAt = readString(value.started_at)
  const endsAt = readString(value.ends_at)
  const attackerRegionId = readString(value.attacker_region_id)
  const defenderRegionId = readString(value.defender_region_id)
  const pledgedRegionId = readString(value.pledged_region_id)

  if (
    id === null ||
    attackerId === null ||
    defenderId === null ||
    status === null ||
    startedAt === null ||
    endsAt === null ||
    attackerRegionId === null ||
    defenderRegionId === null ||
    pledgedRegionId === null
  ) {
    return null
  }

  const rawParticipants = Array.isArray(value.participants) ? value.participants : []

  return {
    id,
    attacker_id: attackerId,
    defender_id: defenderId,
    status,
    started_at: startedAt,
    ends_at: endsAt,
    ended_at: readString(value.ended_at),
    winner_id: readNumber(value.winner_id),
    winner_side: readString(value.winner_side),
    damage_to_attacker: readNumber(value.damage_to_attacker),
    damage_to_defender: readNumber(value.damage_to_defender),
    pending_peace_from: readNumber(value.pending_peace_from),
    attacker_region_id: attackerRegionId,
    defender_region_id: defenderRegionId,
    pledged_region_id: pledgedRegionId,
    attacker: parseCountry(value.attacker),
    defender: parseCountry(value.defender),
    attacker_region: parseRegion(value.attacker_region),
    defender_region: parseRegion(value.defender_region),
    participants: rawParticipants
      .map((participant) => parseParticipant(participant))
      .filter((participant): participant is WarParticipant => participant !== null),
  }
}

function parseRpcResult(value: unknown): RpcSimpleResult {
  if (!isRecord(value) || typeof value.success !== 'boolean') {
    return { success: false, error: 'Resposta inválida do servidor.' }
  }

  const result: RpcSimpleResult = { success: value.success }
  const message = readString(value.message)
  const error = readString(value.error)
  if (message !== null) result.message = message
  if (error !== null) result.error = error
  return result
}

function parseAttackResult(value: unknown): RpcAttackResult {
  const base = parseRpcResult(value)
  if (!isRecord(value)) return base

  const result: RpcAttackResult = { ...base }
  const attackId = readString(value.attack_id)
  const damage = readNumber(value.damage)
  const moneyCost = readNumber(value.money_cost)
  const foodCost = readNumber(value.food_cost)
  const waterCost = readNumber(value.water_cost)
  const oilCost = readNumber(value.oil_cost)

  if (attackId !== null) result.attack_id = attackId
  if (damage !== null) result.damage = damage
  if (moneyCost !== null) result.money_cost = moneyCost
  if (foodCost !== null) result.food_cost = foodCost
  if (waterCost !== null) result.water_cost = waterCost
  if (oilCost !== null) result.oil_cost = oilCost
  if (typeof value.land_border === 'boolean') result.land_border = value.land_border
  if (typeof value.naval_access === 'boolean') result.naval_access = value.naval_access
  return result
}

/**
 * Verifica guerras em `awaiting_resolution` há mais de 12h e finaliza automaticamente:
 * - winner_side === 'attacker' → finalize_war_annex
 * - winner_side === 'defender' → finalize_war_indemnity
 *
 * Roda uma vez por chamada. O `useWar` chama isso periodicamente enquanto montado.
 */
async function autoFinalizeStaleWars(): Promise<void> {
  const cutoff = new Date(Date.now() - AUTO_FINALIZE_HOURS * 60 * 60 * 1000).toISOString()

  // Pega guerras em awaiting_resolution cujo started_at é anterior ao cutoff.
  // (ends_at costuma ser o fim do período de votação; usamos started_at + 12h como
  //  proxy conservador — se a guerra começou há mais de 12h e ainda está em awaiting, finaliza.)
  const { data, error } = await supabase
    .from('wars')
    .select('id, winner_side, started_at')
    .eq('status', 'awaiting_resolution')
    .lt('started_at', cutoff)
    .limit(50)

  if (error || !Array.isArray(data) || data.length === 0) return

  for (const row of data as { id: string; winner_side: string | null; started_at: string | null }[]) {
    if (row.winner_side === 'attacker') {
      const { error: rpcErr } = await supabase.rpc('finalize_war_annex', { p_war_id: row.id })
      if (rpcErr) console.error('[useWar] auto-finalize annex falhou:', row.id, rpcErr.message)
    } else if (row.winner_side === 'defender') {
      const { error: rpcErr } = await supabase.rpc('finalize_war_indemnity', { p_war_id: row.id })
      if (rpcErr) console.error('[useWar] auto-finalize indemnity falhou:', row.id, rpcErr.message)
    }
  }
}

export function useWar() {
  const { country } = useAuthStore()
  const [myWars, setMyWars] = useState<War[]>([])
  const [worldWars, setWorldWars] = useState<War[]>([])
  const [endedWars, setEndedWars] = useState<War[]>([])
  const [military, setMilitary] = useState<MilitaryRow | null>(null)
  const [combatXP, setCombatXP] = useState<CombatXP | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchingRef = useRef(false)
  const lastLoadedIdRef = useRef<number | null>(null)

  const fetchAll = useCallback(async (isBackground = false, force = false) => {
    if (!country?.id) {
      setMyWars([])
      setWorldWars([])
      setEndedWars([])
      setMilitary(null)
      setCombatXP(null)
      setLoading(false)
      return
    }

    if (!force && (fetchingRef.current || lastLoadedIdRef.current === country.id)) return

    fetchingRef.current = true
    if (!isBackground) setLoading(true)
    setError(null)

    try {
      // Antes de buscar, tenta finalizar guerras presas há >12h (best effort).
      await autoFinalizeStaleWars()

      const selectQuery = `
        *,
        attacker:countries!wars_attacker_id_fkey(id, name, flag_emoji, flag_url),
        defender:countries!wars_defender_id_fkey(id, name, flag_emoji, flag_url),
        attacker_region:regions!wars_attacker_region_id_fkey(id, name, image_url, biome, relief, is_coast, coat_of_arms_source_url),
        defender_region:regions!wars_defender_region_id_fkey(id, name, image_url, biome, relief, is_coast, coat_of_arms_source_url),
        participants:war_participants(
          id,
          country_id,
          side,
          role,
          damage_dealt,
          last_attack_at,
          country:countries(id, name, flag_emoji, flag_url)
        )
      `

      const [activeResponse, endedResponse, militaryResponse, combatResponse] = await Promise.all([
        supabase
          .from('wars')
          .select(selectQuery)
          .in('status', ['active', 'awaiting_resolution'])
          .order('started_at', { ascending: false }),
        supabase
          .from('wars')
          .select(selectQuery)
          .in('status', ['ended', 'peace'])
          .order('started_at', { ascending: false })
          .limit(50),
        supabase.from('military').select('*').eq('country_id', country.id).maybeSingle(),
        supabase.from('combat_xp').select('*').eq('country_id', country.id).maybeSingle(),
      ])

      const responseError = activeResponse.error ?? endedResponse.error ?? militaryResponse.error ?? combatResponse.error
      if (responseError) throw responseError

      const activeWars = (activeResponse.data ?? [])
        .map((war) => parseWar(war))
        .filter((war): war is War => war !== null)
      const endedWarsData = (endedResponse.data ?? [])
        .map((war) => parseWar(war))
        .filter((war): war is War => war !== null)

      const myWarsFiltered = activeWars.filter((war) =>
        war.attacker_id === Number(country.id) ||
        war.defender_id === Number(country.id) ||
        war.participants.some((participant) => participant.country_id === Number(country.id))
      )

      setMyWars(myWarsFiltered)
      setWorldWars(activeWars.slice(0, 20))
      setEndedWars(endedWarsData)
      setMilitary(militaryResponse.data ?? null)
      setCombatXP(combatResponse.data ?? null)
      lastLoadedIdRef.current = Number(country.id)
    } catch (caughtError: unknown) {
      const message = caughtError instanceof Error ? caughtError.message : 'Erro ao carregar guerras.'
      console.error('Erro ao buscar dados de guerra:', caughtError)
      setError(message)
    } finally {
      setLoading(false)
      fetchingRef.current = false
    }
  }, [country?.id])

  useEffect(() => {
    if (!country?.id) {
      setMyWars([])
      setWorldWars([])
      setEndedWars([])
      setMilitary(null)
      setCombatXP(null)
      setLoading(false)
      return
    }

    void fetchAll(false, true)
    const interval = window.setInterval(() => void fetchAll(true, true), 10000)
    const onFocus = () => void fetchAll(true, true)
    window.addEventListener('focus', onFocus)

    return () => {
      window.clearInterval(interval)
      window.removeEventListener('focus', onFocus)
    }
  }, [country?.id, fetchAll])

  // ✅ Auto-finalize periódico (a cada 5 min), independente do fetchAll
  useEffect(() => {
    if (!country?.id) return
    const interval = window.setInterval(() => {
      void autoFinalizeStaleWars().then(() => fetchAll(true, true))
    }, AUTO_FINALIZE_CHECK_MS)
    return () => window.clearInterval(interval)
  }, [country?.id, fetchAll])

  async function declareWar(
    targetId: number,
    attackerRegionId: string,
    defenderRegionId: string,
    pledgedRegionId: string,
  ): Promise<RpcSimpleResult> {
    if (!country?.id) return { success: false, error: 'País não encontrado.' }

    const { data, error: rpcError } = await supabase.rpc('declare_war', {
      p_attacker_id: Number(country.id),
      p_defender_id: targetId,
      p_attacker_region_id: attackerRegionId,
      p_defender_region_id: defenderRegionId,
      p_pledged_region_id: pledgedRegionId,
    })

    if (rpcError) return { success: false, error: rpcError.message }
    await fetchAll(true, true)
    return parseRpcResult(data)
  }

  async function attack(warId: string, items: AttackItem[]): Promise<RpcAttackResult> {
    if (!country?.id) return { success: false, error: 'País não encontrado.' }

    const war = myWars.find((item) => item.id === warId) ?? worldWars.find((item) => item.id === warId)
    if (!war) return { success: false, error: 'Guerra não encontrada.' }

    const isAttacker = war.attacker_id === Number(country.id)
    const originRegionId = isAttacker ? war.attacker_region_id : war.defender_region_id
    const targetRegionId = isAttacker ? war.defender_region_id : war.attacker_region_id

    const { data, error: rpcError } = await supabase.rpc('send_attack', {
      p_war_id: warId,
      p_country_id: Number(country.id),
      p_origin_region_id: originRegionId,
      p_target_region_id: targetRegionId,
      p_items: items,
    })

    if (rpcError) return { success: false, error: rpcError.message }
    await fetchAll(true, true)
    return parseAttackResult(data)
  }

  async function proposePeace(warId: string, message = 'Proposta de acordo de paz.'): Promise<RpcSimpleResult> {
    if (!country?.id) return { success: false, error: 'País não encontrado.' }
    const { data, error: rpcError } = await supabase.rpc('propose_peace', {
      p_war_id: warId,
      p_country_id: Number(country.id),
      p_message: message,
    })
    if (rpcError) return { success: false, error: rpcError.message }
    await fetchAll(true, true)
    return parseRpcResult(data)
  }

  async function respondPeace(warId: string, accept: boolean): Promise<RpcSimpleResult> {
    if (!country?.id) return { success: false, error: 'País não encontrado.' }
    const { data, error: rpcError } = await supabase.rpc('respond_peace', {
      p_war_id: warId,
      p_country_id: Number(country.id),
      p_accept: accept,
    })
    if (rpcError) return { success: false, error: rpcError.message }
    await fetchAll(true, true)
    return parseRpcResult(data)
  }

  async function proposeJoinWar(warId: string, side: 'attacker' | 'defender', targetCountryId: number): Promise<RpcSimpleResult> {
    if (!country?.id) return { success: false, error: 'País não encontrado.' }

    const { data: existingParticipant, error: participantError } = await supabase
      .from('war_participants')
      .select('id')
      .eq('war_id', warId)
      .eq('country_id', Number(country.id))
      .maybeSingle()

    if (participantError) return { success: false, error: participantError.message }
    if (existingParticipant) return { success: false, error: 'Você já é participante desta guerra.' }

    const { error: lawError } = await supabase.from('laws').insert({
      country_id: Number(country.id),
      law_catalog_id: 11,
      status: 'active',
      approved_at: new Date().toISOString(),
      forced_approval: false,
      data: { target_war_id: warId, target_text: side, target_country_id: targetCountryId },
    })

    if (lawError) return { success: false, error: lawError.message }
    await fetchAll(true, true)
    return { success: true, message: `Proposta enviada para lutar pelo lado ${side === 'attacker' ? 'atacante' : 'defensor'}.` }
  }

  async function leaveWar(warId: string): Promise<RpcSimpleResult> {
    if (!country?.id) return { success: false, error: 'País não encontrado.' }
    const { data, error: rpcError } = await supabase.rpc('leave_war', {
      p_war_id: warId,
      p_country_id: Number(country.id),
    })
    if (rpcError) return { success: false, error: rpcError.message }
    await fetchAll(true, true)
    return parseRpcResult(data)
  }

  async function annexRegion(warId: string): Promise<RpcSimpleResult> {
    if (!country?.id) return { success: false, error: 'País não encontrado.' }
    const { data, error: rpcError } = await supabase.rpc('finalize_war_annex', { p_war_id: warId })
    if (rpcError) return { success: false, error: rpcError.message }
    await fetchAll(true, true)
    return parseRpcResult(data)
  }

  return {
    myWars,
    worldWars,
    endedWars,
    military,
    combatXP,
    loading,
    error,
    declareWar,
    attack,
    proposePeace,
    respondPeace,
    proposeJoinWar,
    leaveWar,
    annexRegion,
    refetch: () => fetchAll(false, true),
  }
}