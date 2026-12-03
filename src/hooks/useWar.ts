// hooks/useWar.ts - VERSÃO FINAL CORRIGIDA (Com flag_url do país e damage no ataque)
import { useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useAuthStore } from '@/store/authStore'
import { Database } from '@/lib/database'

export interface War {
  id: string
  attacker_id: number
  defender_id: number
  status: string
  terrain: string
  started_at: string
  ends_at: string
  ended_at?: string | null
  winner_id?: number | null
  winner_side?: string | null
  damage_to_attacker: number | null
  damage_to_defender: number | null
  pending_peace_from: number | null
  attacker_region_id: string
  defender_region_id: string
  pledged_region_id: string
  attacker: {
    id: number
    name: string
    flag_emoji: string
    flag_url?: string | null // ✅ Agora puxa direto do país
  }
  defender: {
    id: number
    name: string
    flag_emoji: string
    flag_url?: string | null // ✅ Agora puxa direto do país
  }
  attacker_region?: { name: string; image_url?: string } | null
  defender_region?: { name: string; image_url?: string } | null
  participants?: any[] 
}

type CombatXPRow = Database['public']['Tables']['combat_xp']['Row']
export interface CombatXP extends CombatXPRow {}

type RpcSimpleResult = {
  success: boolean
  message?: string
  error?: string
}

// ✅ Novo tipo para o Ataque que inclui o dano
type RpcAttackResult = RpcSimpleResult & {
  damage?: number
}

export function useWar() {
  const { country } = useAuthStore()
  const [myWars, setMyWars] = useState<War[]>([])
  const [worldWars, setWorldWars] = useState<War[]>([])
  const [endedWars, setEndedWars] = useState<War[]>([])
  const [military, setMilitary] = useState<any>(null)
  const [combatXP, setCombatXP] = useState<CombatXP | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchingRef = useRef(false)
  const lastLoadedIdRef = useRef<number | null>(null)

  const fetchAll = useCallback(async (isBackground = false, force = false) => {
    if (!country?.id) {
      setMyWars([]); setWorldWars([]); setEndedWars([]); setMilitary(null); setCombatXP(null); setLoading(false)
      return
    }

    if (!force && (fetchingRef.current || lastLoadedIdRef.current === country.id)) return

    fetchingRef.current = true
    if (!isBackground) setLoading(true)
    setError(null)

    try {
      // ✅ CORREÇÃO: Removido 'users(flag_url)' e adicionado 'flag_url' diretamente no país
      const selectQuery = `
        *,
        attacker:countries!wars_attacker_id_fkey(id, name, flag_emoji, flag_url),
        defender:countries!wars_defender_id_fkey(id, name, flag_emoji, flag_url),
        attacker_region:regions!wars_attacker_region_id_fkey(name, image_url),
        defender_region:regions!wars_defender_region_id_fkey(name, image_url),
        participants:war_participants(
          country_id, 
          side,
          role,
          damage_dealt,
          last_attack_at,
          country:countries(id, name, flag_emoji, flag_url)
        )
      `;

      const [activeWarsData, endedWarsData, militaryData, combatXPData] = await Promise.all([
        supabase.from('wars').select(selectQuery).in('status', ['active', 'awaiting_resolution']).order('started_at', { ascending: false }),
        supabase.from('wars').select(selectQuery).in('status', ['ended', 'peace']).order('started_at', { ascending: false }).limit(50),
        supabase.from('military').select('*').eq('country_id', country.id).limit(1),
        supabase.from('combat_xp').select('*').eq('country_id', country.id).maybeSingle(),
      ])

      const activeWars = (activeWarsData?.data as any[]) || []
      const ended = (endedWarsData?.data as any[]) || []

      const myWarsFiltered = activeWars.filter(w => 
        Number(w.attacker_id) === Number(country.id) || 
        Number(w.defender_id) === Number(country.id) || 
        w.participants?.some((p: any) => Number(p.country_id) === Number(country.id))
      )

      const worldWarsFiltered = activeWars.filter(w => w.status === 'active').slice(0, 20)

      setMyWars(myWarsFiltered)
      setWorldWars(worldWarsFiltered)
      setEndedWars(ended)
      setMilitary(militaryData?.data?.[0] || null)
      setCombatXP(combatXPData?.data ? (combatXPData.data as CombatXP) : null)

      lastLoadedIdRef.current = country.id
    } catch (err: any) {
      console.error('❌ Erro ao buscar dados de guerra:', err)
      setError(err.message)
    } finally {
      setLoading(false)
      fetchingRef.current = false
    }
  }, [country?.id])

  useEffect(() => {
    if (country?.id) {
      fetchAll(false, true)
      const interval = setInterval(() => fetchAll(true, true), 10000)
      const onFocus = () => fetchAll(true, true)
      window.addEventListener('focus', onFocus)
      return () => { 
        clearInterval(interval); 
        window.removeEventListener('focus', onFocus) 
      }
    } else {
      setMyWars([]); setWorldWars([]); setEndedWars([]); setMilitary(null); setCombatXP(null); setLoading(false)
    }
  }, [country?.id, fetchAll])

  async function declareWar(
    targetId: number, 
    attackerRegionId: string, 
    defenderRegionId: string,
    pledgedRegionId: string
  ): Promise<RpcSimpleResult> {
    if (!country?.id) return { success: false, error: 'País não encontrado' }
    
    const { data, error } = await supabase.rpc('declare_war', { 
      p_attacker_id: country.id, 
      p_attacker_region_id: attackerRegionId,
      p_defender_id: targetId,
      p_defender_region_id: defenderRegionId,
      p_pledged_region_id: pledgedRegionId
    })
    
    await fetchAll(true, true)
    if (error) return { success: false, error: error.message }
    return (data as RpcSimpleResult) ?? { success: false, error: 'Erro desconhecido' }
  }

  // ✅ CORREÇÃO: Tipagem atualizada para RpcAttackResult
  async function attack(warId: string, items: { unit_type: string, quantity: number }[]): Promise<RpcAttackResult> {
    if (!country?.id) return { success: false, error: 'País não encontrado' }
    
    const war = myWars.find(w => w.id === warId) || worldWars.find(w => w.id === warId)
    if (!war) return { success: false, error: 'Guerra não encontrada' }

    const isAttacker = Number(war.attacker_id) === Number(country.id)
    const originId = isAttacker ? war.attacker_region_id : war.defender_region_id
    const targetId = isAttacker ? war.defender_region_id : war.attacker_region_id

    const { data, error } = await supabase.rpc('submit_war_attack', { 
      p_war_id: warId, 
      p_country_id: country.id, 
      p_origin_region_id: originId,
      p_target_region_id: targetId,
      p_items: items 
    })
    
    await fetchAll(true, true)
    if (error) return { success: false, error: error.message }
    return (data as RpcAttackResult) ?? { success: false, error: 'Erro desconhecido' }
  }

  async function proposePeace(warId: string, message: string = 'Proposta de acordo de paz.'): Promise<RpcSimpleResult> {
    if (!country?.id) return { success: false, error: 'País não encontrado' }
    const { data, error } = await supabase.rpc('propose_peace', { p_war_id: warId, p_country_id: country.id, p_message: message })
    await fetchAll(true, true)
    if (error) return { success: false, error: error.message }
    return (data as RpcSimpleResult) ?? { success: false, error: 'Erro desconhecido' }
  }

  async function respondPeace(warId: string, accept: boolean): Promise<RpcSimpleResult> {
    if (!country?.id) return { success: false, error: 'País não encontrado' }
    const { data, error } = await supabase.rpc('respond_peace', { 
      p_war_id: warId, 
      p_country_id: country.id,
      p_accept: accept 
    })
    await fetchAll(true, true)
    if (error) return { success: false, error: error.message }
    return (data as RpcSimpleResult) ?? { success: false, error: 'Erro desconhecido' }
  }

  async function proposeJoinWar(warId: string, side: 'attacker' | 'defender', targetCountryId: number): Promise<RpcSimpleResult> {
    if (!country?.id) return { success: false, error: 'País não encontrado' }

    const { data: existingParticipant } = await supabase.from('war_participants').select('id').eq('war_id', warId).eq('country_id', country.id).maybeSingle()
    if (existingParticipant) return { success: false, error: 'Você já é um participante desta guerra.' }
    
    const { error } = await supabase.from('laws').insert({
      country_id: country.id,
      law_catalog_id: 11,
      status: 'active',
      approved_at: new Date().toISOString(),
      forced_approval: false,
      data: { target_war_id: warId, target_text: side, target_country_id: targetCountryId }
    })

    if (error) return { success: false, error: error.message }
    
    await fetchAll(true, true) 
    
    return { success: true, message: `Proposta enviada ao parlamento para lutar pelo lado ${side === 'attacker' ? 'Atacante' : 'Defensor'}!` }
  }

  async function leaveWar(warId: string): Promise<RpcSimpleResult> {
    if (!country?.id) return { success: false, error: 'País não encontrado' }
    const { data, error } = await supabase.rpc('leave_war', { p_war_id: warId, p_country_id: country.id })
    
    if (error) return { success: false, error: error.message }
    await fetchAll(true, true) 
    return (data as RpcSimpleResult) ?? { success: false, error: 'Erro desconhecido' }
  }

  async function annexRegion(warId: string): Promise<RpcSimpleResult> {
    if (!country?.id) return { success: false, error: 'País não encontrado' }
    
    const { data, error } = await supabase.rpc('finalize_war_annex', { 
      p_war_id: warId 
    })
    
    await fetchAll(true, true)
    if (error) return { success: false, error: error.message }
    return (data as RpcSimpleResult) ?? { success: false, error: 'Erro desconhecido' }
  }

  return {
    myWars, worldWars, endedWars, military, combatXP, loading, error,
    declareWar, attack, proposePeace, respondPeace,
    proposeJoinWar, leaveWar, annexRegion,
    refetch: () => fetchAll(false, true),
  }
}