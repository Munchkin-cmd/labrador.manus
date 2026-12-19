'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/store/authStore'
import { supabase } from '@/lib/supabase/client'
import {
  ArrowLeft, Image as ImageIcon, Check, Loader2, AlertTriangle,
  Building2, Users, Scale, Coins, Globe, FileText
} from 'lucide-react'

const IDEOLOGY_AXES = [
  { key: 'structure', category: 'Estrutura', left: 'Federal', right: 'Unitário' },
  { key: 'representation', category: 'Representação', left: 'Democracia', right: 'Autocracia' },
  { key: 'power', category: 'Poder', left: 'Segurança', right: 'Liberdade' },
  { key: 'immigration', category: 'Imigração', left: 'Assimilação', right: 'Multicultura' },
  { key: 'diplomacy', category: 'Diplomacia', left: 'Militarista', right: 'Pacifista' },
  { key: 'intervention', category: 'Intervenção', left: 'Não intervencionista', right: 'Nacionalista' },
  { key: 'economy', category: 'Economia', left: 'Público', right: 'Privado' },
  { key: 'control', category: 'Controle', left: 'Planejamento', right: 'Livre mercado' },
  { key: 'trade', category: 'Comércio', left: 'Protecionismo', right: 'Globalismo' },
  { key: 'religion', category: 'Religião', left: 'Irreligioso', right: 'Religioso' },
  { key: 'moral', category: 'Moral', left: 'Progressista', right: 'Tradicionalista' },
  { key: 'technology', category: 'Tecnologia', left: 'Tecnologia', right: 'Biologia' },
]

const POLICY_CATEGORIES = [
  { key: 'governo', label: 'Governo', Icon: Building2 },
  { key: 'sociedade', label: 'Sociedade', Icon: Users },
  { key: 'lei_ordem', label: 'Lei e Ordem', Icon: Scale },
  { key: 'economia', label: 'Economia', Icon: Coins },
  { key: 'internacional', label: 'Internacional', Icon: Globe },
]

type CreatePolicyResult = { success: boolean; error?: string; policy_id?: string }

export default function CreatePolicyPage() {
  const router = useRouter()
  const { country } = useAuthStore()

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [category, setCategory] = useState('')
  const [selectedEffects, setSelectedEffects] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const toggleAxis = (key: string) => {
    setSelectedEffects(prev => {
      const copy = { ...prev }
      if (copy[key] !== undefined) delete copy[key]
      else copy[key] = 0
      return copy
    })
  }

  const handleValueChange = (key: string, val: number) => {
    setSelectedEffects(prev => ({ ...prev, [key]: val }))
  }

  const handleSubmit = async () => {
    if (!country?.id) return
    if (!title) return setError('Preencha o título.')
    if (!description) return setError('Preencha a descrição.')
    if (!category) return setError('Selecione uma categoria.')
    if (Object.keys(selectedEffects).length === 0) return setError('Marque pelo menos um eixo ideológico.')

    setLoading(true)
    setError('')

    try {
      const { data, error: rpcError } = await supabase.rpc('create_policy', {
        p_country_id: country.id,
        p_title: title,
        p_description: description,
        p_context: '',
        p_image_url: imageUrl,
        p_effects: selectedEffects,
        p_type: category,
      })

      if (rpcError) {
        setError(rpcError.message)
        return
      }

      const res = data as CreatePolicyResult | null
      if (!res?.success) {
        setError(res?.error || 'Erro ao criar política.')
        return
      }

      router.push('/game/politicas')
    } catch (err) {
      console.error('Erro ao criar política:', err)
      setError(err instanceof Error ? err.message : 'Erro ao criar política.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col w-full pb-12 pt-68">
      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3">

        {/* HEADER PADRONIZADO (estilo ONU · ASSEMBLEIA GERAL) */}
        <div className="flex items-center gap-2 pl-0.5 mb-1">
          <button
            onClick={() => router.back()}
            className="bg-black/60 hover:bg-black/90 text-white p-1.5 rounded-sm backdrop-blur-md border border-[#1B2A44] transition-all shrink-0"
            aria-label="Voltar"
          >
            <ArrowLeft size={14} />
          </button>
          <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
          <FileText size={14} className="text-primary shrink-0" />
          <h1 className="text-[11px] md:text-sm font-bold text-white uppercase tracking-widest truncate">
            Criar Nova Política
          </h1>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-400 p-2.5 rounded-sm font-mono text-[11px] flex items-center gap-2">
            <AlertTriangle size={14} />
            {error}
          </div>
        )}

        <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-3 shadow-lg flex flex-col gap-3">

          <div>
            <label className="text-[10px] text-white/50 uppercase font-mono mb-1.5 block tracking-widest">
              Imagem de Capa (URL)
            </label>
            <div className="w-full h-40 rounded-sm border-2 border-dashed border-white/20 bg-black/30 flex flex-col items-center justify-center relative overflow-hidden">
              {imageUrl ? (
                <img src={imageUrl} alt="Preview" className="w-full h-full object-cover" />
              ) : (
                <div className="flex flex-col items-center text-white/40">
                  <ImageIcon size={28} className="mb-1.5" />
                  <span className="text-[10px] font-mono uppercase tracking-widest">Cole a URL abaixo</span>
                </div>
              )}
            </div>
            <input
              type="text"
              placeholder="https://..."
              value={imageUrl}
              onChange={e => setImageUrl(e.target.value)}
              className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-white text-[11px] mt-1.5 focus:border-primary focus:outline-none font-mono"
            />
          </div>

          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
              <label className="text-[10px] text-white/70 uppercase font-mono tracking-widest">
                Categoria da Política
              </label>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-1.5">
              {POLICY_CATEGORIES.map(({ key, label, Icon }) => {
                const isSelected = category === key
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCategory(key)}
                    className={`flex flex-col items-center justify-center gap-1 p-2 rounded-sm border transition-colors text-center ${
                      isSelected
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-[#1B2A44] bg-[#101A2E] text-white/60 hover:border-primary/40 hover:text-white'
                    }`}
                  >
                    <Icon size={16} />
                    <span className="text-[9px] font-bold uppercase tracking-wider">{label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <label className="text-[10px] text-white/50 uppercase font-mono mb-1.5 block tracking-widest">
              Título da Política
            </label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-white text-[11px] focus:border-primary focus:outline-none font-mono"
              placeholder="Ex: Reforma Agrária"
            />
          </div>

          <div>
            <label className="text-[10px] text-white/50 uppercase font-mono mb-1.5 block tracking-widest">
              Descrição
            </label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              className="w-full bg-[#101A2E] border border-[#1B2A44] rounded-sm p-2 text-white text-[11px] h-20 resize-none focus:border-primary focus:outline-none font-mono"
              placeholder="O que essa política faz..."
            />
          </div>

          <div className="border-t border-[#1B2A44] pt-3">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
              <h3 className="text-[11px] font-bold text-white uppercase tracking-widest">
                Impacto Ideológico
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
              {IDEOLOGY_AXES.map(axis => {
                const isSelected = selectedEffects[axis.key] !== undefined
                return (
                  <div
                    key={axis.key}
                    className={`border rounded-sm p-2 transition-colors ${
                      isSelected ? 'border-primary bg-primary/5' : 'border-[#1B2A44] bg-[#101A2E]'
                    }`}
                  >
                    <label className="flex items-center gap-2 cursor-pointer">
                      <div
                        className={`w-3.5 h-3.5 rounded-sm border flex items-center justify-center ${
                          isSelected ? 'bg-primary border-primary' : 'border-white/20'
                        }`}
                      >
                        {isSelected && <Check size={10} className="text-[#05202E]" />}
                      </div>
                      <input
                        type="checkbox"
                        className="hidden"
                        checked={isSelected}
                        onChange={() => toggleAxis(axis.key)}
                      />
                      <span className="text-[10px] font-bold text-white uppercase tracking-wider">
                        {axis.category}
                      </span>
                    </label>

                    {isSelected && (
                      <div className="flex items-center justify-between gap-1.5 mt-1.5">
                        <span className="text-[9px] text-white/50 uppercase w-1/3 text-left leading-tight">
                          {axis.left}
                        </span>
                        <input
                          type="number"
                          min={-100}
                          max={100}
                          value={selectedEffects[axis.key]}
                          onChange={e => handleValueChange(axis.key, Number(e.target.value))}
                          className="w-14 bg-black/50 border border-[#1B2A44] rounded-sm text-center text-white font-mono text-[11px] py-0.5 focus:border-primary focus:outline-none"
                        />
                        <span className="text-[9px] text-white/50 uppercase w-1/3 text-right leading-tight">
                          {axis.right}
                        </span>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          <div className="bg-yellow-500/10 border border-yellow-500/30 p-2.5 rounded-sm flex items-center justify-between">
            <span className="text-[10px] font-mono text-yellow-400 uppercase tracking-wider">
              Custo de Criação
            </span>
            <span className="font-bold text-yellow-400 font-mono text-[11px]">
              3.000 Dinheiro + 300 Ouro
            </span>
          </div>

          <button
            onClick={handleSubmit}
            disabled={loading}
            className="w-full bg-primary hover:bg-primary-dark disabled:opacity-50 text-[#05202E] font-black py-2.5 rounded-sm transition-colors flex items-center justify-center gap-2 text-[11px] uppercase tracking-wider"
          >
            {loading ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <>
                <Check size={16} /> Confirmar e Criar Política
              </>
            )}
          </button>

        </div>

      </div>
    </div>
  )
}