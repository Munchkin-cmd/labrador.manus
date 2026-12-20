'use client'

import { useRouter } from 'next/navigation'
import { Play, ArrowLeft } from 'lucide-react'

export default function TutorialPage() {
  const router = useRouter()

  function restartTour() {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('tour:v1:done')
      window.dispatchEvent(new Event('tour:open'))
    }
  }

  return (
    <div className="flex flex-col w-full pb-12 pt-68">
      <div className="flex flex-col gap-2 w-full max-w-[960px] mx-auto px-2 md:px-3">

        <div className="flex items-center gap-1.5 mb-1 pl-0.5 w-full mt-0.5">
          <button
            onClick={() => router.back()}
            className="bg-black/60 hover:bg-black/90 text-white p-1.5 rounded-sm backdrop-blur-md border border-[#1B2A44] transition-all shrink-0"
            aria-label="Voltar"
          >
            <ArrowLeft size={14} />
          </button>
          <div className="w-1 h-3.5 bg-primary rounded-sm shadow-[0_0_8px_rgba(56,189,248,0.6)] shrink-0" />
          <h1 className="text-[11px] md:text-sm font-bold text-white uppercase tracking-widest truncate">
            Tutorial
          </h1>
        </div>

        <div className="bg-[#0B1220] border border-[#1B2A44] rounded-sm p-3 md:p-4 shadow-lg flex flex-col gap-3">
          <p className="text-[11px] font-mono text-white/70 leading-relaxed">
            O tutorial guia você pelas principais telas do jogo: Home, ONU, Mapa, Ranking, Mercado, Perfil do Estado, Políticas, Ideologia, Guerra, Exército, Feed, Orçamento, Controle e Configurações.
          </p>
          <p className="text-[11px] font-mono text-white/70 leading-relaxed">
            Se quiser rever, clique no botão abaixo. O tour será reiniciado na Home.
          </p>

          <button
            onClick={restartTour}
            className="mt-1 w-full flex items-center justify-center gap-2 bg-primary hover:bg-primary-dark text-[#05202E] font-black px-4 py-2.5 rounded-sm transition-colors shadow-[0_0_12px_rgba(56,189,248,0.25)] text-[11px] uppercase tracking-wider"
          >
            <Play size={14} /> Ver tutorial novamente
          </button>
        </div>

      </div>
    </div>
  )
}