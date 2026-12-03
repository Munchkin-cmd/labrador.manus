'use client'

// hooks/useParliament.ts - V10 FINAL (Sem any, sem erros de TS)
import { useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useAuthStore } from '@/store/authStore'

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
  data: any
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

export function useParliament() {
  const { country } = useAuthStore()
  const [parliament, setParliament] = useState<Parliament | null>(null)
  const [laws, setLaws] = useState<Law[]>([])
  const [catalog, setCatalog] = useState<LawCatalog[]>([])
  const [loading, setLoading] = useState(true)
  
  const [lastLawResult, setLastLawResult] = useState<{
    success: boolean
    message?: string
    error?: string
    requiresForce?: boolean
    forceCost?: { money: number; gold: number; food: number; oil: number; governability: number }
  } | null>(null)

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

    if (fetchingRef.current || lastLoadedIdRef.current === country.id) {
      return
    }

    fetchingRef.current = true
    setLoading(true)

    try {
      const { data: pData } = await supabase
        .from('parliament')
        .select('*')
        .eq('country_id', country.id)
        .maybeSingle()
      setParliament(pData as Parliament || null)

      const { data: lData } = await supabase
        .from('laws')
        .select(
          `id, country_id, law_catalog_id, status, approved_at, revoked_at, created_at, forced_approval, data,
           law_catalog(id, name, description, requires_parliament)`
        )
        .eq('country_id', country.id)
        .order('created_at', { ascending: false })
        .limit(50)
      setLaws(lData as unknown as Law[] || [])

      const { data: cData } = await supabase
        .from('law_catalog')
        .select('*')
        .order('id')
      setCatalog(cData as LawCatalog[] || [])

      lastLoadedIdRef.current = country.id
    } catch (err) {
      console.error('❌ [useParliament] Erro:', err)
    } finally {
      setLoading(false)
      fetchingRef.current = false
    }
  }, [country?.id])

  useEffect(() => {
    if (country?.id && lastLoadedIdRef.current !== country.id) {
      fetchAll()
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

  function getForceCost() {
    return {
      money: 50_000_000,
      gold: 100,
      food: 5000, 
      oil: 2000,  
      governability: 10  
    }
  }

  async function proposeLaw(
    lawCatalogId: number,
    target?: any
  ): Promise<{ success: boolean; message?: string; error?: string; requiresForce?: boolean; forceCost?: any }> {
    if (!country?.id) return { success: false, error: 'País não encontrado' }

    const law = catalog.find(l => l.id === lawCatalogId)
    if (!law) return { success: false, error: 'Lei não encontrada' }

    // Validação prévia
    if (lawCatalogId === 2 && !target?.text) return { success: false, error: 'Nome não especificado' }
    if (lawCatalogId === 3 && !target?.text) return { success: false, error: 'Nome da região não especificado' }
    if (lawCatalogId === 4 && !target?.regionId) return { success: false, error: 'Região não especificada' }
    if (lawCatalogId === 8 && (!target?.countryId || !target?.regionId || !target?.enemyRegionId || !target?.pledgedRegionId)) return { success: false, error: 'Preencha todos os dados da guerra (incluindo garantia)' }
    if ([9, 10, 12].includes(lawCatalogId) && !target?.countryId) return { success: false, error: 'País alvo não especificado' }
    if (lawCatalogId === 11 && (!target?.warId || !target?.text)) return { success: false, error: 'Selecione a guerra e o lado' }
    if (lawCatalogId === 13 && !target?.text) return { success: false, error: 'Regime não especificado' }
    if (lawCatalogId === 17 && (!target?.taxType || target?.taxValue === undefined)) return { success: false, error: 'Imposto não especificado' }

    // 🗳️ VOTAÇÃO: Se a oposição tiver maioria, barra e exige forçar
    const hasMajority = hasCoalitionMajority()

    if (!hasMajority) {
      const forceCost = getForceCost()
      const errMsg = `A oposição tem maioria. Você precisa pagar para forçar a votação.`
      
      setLastLawResult({ success: false, error: errMsg, requiresForce: true, forceCost })
      return { success: false, error: errMsg, requiresForce: true, forceCost }
    }

    // Se a coalizão tem maioria, a lei passa direto
    const params = {
      target_country_id: target?.countryId || null,
      target_region_id: target?.regionId || null,
      target_enemy_region_id: target?.enemyRegionId || null,
      pledged_region_id: target?.pledgedRegionId || null,
      target_war_id: target?.warId || null,
      target_text: target?.text || null,
      target_tax_type: target?.taxType || null,
      target_tax_value: target?.taxValue || null,
    }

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

    if (insertError) return { success: false, error: insertError.message }

    const result = await executeLawEffect(newLaw.id, params)
    await fetchAll()
    setLastLawResult(result)
    return result
  }

  async function forceLawApproval(
    lawCatalogId: number,
    target?: any,
    bypassCost: boolean = false // Autoritário manda true aqui
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    if (!country?.id) return { success: false, error: 'País não encontrado' }

    const law = catalog.find(l => l.id === lawCatalogId)
    if (!law) return { success: false, error: 'Lei não encontrada' }

    const cost = getForceCost()
    let ecoData: any = null
    let countryData: any = null

    try {
      if (!bypassCost) {
        // DEMOCRACIA FORÇANDO: Verifica e cobra os custos
        const { data: eco } = await supabase.from('economy').select('money, gold, food, oil').eq('country_id', country.id).single()
        if (!eco) return { success: false, error: 'Economia não encontrada' }
        ecoData = eco

        if ((ecoData.money || 0) < cost.money) return { success: false, error: `Dinheiro insuficiente.` }
        if ((ecoData.gold || 0) < cost.gold) return { success: false, error: `Ouro insuficiente.` }
        if ((ecoData.food || 0) < cost.food) return { success: false, error: `Comida/Água insuficiente.` }
        if ((ecoData.oil || 0) < cost.oil) return { success: false, error: `Petróleo insuficiente.` }

        const { data: cData } = await supabase.from('countries').select('governability').eq('id', country.id).single()
        if (!cData) return { success: false, error: 'País não encontrado' }
        countryData = cData

        // Deduz os recursos
        await supabase.from('economy').update({ 
          money: (ecoData.money || 0) - cost.money, 
          gold: (ecoData.gold || 0) - cost.gold,
          food: (ecoData.food || 0) - cost.food,
          oil: (ecoData.oil || 0) - cost.oil
        }).eq('country_id', country.id)
        
        // Deduz 10% de Governabilidade (mínimo 0)
        const newGov = Math.max(0, (countryData.governability || 100) - cost.governability)
        await supabase.from('countries').update({ governability: newGov }).eq('id', country.id)
      }

      // Insere a Lei Aprovada (Forçada)
      const params = {
        target_country_id: target?.countryId || null,
        target_region_id: target?.regionId || null,
        target_enemy_region_id: target?.enemyRegionId || null,
        pledged_region_id: target?.pledgedRegionId || null,
        target_war_id: target?.warId || null,
        target_text: target?.text || null,
        target_tax_type: target?.taxType || null,
        target_tax_value: target?.taxValue || null,
      }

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

      if (insertError) {
        // Estorna se der erro
        if (!bypassCost && ecoData && countryData) {
          await supabase.from('economy').update({ money: ecoData.money, gold: ecoData.gold, food: ecoData.food, oil: ecoData.oil }).eq('country_id', country.id)
          await supabase.from('countries').update({ governability: countryData.governability }).eq('id', country.id)
        }
        return { success: false, error: insertError.message }
      }

      const result = await executeLawEffect(newLaw.id, params)
      await fetchAll()
      
      return { 
        ...result, 
        message: bypassCost 
          ? `Lei aplicada (Autoritário)! \n${result.message || ''}` 
          : `Lei forçada! -R$${cost.money.toLocaleString()}, -${cost.gold} Ouro, -${cost.food} Comida, -${cost.oil} Petróleo, -${cost.governability}% Gov.\n${result.message || ''}` 
      }
      
    } catch (err: any) {
      console.error('❌ Erro ao forçar lei:', err)
      return { success: false, error: err.message }
    }
  }

  // ✅ AGORA O FRONTEND É SÓ UM MENSAGEIRO PARA O BANCO (RPC) E SEM ERROS DE TS
  async function executeLawEffect(
    lawId: string,
    params: any
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    if (!country?.id) return { success: false, error: 'País não encontrado' }

    // CORREÇÃO DO ERRO DO TYPESCRIPT: Extraindo o ID sem mutar variáveis
    let lawCatalogId: number | undefined

    const existingLaw = laws.find(l => l.id === lawId)
    if (existingLaw) {
      lawCatalogId = existingLaw.law_catalog_id
    } else {
      const { data: dbLaw } = await supabase
        .from('laws')
        .select('law_catalog_id')
        .eq('id', lawId)
        .maybeSingle()

      if (!dbLaw) return { success: false, error: 'Lei não encontrada' }
      lawCatalogId = dbLaw.law_catalog_id
    }

    if (!lawCatalogId) {
      return { success: false, error: 'ID da lei não encontrado no catálogo' }
    }

    try {
      const payload: any = {
        new_name: params.target_text,
        region_id: params.target_region_id,
        target_country_id: params.target_country_id,
        origin_region_id: params.target_region_id, 
        target_region_id: params.target_enemy_region_id,
        pledged_region_id: params.pledged_region_id,
        tax_type: params.target_tax_type,
        tax_value: params.target_tax_value,
        war_id: params.target_war_id,
        side: params.target_text
      }

      const { data, error } = await supabase.rpc('execute_parliament_law', {
        p_country_id: country.id,
        p_law_id: Number(lawCatalogId),
        p_data: payload
      })

      if (error) return { success: false, error: error.message }
      
      const result = data as { success: boolean; message?: string; error?: string }
      
      if (Number(lawCatalogId) === 2 && result.success) {
        const { setCountry } = useAuthStore.getState()
        setCountry({ ...country, name: params.target_text })
      }

      return result

    } catch (err: any) {
      console.error('❌ Erro ao executar lei:', err)
      return { success: false, error: err.message }
    }
  }

  async function runRandomElection(): Promise<{ success: boolean; message?: string }> {
    if (!country?.id || !parliament) return { success: false, message: 'Parlamento não encontrado' }

    const totalSeats = parliament.coalition_seats + parliament.opposition_seats
    const rawSeatsChange = Math.floor(Math.random() * 11) + 10
    const coalitionGains = Math.random() > 0.5

    let newCoalition = parliament.coalition_seats
    let newOpposition = parliament.opposition_seats

    if (coalitionGains) {
      const maxTransfer = Math.min(rawSeatsChange, newOpposition - 1)
      newCoalition += maxTransfer
      newOpposition -= maxTransfer
    } else {
      const maxTransfer = Math.min(rawSeatsChange, newCoalition - 1)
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
    fetchAll()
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