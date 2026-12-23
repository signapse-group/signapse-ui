"use client"

import { useEffect, useRef } from "react"

type Point = readonly [number, number]

// The signal follows the perimeter in node order. The inner links stay dim.
const nodes: Point[] = [
  [34, 89],
  [65, 52],
  [103, 74],
  [138, 41],
  [164, 87],
  [131, 123],
  [91, 109],
  [58, 133],
]
const innerLinks = [
  [0, 2],
  [2, 4],
  [2, 6],
  [2, 5],
  [1, 6],
  [4, 6],
] as const

function drawSignal(ctx: CanvasRenderingContext2D, time: number) {
  const phase = ((time / 1000) * 2.6) % nodes.length
  const index = Math.floor(phase)
  const progress = phase - index
  function link([x, y]: Point, [u, v]: Point, opacity = 0.23) {
    ctx.globalAlpha = opacity
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(u, v)
    ctx.stroke()
  }
  function dot([x, y]: Point, radius: number, opacity: number) {
    ctx.globalAlpha = opacity
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.clearRect(0, 0, 200, 174)
  nodes.forEach((node, i) => link(node, nodes[(i + 1) % nodes.length]))
  for (const [i, j] of innerLinks) link(nodes[i], nodes[j])
  nodes.forEach((node, i) => {
    const age = (phase - i + nodes.length) % nodes.length
    const glow = Math.exp(-age * 1.5)
    dot(node, 2.8 + glow * 2, 0.47 + 0.53 * glow)
    dot(node, 10, glow * 0.14)
  })
  const start = nodes[index]
  const end = nodes[(index + 1) % nodes.length]
  const signal: Point = [
    start[0] + (end[0] - start[0]) * progress,
    start[1] + (end[1] - start[1]) * progress,
  ]
  link(start, signal, 0.9)
  dot(signal, 2.5, 1)
  dot(signal, 6, 0.14)
}

export function GraphLoadingSignal() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx) return
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)")
    const scale = Math.min(window.devicePixelRatio || 1, 3)
    canvas.width = 200 * scale
    canvas.height = 174 * scale
    ctx.scale(scale, scale)
    const updateInk = () => {
      ctx.strokeStyle = ctx.fillStyle = getComputedStyle(canvas).color
    }
    updateInk()
    let frame = 0
    const draw = (time: number) => {
      drawSignal(ctx, time)
      if (!motion.matches) frame = requestAnimationFrame(draw)
    }
    const restart = () => {
      cancelAnimationFrame(frame)
      draw(motion.matches ? 0 : performance.now())
    }
    const themeObserver = new MutationObserver(() => {
      updateInk()
      if (motion.matches) draw(0)
    })
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    })
    restart()
    motion.addEventListener("change", restart)
    return () => {
      themeObserver.disconnect()
      cancelAnimationFrame(frame)
      motion.removeEventListener("change", restart)
    }
  }, [])
  return (
    <canvas
      aria-hidden="true"
      ref={ref}
      className="h-auto w-50 max-w-[min(80%,32svh)] text-neutral-800 dark:text-neutral-200"
    />
  )
}
