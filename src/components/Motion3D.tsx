import { type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1]

/**
 * Lightweight interactive card container with CSS hover elevation and tactile press feedback.
 */
export function Tilt3DCard({
  children,
  className = '',
  onClick,
}: {
  children: ReactNode
  className?: string
  intensity?: number
  lift?: number
  onClick?: () => void
}) {
  return (
    <div className={`tilt-3d-wrap ${className}`.trim()} onClick={onClick}>
      {children}
    </div>
  )
}

/** Smooth upward fly-in transition for routes and views. */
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
      initial={{ opacity: 0, y: 22 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, ease: EASE_OUT_EXPO }}
    >
      {children}
    </motion.div>
  )
}

export type FlyInDirection = 'up' | 'down' | 'left' | 'right'

/**
 * Directional GPU-composited fly-in animation for sections, headings, and cards.
 * Triggers on mount when `immediate` is true, or as the element scrolls into view.
 */
export function FlyIn({
  children,
  direction = 'up',
  distance = 28,
  delay = 0,
  duration = 0.44,
  immediate = false,
  className = '',
}: {
  children: ReactNode
  direction?: FlyInDirection
  distance?: number
  delay?: number
  duration?: number
  immediate?: boolean
  className?: string
}) {
  const reduceMotion = useReducedMotion()
  if (reduceMotion) {
    return <div className={className}>{children}</div>
  }

  const offset =
    direction === 'up'
      ? { x: 0, y: distance }
      : direction === 'down'
        ? { x: 0, y: -distance }
        : direction === 'left'
          ? { x: -distance, y: 0 }
          : { x: distance, y: 0 }

  if (immediate) {
    return (
      <motion.div
        className={className}
        initial={{ opacity: 0, ...offset }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={{ duration, delay, ease: EASE_OUT_EXPO }}
      >
        {children}
      </motion.div>
    )
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, ...offset }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration, delay, ease: EASE_OUT_EXPO }}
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
    },
  },
}

const gridItemVariants = {
  hidden: { opacity: 0, y: 26, scale: 0.985 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.42, ease: EASE_OUT_EXPO },
  },
}

/** Staggered fly-in cascade container for property, region, and marketplace card grids. */
export function Stagger3DGrid({
  children,
  gridKey,
  className = 'grid cards',
  inView = false,
}: {
  children: ReactNode
  gridKey: string
  className?: string
  inView?: boolean
}) {
  const reduceMotion = useReducedMotion()
  if (reduceMotion) {
    return (
      <div key={gridKey} className={className}>
        {children}
      </div>
    )
  }
  if (inView) {
    return (
      <motion.div
        key={gridKey}
        className={className}
        variants={gridContainerVariants}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.06 }}
      >
        {children}
      </motion.div>
    )
  }
  return (
    <motion.div
      key={gridKey}
      className={className}
      variants={gridContainerVariants}
      initial="hidden"
      animate="show"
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
