import { useEffect } from 'react'

const WATER_GLASS_SELECTOR = [
  'button',
  'a.btn',
  '.btn',
  '.icon-btn',
  '.nav-toggle',
  '.nav-icon-btn',
  '.nav-account-btn',
  '.nav-currency-pill',
  '.nav-cta',
  '.nav-mobile-link',
  '.nav-account-item',
  '.nav-login-link',
  '.mbn-item',
  '.theme-toggle',
  '.a11y-btn',
  '.filter-pill',
  '.filter-chip-btn',
  '.seg-tab',
  '.lg-go-btn',
  '.lg-voice-mic',
  '.lg-account-row',
  '.twi-toggle-btn',
  '.twi-prompt-chip',
  '.viewing-slot-btn',
  '.lg-calendar-day',
  '.region-select-card',
  '.loc-tile',
  '.home-quick-tile',
  '.contact-qlink',
  '.acct',
].join(', ')

function isAppReducedMotion(): boolean {
  if (typeof window === 'undefined') return true
  if (document.documentElement.dataset.reducedMotion === 'true') return true
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

function isTargetDisabled(el: HTMLElement): boolean {
  if ((el as HTMLButtonElement).disabled) return true
  if (el.getAttribute('aria-disabled') === 'true') return true
  return false
}

function spawnWaterGlassEffect(target: HTMLElement, clientX?: number, clientY?: number) {
  if (isAppReducedMotion()) return
  const rect = target.getBoundingClientRect()
  if (rect.width < 8 || rect.height < 8) return

  const x = typeof clientX === 'number' ? clientX - rect.left : rect.width / 2
  const y = typeof clientY === 'number' ? clientY - rect.top : rect.height / 2
  const maxRadius = Math.hypot(
    Math.max(x, rect.width - x),
    Math.max(y, rect.height - y)
  )
  const diameter = Math.max(64, Math.ceil(maxRadius * 2.25))

  const computed = window.getComputedStyle(target)
  const clip = document.createElement('span')
  clip.className = 'wg-ripple-clip'
  clip.setAttribute('aria-hidden', 'true')
  clip.style.left = `${rect.left}px`
  clip.style.top = `${rect.top}px`
  clip.style.width = `${rect.width}px`
  clip.style.height = `${rect.height}px`
  clip.style.borderRadius = computed.borderRadius || '14px'

  const caustic = document.createElement('span')
  caustic.className = 'wg-water-caustic'
  caustic.style.setProperty('--wg-x', `${x}px`)
  caustic.style.setProperty('--wg-y', `${y}px`)

  const ringPrimary = document.createElement('span')
  ringPrimary.className = 'wg-water-ring'
  ringPrimary.style.left = `${x}px`
  ringPrimary.style.top = `${y}px`
  ringPrimary.style.width = `${diameter}px`
  ringPrimary.style.height = `${diameter}px`

  const ringSecondary = document.createElement('span')
  ringSecondary.className = 'wg-water-ring wg-water-ring-2'
  ringSecondary.style.left = `${x}px`
  ringSecondary.style.top = `${y}px`
  ringSecondary.style.width = `${Math.round(diameter * 0.85)}px`
  ringSecondary.style.height = `${Math.round(diameter * 0.85)}px`

  const sheen = document.createElement('span')
  sheen.className = 'wg-water-sheen'

  clip.appendChild(caustic)
  clip.appendChild(ringPrimary)
  clip.appendChild(ringSecondary)
  clip.appendChild(sheen)
  document.body.appendChild(clip)

  target.classList.add('wg-pressing')
  window.setTimeout(() => {
    target.classList.remove('wg-pressing')
  }, 260)

  window.setTimeout(() => {
    clip.remove()
  }, 720)
}

export function WaterGlassTouchEffect() {
  useEffect(() => {
    let lastTouchRippleAt = 0

    const onPointerDown = (e: PointerEvent) => {
      if (e.button > 0 && e.pointerType === 'mouse') return
      const raw = e.target as Element | null
      const target = raw?.closest?.(WATER_GLASS_SELECTOR) as HTMLElement | null
      if (!target || isTargetDisabled(target)) return
      if (e.pointerType !== 'mouse') lastTouchRippleAt = Date.now()
      spawnWaterGlassEffect(target, e.clientX, e.clientY)
    }

    const onClickFallback = (e: MouseEvent) => {
      // Catch assistive/synthetic clicks where pointerdown didn't fire
      if (Date.now() - lastTouchRippleAt < 350) return
      if (e.detail === 0) return // keyboard handled below
      const raw = e.target as Element | null
      const target = raw?.closest?.(WATER_GLASS_SELECTOR) as HTMLElement | null
      if (!target || isTargetDisabled(target)) return
      // Avoid double-spawning right after pointerdown unless none was created recently
      if (target.classList.contains('wg-pressing')) return
      spawnWaterGlassEffect(target, e.clientX, e.clientY)
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      const raw = e.target as Element | null
      const target = raw?.closest?.(WATER_GLASS_SELECTOR) as HTMLElement | null
      if (!target || isTargetDisabled(target)) return
      if (raw instanceof HTMLInputElement || raw instanceof HTMLTextAreaElement) return
      spawnWaterGlassEffect(target)
    }

    document.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true })
    document.addEventListener('click', onClickFallback, { capture: true, passive: true })
    document.addEventListener('keydown', onKeyDown, { capture: true, passive: true })
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, { capture: true })
      document.removeEventListener('click', onClickFallback, { capture: true })
      document.removeEventListener('keydown', onKeyDown, { capture: true })
    }
  }, [])

  return null
}
