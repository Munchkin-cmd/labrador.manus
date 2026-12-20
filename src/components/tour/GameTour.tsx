'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, X, Compass } from 'lucide-react'
import { TOUR_STEPS, type TourStep } from '@/lib/tourSteps'

type Rect = { top: number; left: number; width: number; height: number }

const SPOTLIGHT_PADDING = 6
const BALLOON_WIDTH = 340
const BALLOON_HEIGHT_GUESS = 210
const BALLOON_GAP = 14
const MAX_WAIT_MS = 3000
const STORAGE_KEY = 'labrador_tour_v1'

function readSaved(): { done: boolean; step: number } {
  if (typeof window === 'undefined') return { done: false, step: 0 }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { done?: boolean; step?: number }
      return { done: Boolean(parsed.done), step: Number(parsed.step) || 0 }
    }
  } catch {}
  return { done: false, step: 0 }
}
function saveSaved(s: { done: boolean; step: number }) {
  if (typeof window === 'undefined') return
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(s)) } catch {}
}

function isVisible(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect()
  if (r.width === 0 && r.height === 0) return false
  const style = window.getComputedStyle(el)
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false
  return true
}

function applyClosest(el: HTMLElement, closest: string | undefined): HTMLElement {
  if (!closest) return el
  try {
    const parent = el.closest<HTMLElement>(closest)
    if (parent && isVisible(parent)) return parent
  } catch {}
  return el
}

function resolveTarget(step: TourStep): HTMLElement | null {
  if (step.target) {
    const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`)
    if (el && isVisible(el)) return applyClosest(el, step.closest)
  }

  if (step.selector) {
    try {
      const nodes = Array.from(document.querySelectorAll<HTMLElement>(step.selector))
      const visible = nodes.find(isVisible)
      if (visible) return applyClosest(visible, step.closest)
    } catch {}
  }

  if (step.text) {
    const needles = (Array.isArray(step.text) ? step.text : [step.text])
      .map(t => t.trim().toLowerCase())
      .filter(Boolean)

    const candidates = Array.from(
      document.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,p,span,strong,em,button,a,label,li,div')
    )

    for (const needle of needles) {
      let hit = candidates.find(el => {
        if (!isVisible(el)) return false
        const t = (el.textContent ?? '').trim().toLowerCase()
        if (t !== needle) return false
        return Array.from(el.children).every(c => (c.textContent ?? '').trim().toLowerCase() !== needle)
      })
      if (!hit) {
        hit = candidates.find(el => {
          if (!isVisible(el)) return false
          const t = (el.textContent ?? '').trim().toLowerCase()
          if (!t.includes(needle)) return false
          return Array.from(el.children).every(c => {
            const ce = c as HTMLElement
            if (!isVisible(ce)) return true
            return !(ce.textContent ?? '').trim().toLowerCase().includes(needle)
          })
        })
      }
      if (hit) return applyClosest(hit, step.closest)
    }
  }

  return null
}

function rectOf(el: HTMLElement): Rect {
  const r = el.getBoundingClientRect()
  return { top: r.top, left: r.left, width: r.width, height: r.height }
}

function isMainOrHuge(el: HTMLElement): boolean {
  const tag = el.tagName.toLowerCase()
  if (tag === 'main' || tag === 'body' || tag === 'html') return true
  const r = el.getBoundingClientRect()
  return r.height > window.innerHeight * 0.75 && r.width > window.innerWidth * 0.75
}

function ensureVisible(el: HTMLElement) {
  if (isMainOrHuge(el)) return
  const r = el.getBoundingClientRect()
  const vh = window.innerHeight
  const vw = window.innerWidth
  const inView = r.top >= 8 && r.bottom <= vh - 8 && r.left >= 8 && r.right <= vw - 8
  if (!inView) el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' })
}

function overlaps(a: { top: number; left: number; width: number; height: number }, r: Rect): boolean {
  return !(a.left + a.width < r.left || a.left > r.left + r.width || a.top + a.height < r.top || a.top > r.top + r.height)
}

function computeBalloonPosition(rect: Rect, placement: TourStep['placement']) {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const pad = BALLOON_GAP
  const bw = Math.min(BALLOON_WIDTH, vw - 24)
  const bh = BALLOON_HEIGHT_GUESS

  if (placement === 'center') {
    return { top: Math.max(24, (vh - bh) / 2), left: Math.max(12, (vw - bw) / 2), width: bw }
  }

  const clamp = (top: number, left: number) => ({
    top: Math.max(12, Math.min(top, vh - bh - 12)),
    left: Math.max(12, Math.min(left, vw - bw - 12)),
    width: bw,
  })

  const candidates: Array<{ top: number; left: number; width: number }> = [
    clamp(rect.top + rect.height + pad, rect.left + rect.width / 2 - bw / 2),       // 0 bottom
    clamp(rect.top - pad - bh,          rect.left + rect.width / 2 - bw / 2),       // 1 top
    clamp(rect.top + rect.height / 2 - bh / 2, rect.left + rect.width + pad),        // 2 right
    clamp(rect.top + rect.height / 2 - bh / 2, rect.left - pad - bw),                // 3 left
  ]

  const order =
    placement === 'top' ? [1, 0, 2, 3]
    : placement === 'left' ? [3, 2, 0, 1]
    : placement === 'right' ? [2, 3, 0, 1]
    : [0, 1, 2, 3]

  for (const i of order) {
    const c = candidates[i]
    if (!overlaps({ ...c, height: bh }, rect)) return c
  }
  return candidates[order[0]]
}

export default function GameTour() {
  const router = useRouter()
  const pathname = (usePathname() ?? '').replace(/\/+$/, '') || '/'

  const [active, setActive] = useState(false)
  const [index, setIndex] = useState(0)
  const [rect, setRect] = useState<Rect | null>(null)
  const [balloon, setBalloon] = useState<{ top: number; left: number; width: number } | null>(null)
  const [waiting, setWaiting] = useState(false)
  const [notFound, setNotFound] = useState(false)
  const [hasAutoOpened, setHasAutoOpened] = useState(false)

  const step = TOUR_STEPS[index]
  const isLast = index >= TOUR_STEPS.length - 1
  const rafRef = useRef<number | null>(null)
  const startedAtRef = useRef(0)
  const scrolledForStepRef = useRef<string | null>(null)

  const startTour = useCallback((from = 0) => {
    setRect(null)
    setBalloon(null)
    setNotFound(false)
    setIndex(Math.min(from, TOUR_STEPS.length - 1))
    setActive(true)
  }, [])

  useEffect(() => {
    if (!pathname.startsWith('/game')) return
    if (pathname !== '/game/home') return
    if (hasAutoOpened) return
    const saved = readSaved()
    if (saved.done) { setHasAutoOpened(true); return }
    const t = window.setTimeout(() => {
      setHasAutoOpened(true)
      startTour(Math.min(saved.step, TOUR_STEPS.length - 1))
    }, 500)
    return () => window.clearTimeout(t)
  }, [pathname, hasAutoOpened, startTour])

  useEffect(() => {
    const handler = () => {
      saveSaved({ done: false, step: 0 })
      startTour(0)
    }
    window.addEventListener('tour:open', handler)
    return () => window.removeEventListener('tour:open', handler)
  }, [startTour])

  useEffect(() => {
    if (!active) return
    saveSaved({ done: false, step: index })
  }, [active, index])

  const finish = useCallback(() => {
    setActive(false)
    setRect(null)
    setBalloon(null)
    setNotFound(false)
    saveSaved({ done: true, step: 0 })
  }, [])

  const goToIndex = useCallback((i: number) => {
    const n = Math.max(0, Math.min(i, TOUR_STEPS.length - 1))
    setRect(null)
    setBalloon(null)
    setNotFound(false)
    setIndex(n)
  }, [])

  const next = useCallback(() => {
    if (index >= TOUR_STEPS.length - 1) return finish()
    goToIndex(index + 1)
  }, [index, finish, goToIndex])

  const prev = useCallback(() => {
    if (index <= 0) return
    goToIndex(index - 1)
  }, [index, goToIndex])

  const stepOnCurrentRoute = !!step && (!step.route || step.route === pathname)

  useEffect(() => {
    if (!active || !step || !stepOnCurrentRoute) return
    setWaiting(true)
    setNotFound(false)
    startedAtRef.current = performance.now()
    scrolledForStepRef.current = null

    const loop = () => {
      const el = resolveTarget(step)
      if (el) {
        if (scrolledForStepRef.current !== step.id) {
          scrolledForStepRef.current = step.id
          ensureVisible(el)
        }
        const r = rectOf(el)
        if (isMainOrHuge(el)) {
          setRect(null)
          setBalloon(computeBalloonPosition({ top: 0, left: 0, width: window.innerWidth, height: window.innerHeight }, 'center'))
        } else {
          setRect(r)
          setBalloon(computeBalloonPosition(r, step.placement))
        }
        setWaiting(false)
        return
      }
      if (performance.now() - startedAtRef.current > MAX_WAIT_MS) {
        setRect(null)
        setBalloon(computeBalloonPosition({ top: 0, left: 0, width: window.innerWidth, height: window.innerHeight }, 'center'))
        setWaiting(false)
        setNotFound(true)
        return
      }
      rafRef.current = window.requestAnimationFrame(loop)
    }
    rafRef.current = window.requestAnimationFrame(loop)
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current) }
  }, [active, step, stepOnCurrentRoute, pathname])

  useEffect(() => {
    if (!active || !step) return
    if (step.route && step.route === pathname) return
    const matches = TOUR_STEPS
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => s.route === pathname)
    if (matches.length === 0) return
    const firstForRoute = matches[0].i
    if (firstForRoute > index) goToIndex(firstForRoute)
  }, [pathname, active, step, index, goToIndex])

  useEffect(() => {
    if (!active || !step || !stepOnCurrentRoute) return
    const recalc = () => {
      const el = resolveTarget(step)
      if (!el) return
      if (isMainOrHuge(el)) {
        setRect(null)
        setBalloon(computeBalloonPosition({ top: 0, left: 0, width: window.innerWidth, height: window.innerHeight }, 'center'))
      } else {
        const r = rectOf(el)
        setRect(r)
        setBalloon(computeBalloonPosition(r, step.placement))
      }
    }
    window.addEventListener('resize', recalc)
    window.addEventListener('scroll', recalc, true)
    return () => {
      window.removeEventListener('resize', recalc)
      window.removeEventListener('scroll', recalc, true)
    }
  }, [active, step, stepOnCurrentRoute])

  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') finish() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, finish])

  useEffect(() => {
    if (!active || !step || !stepOnCurrentRoute) return
    const mode = step.advanceOn
    if (mode !== 'click' && mode !== 'submit') return

    const inside = (t: EventTarget | null) => {
      const el = resolveTarget(step)
      return !!el && t instanceof Node && el.contains(t)
    }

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
      if (mode === 'click') {
        if (inside(e.target)) { next(); return }
        const nextStep = TOUR_STEPS[index + 1]
        if (nextStep?.route) {
          const a = (e.target as HTMLElement).closest('a')
          if (a && a.getAttribute('href') === nextStep.route) { next(); return }
        }
        if (step.goTo) {
          const btn = (e.target as HTMLElement).closest('button')
          if (btn && (btn.textContent ?? '').toLowerCase().includes('ir agora')) {
            router.push(step.goTo)
            next()
          }
        }
      }
      if (mode === 'submit') {
        if (!inside(e.target)) return
        const btn = (e.target as HTMLElement).closest('button')
        if (!btn) return
        if (step.submitButton && !(btn.textContent ?? '').toLowerCase().includes(step.submitButton.toLowerCase())) return
        if (filled()) setTimeout(() => next(), 600)
      }
    }

    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [active, step, stepOnCurrentRoute, index, next, router])

  if (!active || !step) {
    if (!pathname.startsWith('/game')) return null
    return (
      <button
        onClick={() => startTour(0)}
        className="fixed bottom-4 right-4 z-[9999] flex items-center gap-2 rounded-full border border-[#38BDF8]/50 bg-[#0B1220] px-3 py-2 text-[10px] font-black uppercase tracking-wider text-[#7DD3FC] shadow-lg shadow-black/40 hover:border-[#38BDF8] hover:text-white transition-colors"
        aria-label="Abrir tour guiado"
        title="Tour guiado"
      >
        <Compass size={14} className="text-[#38BDF8]" />
        <span className="hidden sm:inline">Tour</span>
      </button>
    )
  }

  if (!stepOnCurrentRoute) {
    return (
      <div className="fixed bottom-4 right-4 z-[9999]">
        <button
          onClick={finish}
          className="flex items-center gap-2 rounded-full border border-[#38BDF8]/50 bg-[#0B1220] px-3 py-2 text-[10px] font-black uppercase tracking-wider text-[#7DD3FC] shadow-lg shadow-black/40 hover:text-white transition-colors"
        >
          <X size={12} /> Encerrar tour
        </button>
      </div>
    )
  }

  const interactive = step.advanceOn === 'click' || step.advanceOn === 'submit'
  const canGo = !!step.goTo && notFound
  const showSpotlight = !!rect && !notFound

  return (
    <div className="fixed inset-0 z-[10000] pointer-events-none">
      {showSpotlight && rect ? (
        <>
          {/* Bloqueia cliques fora do spotlight (só nos passos não-interativos) */}
          {!interactive && <div className="absolute inset-0 pointer-events-auto" />}

          <div
            className={`absolute rounded-lg border-2 border-[#38BDF8] transition-all duration-150 ${interactive ? 'pointer-events-none' : 'pointer-events-auto'}`}
            style={{
              top: rect.top - SPOTLIGHT_PADDING,
              left: rect.left - SPOTLIGHT_PADDING,
              width: rect.width + SPOTLIGHT_PADDING * 2,
              height: rect.height + SPOTLIGHT_PADDING * 2,
              boxShadow: '0 0 0 9999px rgba(0,0,0,0.72), 0 0 24px 4px rgba(56,189,248,0.45)',
            }}
          />
        </>
      ) : (
        <div className="absolute inset-0 bg-black/70 pointer-events-auto" />
      )}

      {balloon && (
        <div
          className="pointer-events-auto absolute rounded-sm border border-[#1B2A44] bg-[#0B1220] shadow-2xl"
          style={{ top: balloon.top, left: balloon.left, width: balloon.width }}
        >
          <div className="flex items-start justify-between gap-2 border-b border-[#1B2A44] px-3 py-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <div className="w-1 h-3.5 bg-[#38BDF8] rounded-sm shrink-0" />
              <p className="text-[11px] font-bold uppercase tracking-widest text-white truncate">
                {step.title}
              </p>
            </div>
            <button onClick={finish} className="text-white/40 hover:text-white shrink-0" aria-label="Fechar tour">
              <X size={14} />
            </button>
          </div>

          <div className="px-3 py-2.5">
            <p className="text-[11px] font-mono leading-relaxed text-white/80 whitespace-pre-wrap">
              {step.body}
            </p>

            {interactive && !canGo && (
              <p className="mt-2 text-[10px] font-mono font-bold uppercase tracking-wider text-[#7DD3FC]">
                {step.hint || 'Clique no item destacado para continuar'}
              </p>
            )}

            {waiting && (
              <p className="mt-2 text-[10px] font-mono text-white/40">
                Procurando o elemento na tela…
              </p>
            )}

            {notFound && !step.goTo && (
              <p className="mt-2 text-[10px] font-mono text-yellow-400/80">
                Não encontrei o elemento nesta tela. Use o menu para abrir a página certa, ou avance.
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[#1B2A44] px-3 py-2">
            <button
              onClick={prev}
              disabled={index === 0}
              className="flex items-center gap-1 rounded-sm bg-[#101A2E] border border-[#1B2A44] px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white/70 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ChevronLeft size={12} /> Anterior
            </button>

            <button
              onClick={finish}
              className="text-[10px] font-bold uppercase tracking-wider text-white/50 hover:text-white transition-colors"
            >
              Pular
            </button>

            {canGo && step.goTo ? (
              <button
                onClick={() => { router.push(step.goTo!); next() }}
                className="flex items-center gap-1 rounded-sm bg-[#38BDF8] hover:bg-[#0284C7] text-[#05202E] px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider"
              >
                Ir agora <ChevronRight size={12} />
              </button>
            ) : interactive ? (
              <button
                onClick={next}
                className="text-[10px] font-bold uppercase tracking-wider text-white/50 hover:text-white transition-colors"
              >
                Pular passo
              </button>
            ) : (
              <button
                onClick={next}
                className="flex items-center gap-1 rounded-sm bg-[#38BDF8] hover:bg-[#0284C7] text-[#05202E] px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider"
              >
                {isLast ? 'Concluir' : 'Próximo'}
                <ChevronRight size={12} />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}