import { useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useAuthStore } from '@/store/authStore'
import { Database } from '@/lib/database'

type CountryRow = Database['public']['Tables']['countries']['Row']
type RegionRow = Database['public']['Tables']['regions']['Row']

export interface Economy {
  id: string
  country_id: number
  money: number
  food: number
  wood: number
  iron: number
  coal: number
  oil: number
  steel: number
  gold: number
  uranium: number
  energy: number
  revenue: number | null
  expenses: number | null
  imports: number | null
  exports: number | null
  last_production_at: string | null
  updated_at: string | null
  created_at: string
}

// ✅ Mantido para compatibilidade com o frontend
export interface UserProfile {
  flag_url: string | null
  leader_url: string | null
  banner_urls: string[] | null
}

export interface CountryFull extends CountryRow {}

export function useCountry() {
  const { country: authCountry } = useAuthStore()
  const [data, setData] = useState<CountryFull | null>(null)
  const [regions, setRegions] = useState<RegionRow[]>([])
  const [economy, setEconomy] = useState<Economy | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  
  const fetchingRef = useRef(false)
  const lastLoadedIdRef = useRef<number | null>(null)

  const fetchCountry = useCallback(async () => {
    if (!authCountry?.id) {
      setData(null)
      setRegions([])
      setEconomy(null)
      setProfile(null)
      setLoading(false)
      return
    }

    if (fetchingRef.current || lastLoadedIdRef.current === authCountry.id) {
      return
    }

    fetchingRef.current = true
    setLoading(true)

    try {
      // ✅ MUDANÇA: A query na tabela 'users' foi removida
      const [c, r, e] = await Promise.all([
        supabase.from('countries').select('*').eq('id', authCountry.id).maybeSingle(),
        supabase.from('regions').select('*').eq('country_id', authCountry.id).order('name'),
        supabase.from('economy').select('*').eq('country_id', authCountry.id).maybeSingle(),
      ])

      if (c.error) throw c.error
      if (r.error) throw r.error
      if (e.error) throw e.error

      setData(c.data)
      setRegions(r.data || [])
      setEconomy((e.data as Economy) || null)
      
      // ✅ MUDANÇA: O profile agora é montado a partir dos dados do país (c.data)
      if (c.data) {
        setProfile({
          flag_url: c.data.flag_url,
          leader_url: c.data.leader_url,
          banner_urls: c.data.banner_urls
        })
      } else {
        setProfile(null)
      }
      
      lastLoadedIdRef.current = authCountry.id
    } catch (err) {
      console.error('Erro ao buscar dados do país:', err)
    } finally {
      setLoading(false)
      fetchingRef.current = false
    }
  }, [authCountry?.id])

  useEffect(() => {
    if (authCountry?.id && lastLoadedIdRef.current !== authCountry.id) {
      fetchCountry()
    } else if (!authCountry?.id) {
      setData(null)
      setRegions([])
      setEconomy(null)
      setProfile(null)
      setLoading(false)
    }
  }, [authCountry?.id, fetchCountry])

  const refetch = useCallback(() => {
    lastLoadedIdRef.current = null
    fetchCountry()
  }, [fetchCountry])

  return { data, regions, economy, profile, loading, refetch }
}