'use client'

// src/components/GameTour.tsx
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import { TOUR_STEPS, TourStep } from '@/lib/tourSteps'

const STORAGE_KEY = 'labrador_tour_v1'
const PAD = 8
const TOOLTIP_W = 320
const TOOLTIP_H = 210
const FIND_TIMEOUT_MS = 4000

interface Saved { step: number; done: boolean }

function load(): Saved {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw)
  } catch {}
  return { step: 0, done: false }
}

function save(s: Saved) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)) } catch {}
}

interface Box { top: number; left: number; width: number; height: number }

function hasTarget(step?: TourStep) {
  return !!(step && (step.target || step.selector || step.text))
}

/** Acha o elemento do passo: data-tour -> selector -> texto visível. */
function resolveTarget(step: TourStep): HTMLElement | null {
  if (step.target) {
    const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`)
    if (el) return el
  }
  if (step.selector) {
    try {
      const el = document.querySelector<HTMLElement>(step.selector)
      if (el) return step.closest ? (el.closest<HTMLElement>(step.closest) ?? el) : el
    } catch {}
  }
  if (step.text) {
    const needles = (Array.isArray(step.text) ? step.text : [step.text]).map(t => t.toLowerCase())
    const all = Array.from(document.querySelectorAll<HTMLElement>('h1,h2,h3,h4,p,span,button,a,label,div'))
    for (const needle of needles) {
      const hit = all.find(el => {
        const t = el.textContent?.toLowerCase() ?? ''
        if (!t.includes(needle)) return false
        // pega o elemento mais interno que contém o texto
        return Array.from(el.children).every(c => !(c.textContent?.toLowerCase() ?? '').includes(needle))
      })
      if (hit) return step.closest ? (hit.closest<HTMLElement>(step.closest) ?? hit) : hit
    }
  }
  return null
}

interface TourCtx {
  active: boolean
  /** Reinicia do primeiro passo (use em "Rever tutorial"). */
  restart: () => void
}

const Ctx = createContext<TourCtx>({
  active: false,
  restart: () => console.warn('[tour] TourProvider NÃO está montado: envolva o layout do jogo com <TourProvider>.'),
})
export const useTour = () => useContext(Ctx)

export function TourProvider({ children, autoStart = true }: { children: React.ReactNode; autoStart?: boolean }) {
  const router = useRouter()
  // normaliza (remove "/" final) para comparar com a rota dos passos
  const pathname = (usePathname() ?? '').replace(/\/+$/, '') || '/'

  const [active, setActive] = useState(false)
  const [index, setIndex] = useState(0)
  const [box, setBox] = useState<Box | null>(null)
  const [notFound, setNotFound] = useState(false)

  const step = TOUR_STEPS[index]
  const isLast = index === TOUR_STEPS.length - 1

  // ── diagnóstico (console do navegador, filtro "[tour]") ────────────────────
  useEffect(() => {
    console.info('[tour] provider montado em', pathname)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    console.info('[tour]', { active, passo: step?.id, rotaDoPasso: step?.route ?? '(qualquer)', rotaAtual: pathname })
  }, [active, step, pathname])

  // ── início automático para quem ainda não concluiu ─────────────────────────
  useEffect(() => {
    if (!autoStart) return
    const saved = load()
    if (!saved.done) {
      setIndex(Math.min(saved.step, TOUR_STEPS.length - 1))
      setActive(true)
    }
  }, [autoStart])

  const finish = useCallback(() => {
    setActive(false)
    setBox(null)
    save({ step: 0, done: true })
  }, [])

  const restart = useCallback(() => {
    save({ step: 0, done: false })
    setIndex(0)
    setBox(null)
    setNotFound(false)
    setActive(true)
  }, [])

  const goTo = useCallback((i: number) => {
    const n = Math.max(0, Math.min(i, TOUR_STEPS.length - 1))
    setBox(null)
    setNotFound(false)
    setIndex(n)
    save({ step: n, done: false })
  }, [])

  const next = useCallback(() => {
    if (index >= TOUR_STEPS.length - 1) finish()
    else goTo(index + 1)
  }, [index, finish, goTo])

  const prev = useCallback(() => goTo(index - 1), [goTo, index])

  // ── navega sozinho até a rota do passo (só se o passo definir "route") ─────
  useEffect(() => {
    if (active && step?.route && step.route !== pathname) router.push(step.route)
  }, [active, step, pathname, router])

  // ── acompanha o elemento destacado (posição muda com scroll/animação) ──────
  useEffect(() => {
    if (!active || !hasTarget(step)) return
    if (step.route && step.route !== pathname) return

    let raf = 0
    let scrolled = false
    const startedAt = performance.now()
    setNotFound(false)

    const loop = () => {
      const el = resolveTarget(step)
      if (el) {
        if (!scrolled) {
          el.scrollIntoView({ block: 'center', behavior: 'smooth' })
          scrolled = true
        }
        const r = el.getBoundingClientRect()
        setBox(prev =>
          prev && prev.top === r.top && prev.left === r.left && prev.width === r.width && prev.height === r.height
            ? prev
            : { top: r.top, left: r.left, width: r.width, height: r.height }
        )
        setNotFound(false)
      } else {
        setBox(null)
        if (performance.now() - startedAt > FIND_TIMEOUT_MS) setNotFound(true)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [active, step, pathname])

  // ── passos interativos: "click" (clicar no destaque) e "submit" (digitar e enviar) ──
  const nextRef = useRef(next)
  nextRef.current = next
  useEffect(() => {
    if (!active || !hasTarget(step)) return
    const mode = step.advanceOn
    if (mode !== 'click' && mode !== 'submit') return

    const inside = (t: EventTarget | null) => {
      const el = resolveTarget(step)
      return !!el && t instanceof Node && el.contains(t)
    }
    // "submit": todos os campos de texto/número da área precisam estar preenchidos
    const filled = () => {
      const el = resolveTarget(step)
      if (!el) return false
      const inputs = Array.from(
        el.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
          'input:not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="hidden"]), textarea'
        )
      )
      return inputs.length > 0 && inputs.every(i => i.value.trim().length > 0)
    }

    const onClick = (e: MouseEvent) => {
      if (!inside(e.target)) return
      if (mode === 'click') { nextRef.current(); return }
      const btn = (e.target as HTMLElement).closest('button')
      if (!btn) return
      if (step.submitButton && !(btn.textContent ?? '').toLowerCase().includes(step.submitButton.toLowerCase())) return
      if (filled()) setTimeout(() => nextRef.current(), 700)
    }
    const onKey = (e: KeyboardEvent) => {
      if (mode === 'submit' && e.key === 'Enter' && inside(e.target) && filled()) setTimeout(() => nextRef.current(), 700)
    }

    document.addEventListener('click', onClick, true)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [active, step])

  // ── Esc pula o tour ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') finish() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, finish])

  // ── render ─────────────────────────────────────────────────────────────────
  const onRoute = active && !!step && (!step.route || step.route === pathname)
  const waitingForTarget = hasTarget(step) && !box && !notFound
  const showOverlay = onRoute && !waitingForTarget
  const interactive = (step?.advanceOn === 'click' || step?.advanceOn === 'submit') && !!box
  // se o item do menu não for achado, oferece ir direto para a página
  const canGo = !!step?.goTo && !box && notFound

  return (
    <Ctx.Provider value={{ active, restart }}>
      {children}

      {showOverlay && step && (
        <>
          {/* Bloqueia cliques fora do tour (exceto em passos interativos) */}
          {!interactive && <div className="fixed inset-0 z-[9998]" />}

          {/* Escurecimento + caixa de destaque */}
          {box ? (
            <div
              className="fixed z-[9998] rounded-lg pointer-events-none ring-2 ring-primary transition-all duration-200"
              style={{
                top: box.top - PAD,
                left: box.left - PAD,
                width: box.width + PAD * 2,
                height: box.height + PAD * 2,
                boxShadow: '0 0 0 9999px rgba(0,0,0,0.78), 0 0 24px 4px rgba(59,130,246,0.55)',
              }}
            />
          ) : (
            <div className="fixed inset-0 z-[9998] pointer-events-none" style={{ backgroundColor: 'rgba(0,0,0,0.78)' }} />
          )}

          <TourTooltip
            title={step.title}
            body={step.body}
            box={box}
            placement={step.placement}
            index={index}
            total={TOUR_STEPS.length}
            isLast={isLast}
            interactive={interactive}
            hint={step.hint}
            onGo={canGo ? () => { router.push(step.goTo!); next() } : undefined}
            onNext={next}
            onPrev={prev}
            onSkip={finish}
          />
        </>
      )}
    </Ctx.Provider>
  )
}

function TourTooltip({
  title, body, box, placement, index, total, isLast, interactive, hint, onGo, onNext, onPrev, onSkip,
}: {
  title: string
  body: string
  box: Box | null
  placement?: 'top' | 'bottom' | 'left' | 'right'
  index: number
  total: number
  isLast: boolean
  interactive: boolean
  hint?: string
  onGo?: () => void
  onNext: () => void
  onPrev: () => void
  onSkip: () => void
}) {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768
  const mobile = vw < 640

  let style: React.CSSProperties
  if (!box) {
    style = { top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: Math.min(TOOLTIP_W + 40, vw - 32) }
  } else if (mobile) {
    // No celular o cartão fica fixo no lado oposto ao destaque
    const targetInLowerHalf = box.top + box.height / 2 > vh / 2
    style = targetInLowerHalf ? { top: 16, left: 16, right: 16 } : { bottom: 16, left: 16, right: 16 }
  } else if (box.height > vh * 0.6) {
    // Destaque muito grande (ex.: mapa): cartão fixo embaixo, no centro
    style = { bottom: 24, left: '50%', transform: 'translateX(-50%)', width: TOOLTIP_W }
  } else {
    const w = TOOLTIP_W
    let pos = placement ?? 'bottom'
    const spaceBelow = vh - (box.top + box.height + PAD)
    const spaceAbove = box.top - PAD
    if (pos === 'bottom' && spaceBelow < TOOLTIP_H + 16 && spaceAbove > spaceBelow) pos = 'top'
    if (pos === 'top' && spaceAbove < TOOLTIP_H + 16 && spaceBelow > spaceAbove) pos = 'bottom'

    let top = 0
    let left = 0
    if (pos === 'bottom') { top = box.top + box.height + PAD + 12; left = box.left + box.width / 2 - w / 2 }
    else if (pos === 'top') { top = box.top - PAD - 12 - TOOLTIP_H; left = box.left + box.width / 2 - w / 2 }
    else if (pos === 'left') { top = box.top + box.height / 2 - TOOLTIP_H / 2; left = box.left - PAD - 12 - w }
    else { top = box.top + box.height / 2 - TOOLTIP_H / 2; left = box.left + box.width + PAD + 12 }

    left = Math.max(16, Math.min(left, vw - w - 16))
    top = Math.max(16, Math.min(top, vh - TOOLTIP_H - 16))
    style = { top, left, width: w }
  }

  return (
    <div
      className="fixed z-[9999] bg-[#1a1a2e] border border-primary/40 rounded-xl shadow-2xl p-4 flex flex-col gap-3"
      style={style}
      role="dialog"
      aria-live="polite"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-white font-bold text-base leading-snug">{title}</h3>
        <button onClick={onSkip} aria-label="Pular tutorial" className="text-white/40 hover:text-white shrink-0">
          <X size={16} />
        </button>
      </div>

      <p className="text-white/70 text-sm leading-relaxed">{body}</p>

      {interactive && (
        <p className="text-primary text-xs font-bold font-mono uppercase tracking-wider">
          {hint ?? '👆 Clique no item destacado para continuar'}
        </p>
      )}

      <div className="h-1 bg-white/10 rounded-full overflow-hidden">
        <div className="h-full bg-primary transition-all" style={{ width: `${((index + 1) / total) * 100}%` }} />
      </div>

      <div className="flex items-center justify-between">
        <span className="text-[10px] text-white/40 font-mono uppercase tracking-widest">
          Passo {index + 1} de {total}
        </span>
        <div className="flex items-center gap-2">
          {index > 0 && (
            <button onClick={onPrev} className="text-xs font-bold text-white/60 hover:text-white px-2 py-1.5">
              Voltar
            </button>
          )}
          {onGo && (
            <button
              onClick={onGo}
              className="text-xs font-bold bg-primary hover:bg-primary-dark text-white px-4 py-1.5 rounded-lg transition-colors"
            >
              Ir agora
            </button>
          )}
          {interactive ? (
            <button onClick={onNext} className="text-xs font-bold text-white/40 hover:text-white px-2 py-1.5">
              Pular passo
            </button>
          ) : (
            !onGo && (
              <button
                onClick={onNext}
                className="text-xs font-bold bg-primary hover:bg-primary-dark text-white px-4 py-1.5 rounded-lg transition-colors"
              >
                {isLast ? 'Concluir' : 'Próximo'}
              </button>
            )
          )}
          {onGo && (
            <button onClick={onNext} className="text-xs font-bold text-white/40 hover:text-white px-2 py-1.5">
              Pular
            </button>
          )}
        </div>
      </div>

      {!isLast && (
        <button onClick={onSkip} className="text-[10px] text-white/30 hover:text-white/60 font-mono uppercase tracking-widest text-center">
          Pular tutorial
        </button>
      )}
    </div>
  )
}