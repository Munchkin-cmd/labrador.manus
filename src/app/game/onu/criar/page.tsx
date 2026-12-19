'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import { ArrowLeft, Save, Loader2, AlertCircle, Clock, FileText } from 'lucide-react'
import { parseRpcResult } from '../parsers'

const DURATIONS: { minutes: number; label: string }[] = [
  { minutes: 30,  label: '30 min' },
  { minutes: 60,  label: '1 hora' },
  { minutes: 90,  label: '1h 30min' },
  { minutes: 120, label: '2 horas' },
  { minutes: 180, label: '3 horas' },
  { minutes: 240, label: '4 horas' },
  { minutes: 300, label: '5 horas' },
  { minutes: 360, label: '6 horas' },
]

export default function CreateResolutionPage() {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [duration, setDuration] = useState<number>(60)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSave() {
    if (!title.trim()) { setError('Título é obrigatório.'); return }
    if (!description.trim()) { setError('Descrição é obrigatória.'); return }
    setSaving(true)
    setError('')

    const { data, error: err } = await supabase.rpc('un_propose_resolution', {
      p_title: title.trim(),
      p_description: description.trim(),
      p_duration_minutes: duration,
    })

    if (err) { setError(err.message); setSaving(false); return }
    const res = parseRpcResult(data)
    if (!res.success || !res.resolution_id) {
      setError(res.error || 'Erro ao criar resolução.')
      setSaving(false)
      return
    }

    router.push(`/game/onu/resolucao/${res.resolution_id}`)
  }

  return (
    <div className="flex flex-col w-full pb-12 pt-68">
      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3">

        <div className="flex items-center gap-2">
          <Link
            href="/game/onu"
            className="text-white/50 hover:text-white bg-[#101A2E] hover:bg-white/10 border border-[#1B2A44] p-1.5 rounded-sm transition-colors"
            aria-label="Voltar"
          >
            <ArrowLeft size={16} />
          </Link>
          <div className="flex items-center gap-1.5">
            <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
            <h1 className="text-[11px] font-bold text-white uppercase tracking-widest flex items-center gap-1.5">
              <FileText size={13} className="text-primary" /> PROPOR RESOLUÇÃO
            </h1>
          </div>
        </div>

        <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-2.5 md:p-3 shadow-lg flex flex-col gap-3">

          <div>
            <label className="text-[10px] font-mono uppercase tracking-widest text-white/50 block mb-1">
              Título <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              maxLength={200}
              placeholder="Ex: Resolução sobre o fim das hostilidades no Oriente Médio"
              className="w-full bg-[#101A2E] border border-[#1B2A44] text-white text-xs px-2.5 py-2 rounded-sm focus:outline-none focus:border-primary transition-colors placeholder:text-white/30"
            />
            <p className="text-[9px] font-mono text-white/30 mt-0.5 text-right">{title.length}/200</p>
          </div>

          <div>
            <label className="text-[10px] font-mono uppercase tracking-widest text-white/50 block mb-1">
              Descrição <span className="text-red-400">*</span>
            </label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              maxLength={2000}
              placeholder="Descreva os termos e objetivos da resolução..."
              className="w-full bg-[#101A2E] border border-[#1B2A44] text-white text-xs px-2.5 py-2 rounded-sm focus:outline-none focus:border-primary transition-colors resize-y min-h-[120px] font-mono leading-relaxed placeholder:text-white/30"
            />
            <p className="text-[9px] font-mono text-white/30 mt-0.5 text-right">{description.length}/2000</p>
          </div>

          <div>
            <label className="text-[10px] font-mono uppercase tracking-widest text-white/50 mb-1 flex items-center gap-1.5">
              <Clock size={12} className="text-primary" /> Período de Votação
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {DURATIONS.map(d => (
                <button
                  key={d.minutes}
                  type="button"
                  onClick={() => setDuration(d.minutes)}
                  className={`rounded-sm border px-2 py-2 text-[10px] font-bold uppercase tracking-wider transition-colors ${
                    duration === d.minutes
                      ? 'border-primary bg-primary text-[#05202E]'
                      : 'border-[#1B2A44] bg-[#101A2E] text-white/70 hover:text-white hover:border-primary/40'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-sm border border-red-500/20 bg-red-500/10 px-2.5 py-2 text-[11px] text-red-400">
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            onClick={() => void handleSave()}
            disabled={saving || !title.trim() || !description.trim()}
            className="w-full bg-primary hover:bg-primary-dark disabled:opacity-40 disabled:cursor-not-allowed text-[#05202E] font-black font-mono uppercase tracking-wider py-2.5 rounded-sm transition-colors shadow-[0_0_12px_rgba(56,189,248,0.25)] text-[11px] flex items-center justify-center gap-1.5"
          >
            {saving
              ? <><Loader2 size={14} className="animate-spin" /> Salvando...</>
              : <><Save size={14} /> Salvar Resolução</>}
          </button>

        </div>
      </div>
    </div>
  )
}