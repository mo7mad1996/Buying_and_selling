<script setup lang="ts">
/**
 * Particle network background, ported from the trueemit-elfa7s login and refined:
 * DPR-sharp, starts with 8 dots, click to add a node,
 * pauses in background tabs, still frame for reduced motion.
 */
const canvas = ref<HTMLCanvasElement>()
const { theme } = useTheme()

interface Dot { x: number; y: number; vx: number; vy: number; r: number }

let ctx: CanvasRenderingContext2D | null = null
let dots: Dot[] = []
let w = 0
let h = 0
let raf = 0
let colors = { bg: '#020e19', dot: '#018b9a', rgb: '1, 139, 154', line: 0.55, width: 1, size: 1 }
const LINK = 120
const START_DOTS = 8
const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function readColors() {
  // Dark keeps the original deep-navy + teal look. Light uses a deeper blue with stronger,
  // slightly thicker links and bigger dots so the network stays clearly visible on eggshell.
  colors = theme.value === 'dark'
    ? { bg: '#020e19', dot: '#018b9a', rgb: '1, 139, 154', line: 0.55, width: 1, size: 1 }
    : { bg: '#fdfcfb', dot: '#0b5fd6', rgb: '11, 95, 214', line: 0.85, width: 1.25, size: 1 }
}

const spawn = (x = Math.random() * w, y = Math.random() * h): Dot => ({
  x, y, vx: (Math.random() - 0.5) * 0.7, vy: (Math.random() - 0.5) * 0.7, r: 1.5 + Math.random(), // radius 1.5 to 2.5, so each dot is 3 to 5 px across
})

function resize() {
  const el = canvas.value!
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  w = el.clientWidth
  h = el.clientHeight
  el.width = w * dpr
  el.height = h * dpr
  ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
  // Start with 8 dots only; clicks add more. Keep any that drifted outside after a resize.
  while (dots.length < START_DOTS) dots.push(spawn())
  for (const d of dots) { d.x = Math.min(d.x, w); d.y = Math.min(d.y, h) }
}

function frame(move = true) {
  if (!ctx) return
  ctx.fillStyle = colors.bg
  ctx.fillRect(0, 0, w, h)

  for (const d of dots) {
    if (move) {
      d.x += d.vx
      d.y += d.vy
      if (d.x < 0 || d.x > w) d.vx *= -1
      if (d.y < 0 || d.y > h) d.vy *= -1
    }
  }

  ctx.lineWidth = colors.width
  for (let i = 0; i < dots.length; i++) {
    const a = dots[i]!
    for (let j = i + 1; j < dots.length; j++) {
      const b = dots[j]!
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      if (dist < LINK) {
        ctx.strokeStyle = `rgba(${colors.rgb}, ${(1 - dist / LINK) * colors.line})`
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
      }
    }
    ctx.fillStyle = colors.dot
    ctx.beginPath()
    ctx.arc(a.x, a.y, a.r * colors.size, 0, Math.PI * 2)
    ctx.fill()
  }
}

function loop() {
  frame()
  raf = requestAnimationFrame(loop)
}

function start() {
  cancelAnimationFrame(raf)
  if (reduce()) frame(false)
  else loop()
}

const onClick = (e: MouseEvent) => {
  const r = canvas.value!.getBoundingClientRect()
  dots.push(spawn(e.clientX - r.left, e.clientY - r.top))
  if (reduce()) frame(false)
}
const onVisibility = () => (document.hidden ? cancelAnimationFrame(raf) : start())
const onResize = () => {
  resize()
  if (reduce()) frame(false)
}

onMounted(() => {
  ctx = canvas.value!.getContext('2d')
  readColors()
  resize()
  start()
  window.addEventListener('resize', onResize)
  document.addEventListener('visibilitychange', onVisibility)
})

watch(theme, () => {
  readColors()
  if (reduce()) frame(false)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  window.removeEventListener('resize', onResize)
  document.removeEventListener('visibilitychange', onVisibility)
})

defineExpose({ onClick })
</script>

<template>
  <canvas ref="canvas" class="absolute inset-0 size-full" aria-hidden="true" @click="onClick" />
</template>
