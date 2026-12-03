'use client'

import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import TutorialSimulator from '@/components/TutorialSimulator'

export default function TutorialPage() {
  return (
    <div className="relative">
      <Link
        href="/game/home"
        className="fixed left-4 top-4 z-[60] inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#09151f]/90 px-3 py-2 text-xs font-bold text-white/65 backdrop-blur transition hover:border-cyan-300/40 hover:text-white"
      >
        <ArrowLeft size={14} />
        Voltar ao jogo
      </Link>
      <TutorialSimulator />
    </div>
  )
}
