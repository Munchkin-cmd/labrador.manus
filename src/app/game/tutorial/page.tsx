'use client'

// src/app/game/tutorial/page.tsx
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Compass } from 'lucide-react'
import { useTour } from '@/components/GameTour'

export default function TutorialPage() {
  const router = useRouter()
  const { restart } = useTour()

  function startTour() {
    // Navegação suave (sem recarregar a página), assim a sessão do jogador não se perde.
    restart()
    router.push('/game/home')
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 px-6 text-center">
      <Link
        href="/game/home"
        className="fixed left-4 top-4 z-[60] inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#09151f]/90 px-3 py-2 text-xs font-bold text-white/65 backdrop-blur transition hover:border-cyan-300/40 hover:text-white"
      >
        <ArrowLeft size={14} />
        Voltar ao jogo
      </Link>

      <div className="w-16 h-16 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center">
        <Compass className="text-primary" size={30} />
      </div>

      <div className="max-w-md">
        <h1 className="text-white font-black text-2xl uppercase tracking-widest">Tour guiado</h1>
        <p className="text-white/60 text-sm mt-3 leading-relaxed">
          Vamos passear pelo jogo de verdade: o seu país, o chat, o parlamento e as primeiras decisões.
          Você aprende clicando nos próprios botões, sem minijogo.
        </p>
      </div>

      <button
        onClick={startTour}
        className="bg-primary hover:bg-primary-dark text-white font-bold font-mono uppercase tracking-wider px-8 py-3.5 rounded-lg transition-colors shadow-lg shadow-primary/20 text-sm"
      >
        Iniciar tour
      </button>
    </div>
  )
}