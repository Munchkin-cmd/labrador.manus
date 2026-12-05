// ============================================================
// useMenu.ts - VERSÃO FINAL ATUALIZADA
// ============================================================

import { useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useAuthStore } from '@/store/authStore'

export function useEconomy() {
  const { country } = useAuthStore()
  const [economy, setEconomy] = useState<any>(null)
  const [military, setMilitary] = useState<any>(null)
  const [buildings, setBuildings] = useState<any[]>([])
  const [taxes, setTaxes] = useState<any>(null)
  const [budget, setBudget] = useState<{ income: number; expenses: number; netBalance: number } | null>(null)
  const [loading, setLoading] = useState(true)
  const fetchingRef = useRef(false)
  const lastLoadedIdRef = useRef<number | null>(null)

  const fetchData = useCallback(async () => {
    if (!country?.id) {
      setEconomy(null); setMilitary(null); setBuildings([]); setTaxes(null); setBudget(null); setLoading(false)
      return
    }

    if (fetchingRef.current || lastLoadedIdRef.current === country.id) return

    fetchingRef.current = true
    setLoading(true)

    try {
      const [e, m, b, t, rpcRes] = await Promise.all([
        supabase.from('economy').select('*').eq('country_id', country.id).maybeSingle(),
        supabase.from('military').select('*').eq('country_id', country.id).maybeSingle(),
        supabase.from('buildings').select('*').eq('country_id', country.id).eq('is_built', true),
        supabase.from('taxes').select('*').eq('country_id', country.id).maybeSingle(),
        // ✅ CORREÇÃO: Adicionado o p_force: false
        supabase.rpc('process_country_economy', { 
          p_country_id: country.id, 
          p_force: false,
          p_preview: true 
        })
      ])

      setEconomy(e.data)
      setMilitary(m.data)
      setBuildings(b.data ?? [])
      setTaxes(t.data)
      
      // ✅ CORREÇÃO DE BUILD: o retorno do RPC é tipado como Json,
      // então afirmamos o formato esperado antes de ler os campos.
      if (rpcRes.data) {
        const d = rpcRes.data as unknown as {
          gross_revenue?: number
          expenses?: number
          net_revenue?: number
        }
        setBudget({
          income: d.gross_revenue || 0,
          expenses: d.expenses || 0,
          netBalance: d.net_revenue || 0,
        })
      }
      lastLoadedIdRef.current = country.id
    } catch (err) {
      console.error('Erro ao buscar economia:', err)
    } finally {
      setLoading(false)
      fetchingRef.current = false
    }
  }, [country?.id])

  useEffect(() => {
    if (country?.id && lastLoadedIdRef.current !== country.id) fetchData()
    else if (!country?.id) {
      setEconomy(null); setMilitary(null); setBuildings([]); setTaxes(null); setBudget(null); setLoading(false)
    }
  }, [country?.id, fetchData])

  return { economy, military, buildings, taxes, budget, loading, refetch: fetchData }
}

// ─── BRIEFING (Notificações e Propostas) ──
export function useBriefing() {
  const { country } = useAuthStore()
  const [notifications, setNotifications] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const fetchingRef = useRef(false)
  const lastLoadedIdRef = useRef<number | null>(null)

  const fetchInitial = useCallback(async () => {
    if (!country?.id) { setNotifications([]); setLoading(false); return }
    if (fetchingRef.current || lastLoadedIdRef.current === country.id) return
    fetchingRef.current = true; setLoading(true)

    try {
      const { data, error } = await supabase.from('notifications').select('*').eq('country_id', country.id).order('created_at', { ascending: false }).limit(50)
      if (error) throw error
      setNotifications(data ?? []); lastLoadedIdRef.current = country.id
    } catch (err) {
      console.error('❌ [useBriefing] Erro crítico:', err)
    } finally {
      setLoading(false); fetchingRef.current = false
    }
  }, [country?.id])

  useEffect(() => {
    if (!country?.id) { setNotifications([]); setLoading(false); return }
    if (lastLoadedIdRef.current !== country.id) fetchInitial()

    const channel = supabase.channel(`notifications_${country.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, (payload) => {
        if (payload.new.country_id === country.id) setNotifications(prev => [payload.new, ...prev])
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notifications' }, (payload) => {
        if (payload.new.country_id === country.id) setNotifications(prev => prev.map(n => (n.id === payload.new.id ? payload.new : n)))
      }).subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [country?.id, fetchInitial])

  const markRead = useCallback(async (id: string) => {
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, is_read: true } : n)))
    await supabase.from('notifications').update({ is_read: true }).eq('id', id)
  }, [])

  const markAllRead = useCallback(async () => {
    if (!country?.id) return
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })))
    await supabase.from('notifications').update({ is_read: true }).eq('country_id', country.id).eq('is_read', false)
  }, [country?.id])

  const handleProposalAction = useCallback(async (notificationId: string, action: 'accept' | 'reject') => {
    try {
      const { data, error } = await supabase.rpc('process_diplomacy_proposal', { p_notification_id: notificationId, p_action: action })
      if (error) throw error
      setNotifications(prev => prev.map(n => (n.id === notificationId ? { ...n, is_read: true } : n)))
      return data as { success: boolean; message?: string; error?: string }
    } catch (err: any) {
      console.error('❌ [useBriefing] Erro ao processar proposta:', err)
      return { success: false, error: err.message }
    }
  }, [])

  return { notifications, loading, markRead, markAllRead, refetch: fetchInitial, handleProposalAction }
}

// ─── MARKET ─────────────────────────────────────────────────
export function useMarket() {
  const { country } = useAuthStore()
  const [offers, setOffers] = useState<any[]>([])
  const [myOffers, setMyOffers] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const fetchingRef = useRef(false)
  const lastLoadedIdRef = useRef<number | null>(null)

  const fetchAll = useCallback(async (force = false) => {
    if (!country?.id) { setOffers([]); setMyOffers([]); setLoading(false); return }
    if (fetchingRef.current || (!force && lastLoadedIdRef.current === country.id)) return
    fetchingRef.current = true; setLoading(true)

    try {
      const [all, mine] = await Promise.all([
        supabase.from('market').select('*, countries(name, flag_emoji)').in('status', ['open', 'partial']).order('created_at', { ascending: false }).limit(50),
        supabase.from('market').select('*').eq('country_id', country.id).in('status', ['open', 'partial']).order('created_at', { ascending: false }),
      ])
      setOffers(all.data ?? []); setMyOffers(mine.data ?? []); lastLoadedIdRef.current = country.id
    } catch (err) {
      console.error('Erro ao buscar mercado:', err)
    } finally {
      setLoading(false); fetchingRef.current = false
    }
  }, [country?.id])

  useEffect(() => {
    if (!country?.id) return
    if (lastLoadedIdRef.current !== country.id) fetchAll()

    const channel = supabase.channel('market_realtime')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'market' }, (payload) => {
        if (payload.new.status === 'open' || payload.new.status === 'partial') {
          setOffers(prev => [payload.new, ...prev].slice(0, 50))
          if (payload.new.country_id === country.id) setMyOffers(prev => [payload.new, ...prev])
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'market' }, (payload) => {
        setOffers(prev => {
          const exists = prev.some(o => o.id === payload.new.id)
          if (!exists && (payload.new.status === 'open' || payload.new.status === 'partial')) return [payload.new, ...prev].slice(0, 50)
          return prev.map(o => (o.id === payload.new.id ? payload.new : o)).filter(o => o.status === 'open' || o.status === 'partial')
        })
        setMyOffers(prev => {
          if (payload.new.country_id !== country.id) return prev
          const exists = prev.some(o => o.id === payload.new.id)
          if (!exists && (payload.new.status === 'open' || payload.new.status === 'partial')) return [payload.new, ...prev]
          return prev.map(o => (o.id === payload.new.id ? payload.new : o)).filter(o => o.status === 'open' || o.status === 'partial')
        })
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'market' }, (payload) => {
        setOffers(prev => prev.filter(o => o.id !== payload.old.id))
        setMyOffers(prev => prev.filter(o => o.id !== payload.old.id))
      }).subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [country?.id, fetchAll])

  async function placeOrder(resource: string, type: string, qty: number, price: number) {
    if (!country?.id) return
    const { data, error } = await supabase.rpc('place_market_order', { p_country_id: country.id, p_resource: resource, p_order_type: type, p_quantity: qty, p_price: price })
    if (error) return { success: false, error: error.message }
    await fetchAll(true); return data
  }

  async function buyOffer(orderId: string, qty: number) {
    if (!country?.id) return
    const { data, error } = await supabase.rpc('execute_market_transaction', { p_order_id: orderId, p_buyer_id: country.id, p_quantity: qty })
    if (error) return { success: false, error: error.message }
    await fetchAll(true); return data
  }

  async function cancelOrder(orderId: string) {
    if (!country?.id) return { success: false, error: 'País não encontrado' }
    try {
      const { data, error } = await supabase.rpc('cancel_market_order', { p_country_id: country.id, p_order_id: orderId })
      if (error) throw error
      await fetchAll(true)
      return data as { success: boolean; message?: string; error?: string }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  }

  return { offers, myOffers, loading, placeOrder, buyOffer, cancelOrder, refetch: fetchAll }
}

// ─── CONFIGURAÇÕES ──────────────────────────────────────────
export function useConfiguracoes() {
  const { country } = useAuthStore()
  const [data, setData] = useState<any>(null)
  const [profile, setProfile] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const fetchingRef = useRef(false)
  const lastLoadedIdRef = useRef<number | null>(null)

  const fetchData = useCallback(async () => {
    if (!country?.id) return setLoading(false)
    if (fetchingRef.current || lastLoadedIdRef.current === country.id) return
    fetchingRef.current = true; setLoading(true)

    try {
      const [c] = await Promise.all([supabase.from('countries').select('*').eq('id', country.id).maybeSingle()])
      setData(c.data)
      setProfile({ flag_url: c.data?.flag_url, leader_url: c.data?.leader_url, banner_urls: c.data?.banner_urls })
      lastLoadedIdRef.current = country.id
    } catch (err) {
      console.error('Erro ao buscar configurações:', err)
    } finally {
      setLoading(false); fetchingRef.current = false
    }
  }, [country?.id])

  useEffect(() => {
    if (country?.id && lastLoadedIdRef.current !== country.id) fetchData()
    else if (!country?.id) { setData(null); setProfile(null); setLoading(false) }
  }, [country?.id, fetchData])

  async function saveCountry(fields: any) {
    setSaving(true)
    const { error } = await supabase.from('countries').update(fields).eq('id', country!.id)
    if (!error) setData((prev: any) => ({ ...prev, ...fields }))
    setSaving(false); return { success: !error }
  }

  async function saveProfile(fields: any) {
    setSaving(true)
    const { error } = await supabase.from('countries').update(fields).eq('id', country!.id)
    if (!error) setProfile((prev: any) => ({ ...prev, ...fields }))
    setSaving(false); return { success: !error }
  }

  async function abandonCountry(): Promise<{ success: boolean; error?: string; message?: string }> {
    try {
      const { data, error } = await supabase.rpc('abandon_country')
      if (error) throw error
      return data as { success: boolean; error?: string; message?: string }
    } catch (err: any) {
      console.error('❌ Erro ao abandonar país:', err)
      return { success: false, error: err.message }
    }
  }

  return { data, profile, loading, saving, saveCountry, saveProfile, abandonCountry }
}

// ─── IMPOSTOS ───────────────────────────────────────────────
export function useTaxes() {
  const { country } = useAuthStore()
  const [taxes, setTaxes] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const fetchingRef = useRef(false)
  const lastLoadedIdRef = useRef<number | null>(null)

  const fetchTaxes = useCallback(async () => {
    if (!country?.id) return setLoading(false)
    if (fetchingRef.current || lastLoadedIdRef.current === country.id) return
    fetchingRef.current = true; setLoading(true)

    try {
      const { data } = await supabase.from('taxes').select('*').eq('country_id', country.id).maybeSingle()
      setTaxes(data); lastLoadedIdRef.current = country.id
    } catch (err) {
      console.error('Erro ao buscar impostos:', err)
    } finally {
      setLoading(false); fetchingRef.current = false
    }
  }, [country?.id])

  useEffect(() => {
    if (country?.id && lastLoadedIdRef.current !== country.id) fetchTaxes()
    else if (!country?.id) { setTaxes(null); setLoading(false) }
  }, [country?.id, fetchTaxes])

  async function saveTaxes(updated: any) {
    setSaving(true)
    if (!country) return { success: false, error: 'País não encontrado' }
    const limitTax = (val: any) => Math.min(60, Math.max(1, Number(val) || 1))
    const updateData = {
      country_id: country.id,
      income_tax: limitTax(updated.income_tax),
      property_tax: limitTax(updated.property_tax),
      manufacturing_tax: limitTax(updated.manufacturing_tax),
    }
    const { error: taxError } = await supabase.from('taxes').upsert(updateData, { onConflict: 'country_id' })
    if (taxError) {
      console.error('❌ Erro ao atualizar impostos:', taxError)
      setSaving(false); return { success: false, error: taxError.message }
    }
    setTaxes((prev: any) => ({ ...prev, ...updateData }))
    setSaving(false); return { success: true }
  }

  return { taxes, loading, saving, saveTaxes }
}