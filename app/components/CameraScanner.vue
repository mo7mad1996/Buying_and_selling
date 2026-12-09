<script setup lang="ts">
import gsap from 'gsap'

/**
 * Full-screen camera scanner for QR codes and barcodes.
 * Uses the browser's built-in BarcodeDetector when available (fast on Android),
 * otherwise ZXing (pure JS, works offline). Emits the first code it reads.
 */
const open = defineModel<boolean>({ default: false })
const emit = defineEmits<{ detected: [code: string] }>()

type State = 'starting' | 'scanning' | 'insecure' | 'denied' | 'nocamera' | 'error'
const state = ref<State>('starting')
const video = ref<HTMLVideoElement>()
const root = ref<HTMLElement>()
const line = ref<HTMLElement>()

let stream: MediaStream | null = null
let raf = 0
let stopZxing: (() => void) | null = null
let done = false

const FORMATS = ['qr_code', 'code_128', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_39', 'code_93', 'itf', 'codabar', 'data_matrix']

/* success beep, loaded ahead so it plays the moment a code is read */
const beep = new Audio('/scanner-sound.mp3')
beep.preload = 'auto'

function found(code: string) {
  if (done || !code) return
  done = true
  navigator.vibrate?.(70)
  beep.currentTime = 0
  beep.play().catch(() => {})
  emit('detected', code.trim())
  close()
}

async function start() {
  done = false
  state.value = 'starting'
  // Phones only expose the camera on https (or localhost) pages.
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    state.value = 'insecure'
    return
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    })
  } catch (e: any) {
    state.value = e?.name === 'NotAllowedError' ? 'denied' : e?.name === 'NotFoundError' ? 'nocamera' : 'error'
    return
  }
  if (!open.value || !video.value) return stop()
  video.value.srcObject = stream
  await video.value.play().catch(() => {})
  state.value = 'scanning'
  animateLine()

  const Native = (window as any).BarcodeDetector
  const supported: string[] = Native ? await Native.getSupportedFormats?.().catch(() => []) : []
  const formats = FORMATS.filter((f) => supported.includes(f))
  if (Native && formats.includes('qr_code')) {
    const detector = new Native({ formats })
    let last = 0
    const tick = async (t: number) => {
      if (done || !video.value) return
      if (t - last > 150 && video.value.readyState >= 2) {
        last = t
        try {
          const codes = await detector.detect(video.value)
          if (codes[0]?.rawValue) return found(codes[0].rawValue)
        } catch {}
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
  } else {
    // ZXing reads from the same video element; loaded only when needed.
    const { BrowserMultiFormatReader } = await import('@zxing/browser')
    if (done || !video.value) return
    const reader = new BrowserMultiFormatReader()
    const controls = await reader.decodeFromVideoElement(video.value, (result) => {
      if (result) found(result.getText())
    })
    stopZxing = () => controls.stop()
  }
}

function stop() {
  cancelAnimationFrame(raf)
  stopZxing?.()
  stopZxing = null
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
  gsap.killTweensOf(line.value ?? {})
}

function close() {
  open.value = false
}

function animateLine() {
  nextTick(() => {
    if (!line.value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    gsap.fromTo(line.value, { top: '8%' }, { top: '92%', duration: 1.6, ease: 'sine.inOut', repeat: -1, yoyo: true })
  })
}

watch(open, async (v) => {
  if (v) {
    await nextTick()
    if (root.value) gsap.fromTo(root.value, { opacity: 0 }, { opacity: 1, duration: 0.25 })
    start()
  } else stop()
})

const onKey = (e: KeyboardEvent) => open.value && e.key === 'Escape' && close()
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  stop()
})

const lanUrl = computed(() => String(useRuntimeConfig().public.lanUrl || ''))
</script>

<template>
  <Teleport to="body">
    <div v-if="open" ref="root" class="fixed inset-0 z-[60] flex flex-col bg-black text-white" role="dialog" aria-modal="true" :aria-label="$t('scan.title')">
      <video ref="video" class="absolute inset-0 size-full object-cover" playsinline muted autoplay />

      <!-- Viewfinder -->
      <div v-if="state === 'scanning' || state === 'starting'" class="pointer-events-none absolute inset-0 grid place-items-center">
        <div class="relative aspect-square w-[min(72vw,320px)] rounded-3xl shadow-[0_0_0_100vmax_rgba(0,0,0,0.55)]">
          <span class="absolute -top-0.5 -left-0.5 size-10 rounded-tl-3xl border-t-4 border-l-4 border-white" />
          <span class="absolute -top-0.5 -right-0.5 size-10 rounded-tr-3xl border-t-4 border-r-4 border-white" />
          <span class="absolute -bottom-0.5 -left-0.5 size-10 rounded-bl-3xl border-b-4 border-l-4 border-white" />
          <span class="absolute -right-0.5 -bottom-0.5 size-10 rounded-br-3xl border-r-4 border-b-4 border-white" />
          <span v-if="state === 'scanning'" ref="line" class="absolute inset-x-6 top-[8%] h-0.5 rounded-full bg-[#5a9dff] shadow-[0_0_18px_4px_rgba(90,157,255,0.7)]" />
        </div>
      </div>

      <!-- Top bar -->
      <div class="relative flex items-center justify-between gap-3 p-4">
        <div>
          <div class="text-[15px] font-semibold">{{ $t('scan.title') }}</div>
          <div class="text-xs text-white/70">{{ $t('scan.hint') }}</div>
        </div>
        <button type="button" class="grid size-10 place-items-center rounded-full bg-white/15 backdrop-blur" :aria-label="$t('common.close')" @click="close">
          <AppIcon name="lucide:x" :size="20" />
        </button>
      </div>

      <!-- Problems -->
      <div v-if="!['scanning', 'starting'].includes(state)" class="relative m-auto max-w-sm px-6 text-center">
        <span class="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-white/10"><AppIcon name="lucide:camera" :size="26" /></span>
        <p class="m-0 text-[15px] leading-relaxed">{{ $t(`scan.${state}`) }}</p>
        <a v-if="state === 'insecure' && lanUrl" :href="lanUrl" class="mt-4 inline-block font-mono text-sm text-[#8fbcff]">{{ lanUrl }}</a>
        <button type="button" class="btn mt-6 bg-white! text-black!" @click="close">{{ $t('common.close') }}</button>
      </div>
    </div>
  </Teleport>
</template>
