import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Check, RotateCcw, Volume2, VolumeX, X } from 'lucide-react'
import { useAccessibility } from '../../context/AccessibilityContext'
import { useTour } from './useTour'

interface RectBox {
  top: number
  left: number
  width: number
  height: number
}

function isVisibleElement(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return false
  const style = window.getComputedStyle(el)
  if (style.display === 'none' || style.visibility === 'hidden') return false
  const op = Number.parseFloat(style.opacity || '1')
  return Number.isNaN(op) ? true : op >= 0.85
}

function findVisibleTarget(selector: string): HTMLElement | null {
  if (typeof document === 'undefined') return null
  try {
    const nodes = document.querySelectorAll(selector)
    for (const node of Array.from(nodes)) {
      if (isVisibleElement(node)) return node
    }
  } catch {
    return null
  }
  return null
}

export function TourOverlay() {
  const {
    activeTour,
    activeStep,
    stepIndex,
    isOpen,
    voiceMuted,
    isSpeaking,
    nextStep,
    prevStep,
    skipTour,
    toggleVoiceMuted,
    replayVoiceover,
  } = useTour()
  const { reducedMotion } = useAccessibility()
  const maskId = useId().replace(/:/g, '_')

  const [targetRect, setTargetRect] = useState<RectBox | null>(null)
  const [tooltipPos, setTooltipPos] = useState<{ top: number; left: number }>({ top: 80, left: 16 })
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  )
  const [confirmExit, setConfirmExit] = useState(false)
  const [locatedEl, setLocatedEl] = useState<HTMLElement | null>(null)

  const tooltipRef = useRef<HTMLDivElement | null>(null)
  const targetElRef = useRef<HTMLElement | null>(null)
  const scrolledStepIdRef = useRef<string | null>(null)

  const totalSteps = activeTour?.steps.length ?? 0
  const isFirst = stepIndex === 0
  const isLast = stepIndex >= totalSteps - 1

  const updateViewportMode = useCallback(() => {
    setIsMobile(window.innerWidth < 640)
  }, [])

  const measureTargetAndPlace = useCallback(() => {
    const el = targetElRef.current
    if (!el || !document.contains(el)) {
      setTargetRect(null)
      return
    }
    const r = el.getBoundingClientRect()
    const pad = 8
    const box: RectBox = {
      top: Math.max(4, r.top - pad),
      left: Math.max(4, r.left - pad),
      width: Math.min(window.innerWidth - 8, r.width + pad * 2),
      height: Math.min(window.innerHeight - 8, r.height + pad * 2),
    }
    setTargetRect(box)

    if (window.innerWidth < 640) return

    const tt = tooltipRef.current
    const ttW = tt?.offsetWidth || 360
    const ttH = tt?.offsetHeight || 220
    const gap = 14
    const vw = window.innerWidth
    const vh = window.innerHeight
    const pref = activeStep?.placement ?? 'auto'

    const tryBottom = () => ({
      top: box.top + box.height + gap,
      left: Math.min(Math.max(12, box.left + box.width / 2 - ttW / 2), vw - ttW - 12),
    })
    const tryTop = () => ({
      top: box.top - ttH - gap,
      left: Math.min(Math.max(12, box.left + box.width / 2 - ttW / 2), vw - ttW - 12),
    })
    const tryRight = () => ({
      top: Math.min(Math.max(12, box.top + box.height / 2 - ttH / 2), vh - ttH - 12),
      left: box.left + box.width + gap,
    })
    const tryLeft = () => ({
      top: Math.min(Math.max(12, box.top + box.height / 2 - ttH / 2), vh - ttH - 12),
      left: box.left - ttW - gap,
    })

    const fitsBottom = box.top + box.height + gap + ttH <= vh - 12
    const fitsTop = box.top - gap - ttH >= 12
    const fitsRight = box.left + box.width + gap + ttW <= vw - 12
    const fitsLeft = box.left - gap - ttW >= 12

    let chosen = tryBottom()
    if (pref === 'top' && fitsTop) chosen = tryTop()
    else if (pref === 'bottom' && fitsBottom) chosen = tryBottom()
    else if (pref === 'right' && fitsRight) chosen = tryRight()
    else if (pref === 'left' && fitsLeft) chosen = tryLeft()
    else if (fitsBottom) chosen = tryBottom()
    else if (fitsTop) chosen = tryTop()
    else if (fitsRight) chosen = tryRight()
    else if (fitsLeft) chosen = tryLeft()
    else {
      chosen = {
        top: Math.max(12, Math.min(vh - ttH - 12, box.top + box.height + 10)),
        left: Math.max(12, Math.min(vw - ttW - 12, box.left + box.width / 2 - ttW / 2)),
      }
    }

    setTooltipPos({
      top: Math.max(12, Math.min(chosen.top, Math.max(12, vh - ttH - 12))),
      left: Math.max(12, Math.min(chosen.left, Math.max(12, vw - ttW - 12))),
    })
  }, [activeStep?.placement])

  // Reset exit confirmation when step changes or tour closes
  useEffect(() => {
    setConfirmExit(false)
  }, [activeStep?.id, isOpen])

  // Find target element cleanly (wait for target route, lazy chunks & animations before spotlighting)
  useEffect(() => {
    targetElRef.current = null
    setLocatedEl(null)
    setTargetRect(null)

    if (!isOpen || !activeStep) {
      return
    }

    let cancelled = false
    let attempts = 0
    const maxAttempts = 75 // ~4.1s to allow route switch, Suspense, queries & Framer Motion settle

    const locate = () => {
      if (cancelled) return

      if (activeStep.route && window.location.pathname !== activeStep.route) {
        attempts += 1
        if (attempts < maxAttempts) {
          window.setTimeout(locate, 55)
        }
        return
      }

      const found = findVisibleTarget(activeStep.target)
      if (found) {
        targetElRef.current = found
        setLocatedEl(found)
        if (scrolledStepIdRef.current !== activeStep.id) {
          scrolledStepIdRef.current = activeStep.id
          const r = found.getBoundingClientRect()
          const inView = r.top >= 84 && r.bottom <= window.innerHeight - 96
          if (!inView) {
            found.scrollIntoView({
              block: 'center',
              inline: 'nearest',
              behavior: reducedMotion ? 'auto' : 'smooth',
            })
          }
        }
        measureTargetAndPlace()
        window.setTimeout(() => {
          if (!cancelled) measureTargetAndPlace()
        }, 180)
        window.setTimeout(() => {
          if (!cancelled) measureTargetAndPlace()
        }, 420)
        window.setTimeout(() => {
          if (!cancelled) measureTargetAndPlace()
        }, 680)
        return
      }

      attempts += 1
      if (attempts < maxAttempts) {
        window.setTimeout(locate, 55)
      } else {
        // Missing target resilience: advance automatically to the next step or finish cleanly
        nextStep()
      }
    }

    locate()

    return () => {
      cancelled = true
    }
  }, [isOpen, activeStep, reducedMotion, measureTargetAndPlace, nextStep])

  // Track window scroll (including nested scrollers via capture), resize & ResizeObserver while open
  useEffect(() => {
    if (!isOpen) return
    updateViewportMode()
    const onScrollOrResize = () => {
      updateViewportMode()
      measureTargetAndPlace()
    }
    window.addEventListener('resize', onScrollOrResize)
    window.addEventListener('orientationchange', onScrollOrResize)
    window.addEventListener('scroll', onScrollOrResize, { passive: true, capture: true })

    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined' && locatedEl) {
      ro = new ResizeObserver(onScrollOrResize)
      ro.observe(locatedEl)
    }

    return () => {
      window.removeEventListener('resize', onScrollOrResize)
      window.removeEventListener('orientationchange', onScrollOrResize)
      window.removeEventListener('scroll', onScrollOrResize, true)
      ro?.disconnect()
    }
  }, [isOpen, activeStep?.id, locatedEl, updateViewportMode, measureTargetAndPlace])

  // Re-place after tooltip renders so exact dimensions are respected
  useLayoutEffect(() => {
    if (!isOpen || !targetElRef.current) return
    measureTargetAndPlace()
  }, [isOpen, activeStep?.id, confirmExit, measureTargetAndPlace])

  // Focus dialog and handle keyboard navigation & focus trap
  useEffect(() => {
    if (!isOpen) return
    const raf = window.requestAnimationFrame(() => {
      tooltipRef.current?.focus()
    })

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (isFirst && !confirmExit) {
          setConfirmExit(true)
        } else {
          skipTour()
        }
        return
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        nextStep()
        return
      }
      if (e.key === 'ArrowLeft' && !isFirst) {
        e.preventDefault()
        prevStep()
        return
      }
      if (e.key === 'Tab' && tooltipRef.current) {
        const focusables = Array.from(
          tooltipRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => el.offsetParent !== null)
        if (!focusables.length) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen, isFirst, confirmExit, nextStep, prevStep, skipTour])

  if (typeof document === 'undefined') return null

  const handleBackdropClick = () => {
    if (isFirst && !confirmExit) {
      setConfirmExit(true)
      return
    }
    skipTour()
  }

  const pct = totalSteps > 0 ? Math.round(((stepIndex + 1) / totalSteps) * 100) : 0

  return createPortal(
    <AnimatePresence>
      {isOpen && activeTour && activeStep && targetRect && (
        <div className="tour-root" key="forrent-tour-root">
          <div className="sr-only-live" aria-live="polite">
            {`Step ${stepIndex + 1} of ${totalSteps}: ${activeStep.title}. ${activeStep.body}`}
          </div>

          <motion.svg
            className="tour-backdrop-svg"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.22 }}
            onClick={handleBackdropClick}
            aria-hidden="true"
          >
            <defs>
              <mask id={maskId}>
                <rect width="100%" height="100%" fill="white" />
                <rect
                  x={targetRect.left}
                  y={targetRect.top}
                  width={targetRect.width}
                  height={targetRect.height}
                  rx={14}
                  ry={14}
                  fill="black"
                />
              </mask>
            </defs>
            <rect
              width="100%"
              height="100%"
              fill="rgba(8, 19, 15, 0.64)"
              mask={`url(#${maskId})`}
            />
          </motion.svg>

          <div
            className="tour-spotlight-ring"
            aria-hidden="true"
            style={{
              top: targetRect.top,
              left: targetRect.left,
              width: targetRect.width,
              height: targetRect.height,
            }}
          />

          <motion.div
            ref={tooltipRef}
            className={`tour-tooltip${isMobile ? ' tour-tooltip--mobile' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="tour-step-title"
            aria-describedby="tour-step-desc"
            tabIndex={-1}
            style={isMobile ? undefined : { top: tooltipPos.top, left: tooltipPos.left }}
            initial={
              reducedMotion
                ? { opacity: 1 }
                : isMobile
                  ? { opacity: 0, y: 26 }
                  : { opacity: 0, y: 8, scale: 0.97 }
            }
            animate={
              reducedMotion
                ? { opacity: 1 }
                : isMobile
                  ? { opacity: 1, y: 0 }
                  : { opacity: 1, y: 0, scale: 1 }
            }
            exit={
              reducedMotion
                ? { opacity: 0 }
                : isMobile
                  ? { opacity: 0, y: 20 }
                  : { opacity: 0, y: 6, scale: 0.97 }
            }
            transition={{ duration: reducedMotion ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="tour-tooltip-body">
              <div className="tour-tooltip-head">
                <span className="tour-step-label">
                  Step {stepIndex + 1} of {totalSteps}
                  {isSpeaking && !voiceMuted ? ' · Speaking' : ''}
                </span>
                <div className="tour-head-actions">
                  <button
                    type="button"
                    className={`tour-icon-btn${isSpeaking && !voiceMuted ? ' is-active' : ''}`}
                    onClick={replayVoiceover}
                    aria-label="Replay step voiceover"
                    title="Listen again"
                  >
                    <RotateCcw size={14} />
                  </button>
                  <button
                    type="button"
                    className={`tour-icon-btn${voiceMuted ? ' is-muted' : ''}`}
                    onClick={toggleVoiceMuted}
                    aria-pressed={voiceMuted}
                    aria-label={voiceMuted ? 'Unmute tour voiceover' : 'Mute tour voiceover'}
                    title={voiceMuted ? 'Unmute voice guide' : 'Mute voice guide'}
                  >
                    {voiceMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                  </button>
                  <button
                    type="button"
                    className="tour-close-btn"
                    onClick={skipTour}
                    aria-label="Close tour"
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>

              <h3 id="tour-step-title" className="tour-title">
                {activeStep.title}
              </h3>
              <p id="tour-step-desc" className="tour-desc">
                {activeStep.body}
              </p>

              <div className="tour-progress-track" aria-hidden="true">
                <div className="tour-progress-fill" style={{ width: `${pct}%` }} />
              </div>

              {confirmExit && (
                <div className="tour-confirm-exit" role="alert">
                  <p>Exit the guided tour? You can replay it anytime from the help button.</p>
                  <div className="tour-confirm-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setConfirmExit(false)}
                    >
                      Stay
                    </button>
                    <button type="button" className="btn btn-gold btn-sm" onClick={skipTour}>
                      Exit tour
                    </button>
                  </div>
                </div>
              )}

              <div className="tour-footer">
                <button type="button" className="tour-skip-btn" onClick={skipTour}>
                  Skip tour
                </button>
                <div className="tour-nav-btns">
                  {!isFirst && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={prevStep}>
                      <ArrowLeft size={14} /> Back
                    </button>
                  )}
                  <button type="button" className="btn btn-gold btn-sm" onClick={nextStep}>
                    {isLast ? (
                      <>
                        Finish <Check size={14} />
                      </>
                    ) : (
                      <>
                        Next <ArrowRight size={14} />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
