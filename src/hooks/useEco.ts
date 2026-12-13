'use client'

import { useEffect, useState, useRef, useCallback } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useAuthStore } from '@/store/authStore'
import { Database } from '@/lib/database'

type EconomyRow = Database['public']['Tables']['economy']['Row']
type RegionRow = Database['public']['Tables']['regions']['Row']
type BuildingCatalogRow = Database['public']['Tables']['building_catalog']['Row']
type BuildingRow = Database['public']['Tables']['buildings']['Row']
type CountriesRow = Database['public']['Tables']['countries']['Row']
type MilitaryProductionRow = Database['public']['Tables']['military_production']['Row']
type EquipmentCatalogRow = Database['public']['Tables']['equipment_catalog']['Row']

export interface Economy extends EconomyRow {}
export interface Region extends RegionRow {}
export interface BuildingCatalog extends BuildingCatalogRow {}
export interface Building extends BuildingRow {
  building_catalog?: BuildingCatalog
  region?: Region
}
export interface Country extends CountriesRow {}
export interface MilitaryProduction extends MilitaryProductionRow {
  equipment_catalog?: EquipmentCatalogRow
}

type RpcResult = {
  success: boolean
  message?: string
  error?: string
  data?: any
}

export function useEco() {
  const { country, user } = useAuthStore(state => ({
    country: state.country,
    user: state.user,
  }))
  const countryId = country?.id

  const [loading, setLoading] = useState(true)
  const [regions, setRegions] = useState<Region[]>([])
  const [buildings, setBuildings] = useState<Building[]>([])
  const [catalog, setCatalog] = useState<BuildingCatalog[]>([])
  const [economy, setEconomy] = useState<Economy | null>(null)
  const [countryData, setCountryData] = useState<Country | null>(null)
  
  const [militaryProduction, setMilitaryProduction] = useState<MilitaryProduction[]>([])
  const [equipmentCatalog, setEquipmentCatalog] = useState<EquipmentCatalogRow[]>([])
  
  const [economyRpc, setEconomyRpc] = useState<any>(null)
  
  const [error, setError] = useState<string | null>(null)

  const fetchingRef = useRef(false)
  const lastLoadedIdRef = useRef<number | null>(null)

  const deliverCompletedItems = useCallback(async () => {
    if (!countryId) return
    await supabase.rpc('deliver_completed_items')
  }, [countryId])

  const fetchAll = useCallback(async (isBackground = false, force = false) => {
    if (!countryId) {
      setRegions([]); setBuildings([]); setCatalog([]); setEconomy(null); setCountryData(null); setMilitaryProduction([]); setEquipmentCatalog([]); setEconomyRpc(null); setLoading(false)
      return
    }

    if (!force && (fetchingRef.current || lastLoadedIdRef.current === countryId)) return

    fetchingRef.current = true
    if (!isBackground) setLoading(true)
    setError(null)

    try {
      await deliverCompletedItems()

      const [eRes, cRes, rRes, catRes, bRes, prodRes, eqCatRes, rpcRes] = await Promise.all([
        supabase.from('economy').select('*').eq('country_id', countryId).maybeSingle(),
        supabase.from('countries').select('*').eq('id', countryId).maybeSingle(),
        supabase.from('regions').select('*').eq('country_id', countryId).order('name'),
        supabase.from('building_catalog').select('*').order('category'),
        supabase.from('buildings').select('*').eq('country_id', countryId).limit(10000),
        supabase.from('military_production').select('*').eq('country_id', countryId).eq('is_delivered', false).order('finished_at'),
        supabase.from('equipment_catalog').select('*'),
        supabase.rpc('process_country_economy', { p_country_id: countryId, p_force: false, p_preview: true })
      ])

      if (eRes.error) throw eRes.error
      if (cRes.error) throw cRes.error
      if (rRes.error) throw rRes.error
      if (catRes.error) throw catRes.error
      if (bRes.error) throw bRes.error
      if (prodRes.error) throw prodRes.error
      if (eqCatRes.error) throw eqCatRes.error
      
      if (rpcRes.error) throw new Error(rpcRes.error.message)
      if (!rpcRes.data) throw new Error('A RPC de economia não retornou dados.')

      setEconomy(eRes.data || null)
      setCountryData(cRes.data || null)
      setRegions(rRes.data || [])
      setCatalog(catRes.data || [])
      
      const bWithCat: Building[] = (bRes.data || []).map((building: BuildingRow) => {
        const catalogItem = (catRes.data || []).find(c => c.type === building.building_type)
        const region = (rRes.data || []).find(r => r.id === building.region_id)
        return { ...building, building_catalog: catalogItem, region }
      })
      setBuildings(bWithCat)

      const prodWithCat: MilitaryProduction[] = (prodRes.data || []).map((prod: MilitaryProductionRow) => {
        const equip = (eqCatRes.data || []).find(e => e.type === prod.unit_type)
        return { ...prod, equipment_catalog: equip }
      })
      
      setMilitaryProduction(prodWithCat)
      setEquipmentCatalog(eqCatRes.data || [])
      setEconomyRpc(rpcRes.data)

    } catch (err: any) {
      setError(err.message)
      console.error('useEco fetchAll error:', err)
    } finally {
      lastLoadedIdRef.current = countryId
      setLoading(false)
      fetchingRef.current = false
    }
  }, [countryId, deliverCompletedItems])

  useEffect(() => {
    if (!countryId) {
      setLoading(false)
      return
    }
    if (lastLoadedIdRef.current !== countryId) {
      fetchAll(false, true)
    }
  }, [countryId, fetchAll])

  useEffect(() => {
    if (!countryId) return
    const interval = setInterval(async () => {
      await fetchAll(true, true)
    }, 30000)
    return () => clearInterval(interval)
  }, [countryId, fetchAll])

  const getBuildingPreview = useCallback(async (regionId: string, buildingType: string, quantity: number): Promise<any> => {
    if (!countryId) return null
    try {
      const { data, error } = await supabase.rpc('get_building_cost_preview', {
        p_country_id: countryId,
        p_region_id: regionId,
        p_building_type: buildingType,
        p_quantity: quantity
      })
      if (error) throw error
      return data
    } catch (err) {
      console.error('Erro ao buscar preview:', err)
      return null
    }
  }, [countryId])

  async function buildBuilding(regionId: string, buildingType: string, quantity: number = 1): Promise<RpcResult> {
    if (!countryId) return { success: false, error: 'País não encontrado' }

    try {
      const buildingsInRegionCategory = buildings.filter(b => b.region_id === regionId && b.building_type === buildingType)
      const currentQty = buildingsInRegionCategory.reduce((acc, b) => acc + Number(b.quantity || 1), 0)

      if (currentQty + quantity > 7) {
        return { success: false, error: `Limite de 7 edifícios por região. Você já tem ${currentQty}.` }
      }

      const { data, error } = await supabase.rpc('construct_building', {
        p_country_id: countryId,
        p_region_id: regionId,
        p_building_type: buildingType,
        p_quantity: quantity,
      })

      if (error) return { success: false, error: error.message }

      lastLoadedIdRef.current = null
      await fetchAll(true, true)
      return (data as RpcResult) ?? { success: false, error: 'Erro desconhecido' }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  }

  async function demolishBuilding(regionId: string, buildingType: string, quantity: number = 1): Promise<RpcResult> {
    if (!countryId) return { success: false, error: 'País não encontrado' }

    try {
      const currentB = buildings.find(b => b.region_id === regionId && b.building_type === buildingType)
      if (!currentB) return { success: false, error: 'Prédio não encontrado.' }
      if (currentB.quantity < quantity) return { success: false, error: 'Você não tem essa quantidade para demolir.' }

      if (currentB.quantity === quantity) {
        const { error } = await supabase.from('buildings').delete().eq('id', currentB.id)
        if (error) throw error
      } else {
        const { error } = await supabase.from('buildings').update({ quantity: currentB.quantity - quantity }).eq('id', currentB.id)
        if (error) throw error
      }

      lastLoadedIdRef.current = null
      await fetchAll(true, true)
      return { success: true }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  }

  async function produceEquipment(unitType: string, quantity: number = 1): Promise<RpcResult> {
    if (!countryId) return { success: false, error: 'País não encontrado' }

    try {
      const { data, error } = await supabase.rpc('produce_equipment', {
        p_country_id: countryId,
        p_unit_type: unitType,
        p_quantity: quantity,
      })

      if (error) return { success: false, error: error.message }

      lastLoadedIdRef.current = null
      await fetchAll(true, true)
      return (data as RpcResult) ?? { success: false, error: 'Erro desconhecido' }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  }

  const refetch = useCallback(() => {
    lastLoadedIdRef.current = null
    fetchAll(false, true)
  }, [fetchAll])

  return {
    economy, regions, buildings, catalog, countryData, militaryProduction, equipmentCatalog, economyRpc,
    loading, error, buildBuilding, demolishBuilding, produceEquipment, getBuildingPreview, refetch,
  }
}
