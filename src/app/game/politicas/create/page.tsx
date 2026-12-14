'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/store/authStore'
import { supabase } from '@/lib/supabase/client'
import { ArrowLeft, Image as ImageIcon, Check, Loader2 } from 'lucide-react'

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

export default function CreatePolicyPage() {
  const router = useRouter()
  const { country } = useAuthStore()

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [context, setContext] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  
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
    if (!title || !description) return setError('Preencha título e descrição.')
    if (Object.keys(selectedEffects).length === 0) return setError('Marque pelo menos um eixo ideológico.')

    setLoading(true)
    setError('')

    const { data, error: rpcError } = await supabase.rpc('create_policy', {
      p_country_id: country.id,
      p_title: title,
      p_description: description,
      p_context: context,
      p_image_url: imageUrl,
      p_effects: selectedEffects
    })

    if (rpcError) {
      setError(rpcError.message)
    } else {
      const res = data as any
      if (res.success) {
        alert('✅ Política criada com sucesso!')
        router.push('/game/politica')
      } else {
        setError(res.error || 'Erro ao criar política.')
      }
    }
    setLoading(false)
  }

  return (
    <div className="flex flex-col gap-6 pb-20 pt-68 max-w-4xl mx-auto w-full px-4">
      <div className="flex items-center gap-2 mb-2">
        <button onClick={() => router.back()} className="bg-white/10 hover:bg-white/20 p-2 rounded-full transition-colors">
          <ArrowLeft size={20} className="text-white" />
        </button>
        <h1 className="text-2xl font-black text-white uppercase tracking-wider">Criar Nova Política</h1>
      </div>

      {error && <div className="bg-red-500/10 border border-red-500/30 text-red-400 p-4 rounded-lg font-mono text-sm">{error}</div>}

      <div className="bg-surface-card border border-surface-border rounded-xl p-6 shadow-lg flex flex-col gap-4">
        
        <div>
          <label className="text-xs text-white/50 uppercase font-mono mb-2 block">Imagem de Capa (URL)</label>
          <div className="w-full h-48 rounded-lg border-2 border-dashed border-white/20 bg-black/30 flex flex-col items-center justify-center relative overflow-hidden">
            {imageUrl ? (
              <img src={imageUrl} alt="Preview" className="w-full h-full object-cover" />
            ) : (
              <div className="flex flex-col items-center text-white/40">
                <ImageIcon size={32} className="mb-2" />
                <span className="text-xs font-mono uppercase tracking-widest">Cole a URL abaixo</span>
              </div>
            )}
          </div>
          <input 
            type="text" placeholder="https://..." value={imageUrl} onChange={e => setImageUrl(e.target.value)}
            className="w-full bg-black/40 border border-white/10 rounded-lg p-2 text-white text-sm mt-2 focus:border-primary focus:outline-none"
          />
        </div>

        <div>
          <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Título da Política</label>
          <input type="text" value={title} onChange={e => setTitle(e.target.value)}
            className="w-full bg-black/40 border border-white/10 rounded-lg p-2 text-white text-sm focus:border-primary focus:outline-none"
            placeholder="Ex: Reforma Agrária" />
        </div>

        <div>
          <label className="text-xs text-white/50 uppercase font-mono mb-1 block">Descrição</label>
          <textarea value={description} onChange={e => setDescription(e.target.value)}
            className="w-full bg-black/40 border border-white/10 rounded-lg p-2 text-white text-sm h-24 resize-none focus:border-primary focus:outline-none"
            placeholder="O que essa política faz..." />
        </div>

        <div className="mt-4 border-t border-white/10 pt-4">
          <h3 className="text-white font-bold text-sm uppercase tracking-widest mb-4">Impacto Ideológico</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {IDEOLOGY_AXES.map(axis => {
              const isSelected = selectedEffects[axis.key] !== undefined
              return (
                <div key={axis.key} className={`border rounded-lg p-3 transition-colors ${isSelected ? 'border-primary bg-primary/5' : 'border-white/10 bg-black/20'}`}>
                  <label className="flex items-center gap-2 cursor-pointer mb-2">
                    <div className={`w-4 h-4 rounded border flex items-center justify-center ${isSelected ? 'bg-primary border-primary' : 'border-white/20'}`}>
                      {isSelected && <Check size={12} className="text-white" />}
                    </div>
                    <input type="checkbox" className="hidden" checked={isSelected} onChange={() => toggleAxis(axis.key)} />
                    <span className="text-xs font-bold text-white uppercase">{axis.category}</span>
                  </label>
                  
                  {isSelected && (
                    <div className="flex items-center justify-between gap-2 mt-2">
                      <span className="text-[10px] text-white/50 uppercase w-1/3 text-left leading-tight">{axis.left}</span>
                      <input type="number" min={-100} max={100} value={selectedEffects[axis.key]} onChange={e => handleValueChange(axis.key, Number(e.target.value))}
                        className="w-16 bg-black/50 border border-white/20 rounded text-center text-white font-mono text-sm py-1 focus:border-primary focus:outline-none"
                      />
                      <span className="text-[10px] text-white/50 uppercase w-1/3 text-right leading-tight">{axis.right}</span>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        <div className="mt-4 bg-yellow-500/10 border border-yellow-500/30 p-3 rounded-lg flex items-center justify-between">
          <span className="text-xs font-mono text-yellow-400 uppercase">Custo de Criação</span>
          <span className="font-bold text-yellow-400 font-mono text-sm">3.000 Dinheiro + 300 Ouro</span>
        </div>

        <button onClick={handleSubmit} disabled={loading}
          className="w-full bg-primary hover:bg-primary-light disabled:opacity-50 text-white font-bold py-3 rounded-lg transition-colors flex items-center justify-center gap-2 mt-2">
          {loading ? <Loader2 size={18} className="animate-spin" /> : 'Confirmar e Criar Política'}
        </button>
      </div>
    </div>
  )
}