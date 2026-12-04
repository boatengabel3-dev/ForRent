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
 * Interactive 3D perspective card with pointer-driven tilt, specular gold edge sheen,
 * and tactile 3D press feedback on click/tap.
 */
export function Tilt3DCard({
  children,
  className = '',
  intensity = 8,
  lift = -6,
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

  const sx = useSpring(mx, { stiffness: 280, damping: 22, mass: 0.55 })
  const sy = useSpring(my, { stiffness: 280, damping: 22, mass: 0.55 })

  const rotateX = useTransform(sy, [0, 1], [intensity, -intensity])
  const rotateY = useTransform(sx, [0, 1], [-intensity, intensity])
  const sheenX = useTransform(sx, [0, 1], ['0%', '100%'])
  const sheenY = useTransform(sy, [0, 1], ['0%', '100%'])
  const sheenBg = useMotionTemplate`radial-gradient(320px circle at ${sheenX} ${sheenY}, rgba(212, 168, 79, 0.2), transparent 68%)`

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
        perspective: 1100,
        rotateX,
        rotateY,
        transformStyle: 'preserve-3d',
      }}
      whileHover={{ y: lift, scale: 1.016 }}
      whileTap={{ scale: 0.974, y: 2 }}
      transition={{ type: 'spring', stiffness: 320, damping: 22 }}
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
      initial={{ opacity: 0, y: 18, rotateX: -5, scale: 0.976, transformPerspective: 1200 }}
      animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1, transformPerspective: 1200 }}
      exit={{ opacity: 0, y: -14, rotateX: 4, scale: 0.982, transformPerspective: 1200 }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      style={{ transformOrigin: 'center top' }}
    >
      {children}
    </motion.div>
  )
}

const gridContainerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.055,
      delayChildren: 0.02,
    },
  },
  exit: {
    opacity: 0,
    y: -8,
    transition: { duration: 0.2 },
  },
}

const gridItemVariants = {
  hidden: { opacity: 0, y: 18, rotateX: -7, scale: 0.96, transformPerspective: 1000 },
  show: {
    opacity: 1,
    y: 0,
    rotateX: 0,
    scale: 1,
    transformPerspective: 1000,
    transition: { duration: 0.36, ease: [0.16, 1, 0.3, 1] as const },
  },
}

/** Staggered 3D cascade container for property & marketplace card grids. */
export function Stagger3DGrid({
  children,
  gridKey,
  className = 'grid cards',
}: {
  children: ReactNode
  gridKey: string
  className?: string
}) {
  const reduceMotion = useReducedMotion()
  if (reduceMotion) {
    return (
      <div key={gridKey} className={className}>
        {children}
      </div>
    )
  }
  return (
    <motion.div
      key={gridKey}
      className={className}
      variants={gridContainerVariants}
      initial="hidden"
      animate="show"
      exit="exit"
    >
      {children}
    </motion.div>
  )
}

export function Stagger3DItem({ children, className = '' }: { children: ReactNode; className?: string }) {
  const reduceMotion = useReducedMotion()
  if (reduceMotion) {
    return <div className={className}>{children}</div>
  }
  return (
    <motion.div className={className} variants={gridItemVariants}>
      {children}
    </motion.div>
  )
}
