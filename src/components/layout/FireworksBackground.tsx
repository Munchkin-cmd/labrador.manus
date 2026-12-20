'use client'

import { useEffect, useRef } from 'react'

type Particle = {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  color: string
  size: number
  isTrail: boolean
}

// Amarelo, branco e azul — como você pediu
const COLORS = ['#FBBF24', '#FEF3C7', '#FFFFFF', '#7DD3FC', '#38BDF8', '#EF4444', '#F472B6', '#4ADE80']

export default function FireworksBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rafRef = useRef<number | null>(null)
  const particlesRef = useRef<Particle[]>([])
  const lastSpawnRef = useRef(0)
  const reducedMotionRef = useRef(false)
  const hiddenRef = useRef(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const maybeCtx = canvas.getContext('2d')
    if (!maybeCtx) return
    // Alias não-nulo — preserva o tipo dentro das closures
    const context: CanvasRenderingContext2D = maybeCtx

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    reducedMotionRef.current = mq.matches
    const handleMQ = (e: MediaQueryListEvent) => { reducedMotionRef.current = e.matches }
    mq.addEventListener('change', handleMQ)

    const handleVisibility = () => { hiddenRef.current = document.hidden }
    document.addEventListener('visibilitychange', handleVisibility)

    let width = 0
    let height = 0
    let dpr = 1

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = window.innerWidth
      height = window.innerHeight
      canvas!.width = width * dpr
      canvas!.height = height * dpr
      canvas!.style.width = `${width}px`
      canvas!.style.height = `${height}px`
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    window.addEventListener('resize', resize)

    function spawnFirework() {
      const startX = width * (0.1 + Math.random() * 0.8)
      const startY = height + 12
      const targetY = height * (0.12 + Math.random() * 0.35)
      const targetX = startX + (Math.random() - 0.5) * width * 0.18
      const color = COLORS[Math.floor(Math.random() * COLORS.length)]

      particlesRef.current.push({
        x: startX, y: startY,
        vx: (targetX - startX) / 55,
        vy: (targetY - startY) / 55,
        life: 0, maxLife: 55,
        color, size: 2, isTrail: true,
      })
    }

    function explode(x: number, y: number, color: string) {
      const count = 36 + Math.floor(Math.random() * 28)
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.35
        const speed = 1.4 + Math.random() * 3.2
        particlesRef.current.push({
          x, y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 55 + Math.random() * 30,
          color,
          size: 1.4 + Math.random() * 1.4,
          isTrail: false,
        })
      }
    }

    function tick(now: number) {
      rafRef.current = requestAnimationFrame(tick)
      if (hiddenRef.current) return

      // Fundo: fade suave (o background base fica por baixo)
      context.fillStyle = 'rgba(5, 7, 13, 0.22)'
      context.fillRect(0, 0, width, height)

      if (!reducedMotionRef.current && now - lastSpawnRef.current > 850 + Math.random() * 700) {
        lastSpawnRef.current = now
        spawnFirework()
      }

      const particles = particlesRef.current
      const toRemove: number[] = []

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i]
        p.life++
        p.x += p.vx
        p.y += p.vy
        p.vy += p.isTrail ? 0.02 : 0.09
        p.vx *= 0.99

        if (p.isTrail && p.life >= p.maxLife) {
          explode(p.x, p.y, p.color)
          toRemove.push(i)
          continue
        }
        if (p.life >= p.maxLife) {
          toRemove.push(i)
          continue
        }

        const alpha = Math.max(0, 1 - p.life / p.maxLife)

        // Glow
        context.globalAlpha = alpha * 0.25
        context.fillStyle = p.color
        context.beginPath()
        context.arc(p.x, p.y, p.size * 3, 0, Math.PI * 2)
        context.fill()

        // Núcleo
        context.globalAlpha = alpha
        context.beginPath()
        context.arc(p.x, p.y, p.size, 0, Math.PI * 2)
        context.fill()
      }

      context.globalAlpha = 1

      for (let i = toRemove.length - 1; i >= 0; i--) {
        particles.splice(toRemove[i], 1)
      }
      if (particles.length > 900) {
        particles.splice(0, particles.length - 900)
      }
    }

    rafRef.current = requestAnimationFrame(tick)

    return () => {
      mq.removeEventListener('change', handleMQ)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('resize', resize)
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      particlesRef.current = []
    }
  }, [])

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {/* Base escura */}
      <div className="absolute inset-0 bg-[#05070D]" />

      {/* Aura sutil azul/amarela */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom,rgba(56,189,248,0.08)_0%,rgba(251,191,36,0.05)_35%,transparent_70%)]" />

      {/* Canvas dos fogos */}
      <canvas ref={canvasRef} className="absolute inset-0" />

      {/* Vinheta para não competir com o conteúdo */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(5,7,13,0.9)_100%)]" />
    </div>
  )
}