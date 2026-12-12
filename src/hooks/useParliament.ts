'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useAuthStore } from '@/store/authStore'

export type JsonPrimitive = string | number | boolean | null
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[]
export type JsonObject = { [key: string]: JsonValue | undefined }

export interface Parliament {
  id: string
  country_id: number
  coalition_seats: number
  opposition_seats: number
  total_seats: number
  last_election_at: string
  last_random_at: string
  election_type: 'trust' | 'random'
  updated_at: string
  coalition_name?: string
  opposition_name?: string
}

export interface Law {
  id: string
  country_id: number
  law_catalog_id: number
  status: 'active' | 'revoked'
  approved_at: string | null
  revoked_at: string | null
  created_at: string
  forced_approval: boolean
  data: JsonValue | null
  law_catalog: {
    id: number
    name: string
    description: string
    requires_parliament: boolean
  } | null
}

export interface LawCatalog {
  id: number
  name: string
  description: string
  requires_parliament: boolean
}

export interface LawTarget {
  text?: string
  warId?: string
  countryId?: number
  regionId?: string
  enemyRegionId?: string
  buildingType?: string
  quantity?: number
  taxType?: string
  taxValue?: number
}

export interface ForceCost {
  money: number
  gold: number
  food: number
  oil: number
  governability: number
}

export interface LawResult {
  success: boolean
  message?: string
  error?: string
  requiresForce?: boolean
  forceCost?: ForceCost
}

interface EconomyBalance {
  money: number
  gold: number
  food: number
  oil: number
}

interface CountryGovernability {
  governability: number
}

interface LawParameters extends JsonObject {
  target_country_id: number | null
  target_region_id: string | null
  target_enemy_region_id: string | null
  target_war_id: string | null
  target_text: string | null
  target_tax_type: string | null
  target_tax_value: number | null
  target_building_type: string | null
  target_quantity: number | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function asBoolean(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null
}

function parseParliament(value: unknown): Parliament | null {
  if (!isRecord(value)) return null

  const id = asString(value.id)
  const countryId = asNumber(value.country_id)
  
  // ✅ BLINDAGEM: Valores padrão se vierem nulos do banco
  const coalitionSeats = asNumber(value.coalition_seats) ?? 0
  const oppositionSeats = asNumber(value.opposition_seats) ?? 0
  const totalSeats = asNumber(value.total_seats) ?? 100
  const electionType = (value.election_type === 'trust' || value.election_type === 'random') 
    ? value.election_type 
    : 'trust'
  
  const now = new Date().toISOString()
  const lastElectionAt = asString(value.last_election_at) || now
  const lastRandomAt = asString(value.last_random_at) || now
  const updatedAt = asString(value.updated_at) || now

  if (!id || countryId === null) {
    return null
  }

  const coalitionName = asString(value.coalition_name)
  const oppositionName = asString(value.opposition_name)

  return {
    id,
    country_id: countryId,
    coalition_seats: coalitionSeats,
    opposition_seats: oppositionSeats,
    total_seats: totalSeats,
    last_election_at: lastElectionAt,
    last_random_at: lastRandomAt,
    election_type: electionType,
    updated_at: updatedAt,
    ...(coalitionName !== null ? { coalition_name: coalitionName } : {}),
    ...(oppositionName !== null ? { opposition_name: oppositionName } : {}),
  }
}

function parseLawCatalog(value: unknown): LawCatalog | null {
  if (!isRecord(value)) return null

  const id = asNumber(value.id)
  const name = asString(value.name)
  const description = asString(value.description)
  const requiresParliament = asBoolean(value.requires_parliament)

  if (id === null || name === null || description === null || requiresParliament === null) {
    return null
  }

  return {
    id,
    name,
    description,
    requires_parliament: requiresParliament,
  }
}

function parseLaw(value: unknown): Law | null {
  if (!isRecord(value)) return null

  const id = asString(value.id)
  const countryId = asNumber(value.country_id)
  const lawCatalogId = asNumber(value.law_catalog_id)
  const status = value.status
  const approvedAt = value.approved_at === null ? null : asString(value.approved_at)
  const revokedAt = value.revoked_at === null ? null : asString(value.revoked_at)
  const createdAt = asString(value.created_at)
  const forcedApproval = asBoolean(value.forced_approval)

  if (
    !id || countryId === null || lawCatalogId === null ||
    (status !== 'active' && status !== 'revoked') ||
    !createdAt || forcedApproval === null
  ) {
    return null
  }

  const catalog = parseLawCatalog(value.law_catalog)

  return {
    id,
    country_id: countryId,
    law_catalog_id: lawCatalogId,
    status,
    approved_at: approvedAt,
    revoked_at: revokedAt,
    created_at: createdAt,
    forced_approval: forcedApproval,
    data: isJsonValue(value.data) ? value.data : null,
    law_catalog: catalog,
  }
}

function isJsonValue(value: unknown): value is JsonValue {
  if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return true
  }

  if (Array.isArray(value)) {
    return value.every(item => isJsonValue(item))
  }

  if (isRecord(value)) {
    return Object.values(value).every(item => item === undefined || isJsonValue(item))
  }

  return false
}

function parseLawResult(value: unknown): LawResult {
  if (!isRecord(value) || typeof value.success !== 'boolean') {
    return { success: false, error: 'Resposta inválida do servidor.' }
  }

  const result: LawResult = {
    success: value.success,
  }

  const message = asString(value.message)
  const error = asString(value.error)
  const requiresForce = asBoolean(value.requiresForce)

  if (message !== null) result.message = message
  if (error !== null) result.error = error
  if (requiresForce !== null) result.requiresForce = requiresForce

  if (isRecord(value.forceCost)) {
    const money = asNumber(value.forceCost.money)
    const gold = asNumber(value.forceCost.gold)
    const food = asNumber(value.forceCost.food)
    const oil = asNumber(value.forceCost.oil)
    const governability = asNumber(value.forceCost.governability)

    if (
      money !== null && gold !== null && food !== null &&
      oil !== null && governability !== null
    ) {
      result.forceCost = { money, gold, food, oil, governability }
    }
  }

  return result
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Erro desconhecido.'
}

function buildLawParameters(target: LawTarget | undefined): LawParameters {
  return {
    target_country_id: target?.countryId ?? null,
    target_region_id: target?.regionId ?? null,
    target_enemy_region_id: target?.enemyRegionId ?? null,
    target_war_id: target?.warId ?? null,
    target_text: target?.text ?? null,
    target_tax_type: target?.taxType ?? null,
    target_tax_value: target?.taxValue ?? null,
    target_building_type: target?.buildingType ?? null,
    target_quantity: target?.quantity ?? null,
  }
}

export function useParliament() {
  const { country } = useAuthStore()
  const [parliament, setParliament] = useState<Parliament | null>(null)
  const [laws, setLaws] = useState<Law[]>([])
  const [catalog, setCatalog] = useState<LawCatalog[]>([])
  const [loading, setLoading] = useState(true)
  const [lastLawResult, setLastLawResult] = useState<LawResult | null>(null)

  const fetchingRef = useRef(false)
  const lastLoadedIdRef = useRef<number | null>(null)

  const fetchAll = useCallback(async () => {
    if (!country?.id) {
      setParliament(null)
      setLaws([])
      setCatalog([])
      setLoading(false)
      return
    }

    if (fetchingRef.current || lastLoadedIdRef.current === country.id) return

    fetchingRef.current = true
    setLoading(true)

    try {
      const { data: pData, error: pError } = await supabase
        .from('parliament')
        .select('*')
        .eq('country_id', country.id)
        .maybeSingle()

      if (pError) throw pError
      
      setParliament(parseParliament(pData))

      const { data: lData, error: lError } = await supabase
        .from('laws')
        .select(`
          id, country_id, law_catalog_id, status, approved_at, revoked_at,
          created_at, forced_approval, data,
          law_catalog(id, name, description, requires_parliament)
        `)
        .eq('country_id', country.id)
        .order('created_at', { ascending: false })
        .limit(50)

      if (lError) throw lError
      const parsedLaws = Array.isArray(lData)
        ? lData.map(parseLaw).filter((law): law is Law => law !== null)
        : []
      setLaws(parsedLaws)

      const { data: cData, error: cError } = await supabase
        .from('law_catalog')
        .select('*')
        .order('id')

      if (cError) throw cError
      const parsedCatalog = Array.isArray(cData)
        ? cData.map(parseLawCatalog).filter((item): item is LawCatalog => item !== null)
        : []
      setCatalog(parsedCatalog)

      lastLoadedIdRef.current = country.id
    } catch (error: unknown) {
      console.error('❌ [useParliament] Erro:', error)
    } finally {
      setLoading(false)
      fetchingRef.current = false
    }
  }, [country?.id])

  useEffect(() => {
    if (country?.id && lastLoadedIdRef.current !== country.id) {
      void fetchAll()
    } else if (!country?.id) {
      setParliament(null)
      setLaws([])
      setCatalog([])
      setLoading(false)
    }
  }, [country?.id, fetchAll])

  function hasCoalitionMajority(): boolean {
    if (!parliament) return true
    return parliament.coalition_seats > parliament.opposition_seats
  }

  function getForceCost(): ForceCost {
    return {
      money: 50_000_000,
      gold: 100,
      food: 5000,
      oil: 2000,
      governability: 10,
    }
  }

  async function proposeLaw(
    lawCatalogId: number,
    target?: LawTarget,
  ): Promise<LawResult> {
    if (!country?.id) return { success: false, error: 'País não encontrado' }

    const law = catalog.find(item => item.id === lawCatalogId)
    if (!law) return { success: false, error: 'Lei não encontrada' }

    if (lawCatalogId === 2 && !target?.text) return { success: false, error: 'Nome não especificado' }
    if (lawCatalogId === 3 && !target?.text) return { success: false, error: 'Nome da região não especificado' }
    if (lawCatalogId === 4 && !target?.regionId) return { success: false, error: 'Região não especificada' }
    if (lawCatalogId === 8 && (!target?.countryId || !target?.regionId || !target?.enemyRegionId)) {
      return { success: false, error: 'Preencha todos os dados da guerra (país alvo, sua região e região inimiga).' }
    }
    if ([9, 10, 12].includes(lawCatalogId) && !target?.countryId) return { success: false, error: 'País alvo não especificado' }
    if (lawCatalogId === 11 && (!target?.warId || !target?.text)) return { success: false, error: 'Selecione a guerra e o lado' }
    if (lawCatalogId === 13 && !target?.text) return { success: false, error: 'Regime não especificado' }
    if (lawCatalogId === 17 && (!target?.taxType || target.taxValue === undefined)) return { success: false, error: 'Imposto não especificado' }
    if ([18, 19].includes(lawCatalogId) && (!target?.regionId || !target?.buildingType || !target?.quantity)) {
      return { success: false, error: 'Selecione a região, o prédio e a quantidade.' }
    }

    if (!hasCoalitionMajority()) {
      const forceCost = getForceCost()
      const error = 'A oposição tem maioria. Você precisa pagar para forçar a votação.'
      const result: LawResult = { success: false, error, requiresForce: true, forceCost }
      setLastLawResult(result)
      return result
    }

    const params = buildLawParameters(target)
    const { data: newLaw, error: insertError } = await supabase
      .from('laws')
      .insert({
        country_id: country.id,
        law_catalog_id: lawCatalogId,
        status: 'active',
        approved_at: new Date().toISOString(),
        forced_approval: false,
        data: params,
      })
      .select()
      .single()

    if (insertError || !newLaw) {
      return { success: false, error: insertError?.message ?? 'Não foi possível criar a lei.' }
    }

    const result = await executeLawEffect(newLaw.id, params)
    await fetchAll()
    setLastLawResult(result)
    return result
  }

  async function forceLawApproval(
    lawCatalogId: number,
    target?: LawTarget,
    bypassCost = false,
  ): Promise<LawResult> {
    if (!country?.id) return { success: false, error: 'País não encontrado' }

    const law = catalog.find(item => item.id === lawCatalogId)
    if (!law) return { success: false, error: 'Lei não encontrada' }

    const cost = getForceCost()
    let ecoData: EconomyBalance | null = null
    let countryData: CountryGovernability | null = null

    try {
      if (!bypassCost) {
        const { data: economy, error: economyError } = await supabase
          .from('economy')
          .select('money, gold, food, oil')
          .eq('country_id', country.id)
          .single()

        if (economyError || !economy) return { success: false, error: 'Economia não encontrada' }

        ecoData = {
          money: economy.money ?? 0,
          gold: economy.gold ?? 0,
          food: economy.food ?? 0,
          oil: economy.oil ?? 0,
        }

        if (ecoData.money < cost.money) return { success: false, error: 'Dinheiro insuficiente.' }
        if (ecoData.gold < cost.gold) return { success: false, error: 'Ouro insuficiente.' }
        if (ecoData.food < cost.food) return { success: false, error: 'Comida/Água insuficiente.' }
        if (ecoData.oil < cost.oil) return { success: false, error: 'Petróleo insuficiente.' }

        const { data: countryRow, error: countryError } = await supabase
          .from('countries')
          .select('governability')
          .eq('id', country.id)
          .single()

        if (countryError || !countryRow) return { success: false, error: 'País não encontrado' }

        countryData = { governability: countryRow.governability ?? 100 }

        await supabase.from('economy').update({
          money: ecoData.money - cost.money,
          gold: ecoData.gold - cost.gold,
          food: ecoData.food - cost.food,
          oil: ecoData.oil - cost.oil,
        }).eq('country_id', country.id)

        const newGovernability = Math.max(0, countryData.governability - cost.governability)
        await supabase.from('countries').update({ governability: newGovernability }).eq('id', country.id)
      }

      const params = buildLawParameters(target)
      const { data: newLaw, error: insertError } = await supabase
        .from('laws')
        .insert({
          country_id: country.id,
          law_catalog_id: lawCatalogId,
          status: 'active',
          approved_at: new Date().toISOString(),
          forced_approval: true,
          data: params,
        })
        .select()
        .single()

      if (insertError || !newLaw) {
        if (!bypassCost && ecoData && countryData) {
          await supabase.from('economy').update(ecoData).eq('country_id', country.id)
          await supabase.from('countries').update({ governability: countryData.governability }).eq('id', country.id)
        }
        return { success: false, error: insertError?.message ?? 'Não foi possível criar a lei.' }
      }

      const result = await executeLawEffect(newLaw.id, params)
      await fetchAll()

      return {
        ...result,
        message: bypassCost
          ? `Lei aplicada (Autoritário)!\n${result.message ?? ''}`
          : `Lei forçada! -R$${cost.money.toLocaleString()}, -${cost.gold} Ouro, -${cost.food} Comida, -${cost.oil} Petróleo, -${cost.governability}% Gov.\n${result.message ?? ''}`,
      }
    } catch (error: unknown) {
      console.error('❌ Erro ao forçar lei:', error)
      return { success: false, error: getErrorMessage(error) }
    }
  }

  async function executeLawEffect(
    lawId: string,
    params: LawParameters,
  ): Promise<LawResult> {
    if (!country?.id) return { success: false, error: 'País não encontrado' }

    let lawCatalogId: number | undefined
    const existingLaw = laws.find(law => law.id === lawId)

    if (existingLaw) {
      lawCatalogId = existingLaw.law_catalog_id
    } else {
      const { data: dbLaw, error } = await supabase
        .from('laws')
        .select('law_catalog_id')
        .eq('id', lawId)
        .maybeSingle()

      if (error || !dbLaw) return { success: false, error: 'Lei não encontrada' }
      lawCatalogId = dbLaw.law_catalog_id
    }

    if (lawCatalogId === undefined) return { success: false, error: 'ID da lei não encontrado no catálogo' }

    try {
      const payload: JsonObject = {
        new_name: params.target_text,
        region_id: params.target_region_id,
        target_country_id: params.target_country_id,
        origin_region_id: params.target_region_id,
        target_region_id: params.target_enemy_region_id,
        pledged_region_id: params.target_region_id,
        tax_type: params.target_tax_type,
        tax_value: params.target_tax_value,
        war_id: params.target_war_id,
        side: params.target_text,
        building_type: params.target_building_type,
        quantity: params.target_quantity,
      }

      const { data, error } = await supabase.rpc('execute_parliament_law', {
        p_country_id: country.id,
        p_law_id: lawCatalogId,
        p_data: payload,
      })

      if (error) return { success: false, error: error.message }

      const result = parseLawResult(data)

      if (lawCatalogId === 2 && result.success && params.target_text) {
        const { setCountry } = useAuthStore.getState()
        setCountry({ ...country, name: params.target_text })
      }

      return result
    } catch (error: unknown) {
      console.error('❌ Erro ao executar lei:', error)
      return { success: false, error: getErrorMessage(error) }
    }
  }

  async function runRandomElection(): Promise<LawResult> {
    if (!country?.id || !parliament) return { success: false, message: 'Parlamento não encontrado' }

    const totalSeats = parliament.coalition_seats + parliament.opposition_seats
    const rawSeatsChange = Math.floor(Math.random() * 11) + 10
    const coalitionGains = Math.random() > 0.5

    let newCoalition = parliament.coalition_seats
    let newOpposition = parliament.opposition_seats

    if (coalitionGains) {
      const maxTransfer = Math.max(0, Math.min(rawSeatsChange, newOpposition - 1))
      newCoalition += maxTransfer
      newOpposition -= maxTransfer
    } else {
      const maxTransfer = Math.max(0, Math.min(rawSeatsChange, newCoalition - 1))
      newOpposition += maxTransfer
      newCoalition -= maxTransfer
    }

    const { error } = await supabase
      .from('parliament')
      .update({
        coalition_seats: newCoalition,
        opposition_seats: newOpposition,
        last_random_at: new Date().toISOString(),
        last_election_at: new Date().toISOString(),
        election_type: 'random',
      })
      .eq('country_id', country.id)

    if (error) return { success: false, message: `Erro: ${error.message}` }

    await fetchAll()

    const direction = coalitionGains ? 'Coalizão ganhou' : 'Oposição ganhou'
    return {
      success: true,
      message: `${direction} assentos. Novo: ${newCoalition} vs ${newOpposition} (Total: ${totalSeats})`,
    }
  }

  const refetch = useCallback(() => {
    lastLoadedIdRef.current = null
    void fetchAll()
  }, [fetchAll])

  return {
    parliament,
    laws,
    catalog,
    loading,
    proposeLaw,
    forceLawApproval,
    runRandomElection,
    hasCoalitionMajority,
    lastLawResult,
    refetch,
    getForceCost,
  }
}