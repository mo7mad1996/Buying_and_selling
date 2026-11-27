import gsap from 'gsap'

/**
 * v-reveal          → fades/slides the element in on mount
 * v-reveal.stagger  → does the same for each direct child, one after another
 */
export default defineNuxtPlugin((nuxtApp) => {
  const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

  nuxtApp.vueApp.directive('reveal', {
    mounted(el: HTMLElement, binding) {
      if (reduce()) return
      const targets = binding.modifiers.stagger ? Array.from(el.children) : el
      gsap.from(targets, {
        opacity: 0,
        y: 14,
        duration: 0.5,
        ease: 'power3.out',
        stagger: binding.modifiers.stagger ? 0.05 : 0,
        delay: Number(binding.value) || 0,
        clearProps: 'opacity,transform',
      })
    },
  })

  return { provide: { gsap } }
})
