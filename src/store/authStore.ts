'use client'

import { create } from 'zustand'
import { supabase } from '@/lib/supabase/client'

interface CountrySummary {
  id: number
  name: string
  flag_emoji: string
  flag_url?: string | null
  banner_urls?: string[] | null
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

    if (user === null && current === null) {
      return
    }

    if (
      user &&
      current &&
      user.id === current.id &&
      user.email === current.email
    ) {
      return
    }

    set({ user })
  },

  setCountry: (country) => {
    const current = get().country

    if (country === null && current === null) {
      return
    }

    if (
      country &&
      current &&
      country.id === current.id &&
      country.name === current.name &&
      country.flag_emoji === current.flag_emoji &&
      country.flag_url === current.flag_url &&
      JSON.stringify(country.banner_urls) ===
        JSON.stringify(current.banner_urls)
    ) {
      return
    }

    set({ country })
  },

  setLoading: (loading) => {
    set({ loading })
  },

  fetchUserCountry: async () => {
    const { user } = get()

    if (!user) {
      set({
        country: null,
        loading: false,
      })
      return
    }

    try {
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('country_id')
        .eq('user_id', user.id)
        .maybeSingle()

      if (userError) {
        console.error('Erro ao buscar vínculo do usuário:', userError)

        set({
          country: null,
          loading: false,
        })

        return
      }

      if (!userData?.country_id) {
        set({
          country: null,
          loading: false,
        })

        return
      }

      const { data: countryData, error: countryError } = await supabase
        .from('countries')
        .select('id, name, flag_emoji, flag_url, banner_urls')
        .eq('id', userData.country_id)
        .maybeSingle()

      if (countryError) {
        console.error('Erro ao buscar dados do país:', countryError)

        set({
          country: null,
          loading: false,
        })

        return
      }

      if (!countryData) {
        set({
          country: null,
          loading: false,
        })

        return
      }

      get().setCountry({
        id: countryData.id,
        name: countryData.name,
        flag_emoji: countryData.flag_emoji,
        flag_url: countryData.flag_url,
        banner_urls: countryData.banner_urls,
      })
    } catch (error: unknown) {
      console.error('Erro inesperado ao buscar país:', error)

      set({
        country: null,
      })
    } finally {
      set({
        loading: false,
      })
    }
  },

  signOut: async () => {
    await supabase.auth.signOut()

    set({
      user: null,
      country: null,
      loading: false,
    })
  },
}))