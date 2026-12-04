import { useRef, type ReactNode } from 'react'
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'framer-motion'

/**
 * Interactive 3D perspective card with pointer-driven tilt, subtle depth sheen,
 * and tactile 3D press feedback on click.
 */
export function Tilt3DCard({
  children,
  className = '',
  intensity = 7,
  lift = -5,
  onClick,
}: {
  children: ReactNode
  className?: string
  intensity?: number
  lift?: number
  onClick?: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const reduceMotion = useReducedMotion()
  const mx = useMotionValue(0.5)
  const my = useMotionValue(0.5)

  const sx = useSpring(mx, { stiffness: 260, damping: 24, mass: 0.6 })
  const sy = useSpring(my, { stiffness: 260, damping: 24, mass: 0.6 })

  const rotateX = useTransform(sy, [0, 1], [intensity, -intensity])
  const rotateY = useTransform(sx, [0, 1], [-intensity, intensity])
  const sheenX = useTransform(sx, [0, 1], ['0%', '100%'])
  const sheenY = useTransform(sy, [0, 1], ['0%', '100%'])
  const sheenBg = useMotionTemplate`radial-gradient(280px circle at ${sheenX} ${sheenY}, rgba(212, 168, 79, 0.14), transparent 70%)`

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduceMotion || e.pointerType === 'touch' || !ref.current) return
    const rect = ref.current.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    mx.set((e.clientX - rect.left) / rect.width)
    my.set((e.clientY - rect.top) / rect.height)
  }

  const handleLeave = () => {
    mx.set(0.5)
    my.set(0.5)
  }

  if (reduceMotion) {
    return (
      <div className={className} onClick={onClick}>
        {children}
      </div>
    )
  }

  return (
    <motion.div
      ref={ref}
      className={`tilt-3d-wrap ${className}`.trim()}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      onClick={onClick}
      style={{
        perspective: 1000,
        rotateX,
        rotateY,
        transformStyle: 'preserve-3d',
      }}
      whileHover={{ y: lift, scale: 1.012 }}
      whileTap={{ scale: 0.982, y: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
    >
      <motion.div
        className="tilt-3d-sheen"
        aria-hidden="true"
        style={{ background: sheenBg }}
      />
      {children}
    </motion.div>
  )
}

/** Smooth 3D perspective stage transition for pages, tabs, and checkout steps. */
export function Stage3D({
  children,
  stageKey,
  className = '',
}: {
  children: ReactNode
  stageKey: string
  className?: string
}) {
  const reduceMotion = useReducedMotion()
  if (reduceMotion) {
    return <div className={className}>{children}</div>
  }
  return (
    <motion.div
      key={stageKey}
      className={className}
      initial={{ opacity: 0, y: 14, rotateX: -6, scale: 0.985, transformPerspective: 1100 }}
      animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
      exit={{ opacity: 0, y: -12, rotateX: 5, scale: 0.985, transformPerspective: 1100 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      style={{ transformOrigin: 'center top' }}
    >
      {children}
    </motion.div>
  )
}
