import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'

export interface WorldStats {
  total_countries: number
  active_countries: number
  total_regions: number
  total_buildings: number
  total_money: number
  total_population: number
}

export function useWorldStats() {
  const [stats, setStats] = useState<WorldStats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchStats() {
      try {
        // ✅ CORREÇÃO 1: Conta os países sem baixar as linhas
        const { count: totalCountries } = await supabase
          .from('countries')
          .select('*', { count: 'exact', head: true })

        // ✅ Conta os países ativos
        const { count: activeCountries } = await supabase
          .from('countries')
          .select('*', { count: 'exact', head: true })
          .eq('is_active', true)

        // ✅ CORREÇÃO 2: Conta as regiões (Aqui estava o bug do 1000)
        const { count: totalRegions } = await supabase
          .from('regions')
          .select('*', { count: 'exact', head: true })

        // ✅ Conta os prédios
        const { count: totalBuildings } = await supabase
          .from('buildings')
          .select('*', { count: 'exact', head: true })
          .eq('is_built', true)

        // Para o dinheiro e população, ainda precisamos somar as linhas.
        // Como economy tem no máximo 82 linhas (1 por país), não estoura o limite.
        const { data: economyData } = await supabase.from('economy').select('money')
        const totalMoney = economyData?.reduce((acc, e) => acc + (e.money || 0), 0) || 0

        const { data: regionsData } = await supabase.from('regions').select('population')
        const totalPopulation = regionsData?.reduce((acc, r) => acc + (r.population || 0), 0) || 0

        setStats({
          total_countries: totalCountries || 0,
          active_countries: activeCountries || 0,
          total_regions: totalRegions || 0,
          total_buildings: totalBuildings || 0,
          total_money: totalMoney,
          total_population: totalPopulation
        })
      } catch (err) {
        console.error('Erro ao buscar estatísticas:', err)
      } finally {
        setLoading(false)
      }
    }

    fetchStats()
  }, [])

  return { stats, loading }
}