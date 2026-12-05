import { useEffect, useState, useRef, useCallback } from 'react'
import { supabase } from '@/lib/supabase/client'

export interface WorldStats {
  total_countries: number
  active_countries: number
  total_regions: number
  total_buildings: number
  total_money: number
  total_population: number
}

const PAGE_SIZE = 1000

type PageResult<T> = {
  data: T[] | null
  error: any
}

// ✅ CORREÇÃO DE BUILD: as consultas do Supabase são "thenables" (PromiseLike),
// não Promises de verdade (não têm catch/finally). Por isso o tipo é PromiseLike.
async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
): Promise<T[]> {
  const rows: T[] = []
  let from = 0

  while (true) {
    const { data, error } = await fetchPage(from, from + PAGE_SIZE - 1)
    if (error) throw error

    const page = data ?? []
    rows.push(...page)

    if (page.length < PAGE_SIZE) break
    from += PAGE_SIZE
  }

  return rows
}

export function useWorldStats() {
  const [stats, setStats] = useState<WorldStats | null>(null)
  const [loading, setLoading] = useState(true)
  const fetchingRef = useRef(false)

  const fetchStats = useCallback(async (silent = false) => {
    if (fetchingRef.current) return
    fetchingRef.current = true
    if (!silent) setLoading(true)

    try {
      // O limite máximo do PostgREST pode ser 1.000 linhas. Por isso,
      // cada tabela é lida em páginas, sem perder as linhas seguintes.
      const [countries, regions, buildings, economy] = await Promise.all([
        fetchAllPages((from, to) =>
          supabase.from('countries').select('id, is_active').range(from, to),
        ),
        fetchAllPages((from, to) =>
          supabase.from('regions').select('id, population').range(from, to),
        ),
        fetchAllPages((from, to) =>
          supabase
            .from('buildings')
            .select('quantity, is_active, is_built')
            .range(from, to),
        ),
        fetchAllPages((from, to) =>
          supabase
            .from('economy')
            .select('country_id, money')
            .range(from, to),
        ),
      ])

      const totalBuildings = buildings.reduce((sum, b: any) => {
        // Cada linha pode representar mais de uma unidade construída.
        const quantity = Number(b.quantity)
        return sum + (Number.isFinite(quantity) && quantity > 0 ? quantity : 1)
      }, 0)

      // O total mundial considera todos os países cadastrados. Não usamos
      // is_active aqui, pois esse campo pode ser false mesmo para um país
      // válido ainda não selecionado por um jogador.
      const countryIds = new Set(
        countries.map((country: any) => Number(country.id)),
      )

      const totalMoney = economy.reduce((sum, economyRow: any) => {
        const countryId = Number(economyRow.country_id)
        if (!countryIds.has(countryId)) return sum
        return sum + (Number(economyRow.money) || 0)
      }, 0)

      // ✅ CORREÇÃO: Somando a população a partir da tabela de regiões
      const totalPop = regions.reduce(
        (sum, r: any) => sum + (Number(r.population) || 0),
        0,
      )

      setStats({
        total_countries: countries.length,
        active_countries: countries.filter((c: any) => c.is_active).length,
        total_regions: regions.length,
        total_buildings:  totalBuildings,
        total_money:      totalMoney,
        total_population: totalPop,
      })
    } catch (err) {
      console.error('Erro ao buscar estatísticas mundiais:', err)
    } finally {
      setLoading(false)
      fetchingRef.current = false
    }
  }, [])

  useEffect(() => {
    fetchStats()

    // Fallback para ambientes em que o Realtime do Supabase não está habilitado.
    const interval = window.setInterval(() => {
      fetchStats(true)
    }, 15000)

    const channel = supabase
      .channel('world-stats-buildings')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'buildings' },
        () => {
          fetchStats(true)
        },
      )
      .subscribe()

    return () => {
      window.clearInterval(interval)
      supabase.removeChannel(channel)
    }
  }, [fetchStats])

  return { stats, loading }
}