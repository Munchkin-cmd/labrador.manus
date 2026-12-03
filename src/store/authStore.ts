import { create } from 'zustand'
import { supabase } from '@/lib/supabase/client'

interface CountrySummary {
  id: number
  name: string
  flag_emoji: string
  flag_url?: string | null 
}

interface AuthState {
  user: { id: string; email: string } | null
  country: CountrySummary | null
  loading: boolean
  setUser: (user: AuthState['user']) => void
  setCountry: (country: CountrySummary | null) => void
  setLoading: (loading: boolean) => void
  fetchUserCountry: () => Promise<void>
  signOut: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  country: null,
  loading: true,

  setUser: (user) => {
    const current = get().user
    if (user === null && current === null) return
    if (user && current && user.id === current.id && user.email === current.email) return
    set({ user })
  },

  setCountry: (country) => {
    const current = get().country
    if (country === null && current === null) return
    if (country && current && country.id === current.id && country.name === current.name && country.flag_emoji === current.flag_emoji && country.flag_url === current.flag_url) return
    set({ country })
  },

  setLoading: (loading) => {
    set({ loading })
  },

  fetchUserCountry: async () => {
    const { user } = get()
    if (!user) {
      set({ country: null, loading: false })
      return
    }

    try {
      // 1. Busca APENAS o country_id na tabela users
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('country_id') // ✅ MUDANÇA: flag_url removida daqui
        .eq('user_id', user.id)
        .maybeSingle()

      if (userError || !userData?.country_id) {
        set({ country: null, loading: false })
        return
      }

      // 2. Busca os dados do país INCLUINDO a flag_url
      const { data: countryData, error: countryError } = await supabase
        .from('countries')
        // ✅ MUDANÇA: flag_url incluída na busca
        .select('id, name, flag_emoji, flag_url') 
        .eq('id', userData.country_id)
        .maybeSingle()

      if (countryError || !countryData) {
        set({ country: null, loading: false })
        return
      }

      // 3. Salva no estado (não precisa mais mesclar objetos)
      get().setCountry(countryData)
      
    } catch (err) {
      console.error('❌ Erro inesperado:', err)
      set({ country: null })
    } finally {
      set({ loading: false })
    }
  },

  signOut: async () => {
    await supabase.auth.signOut()
    set({ user: null, country: null, loading: false })
  },
}))