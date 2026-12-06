import { type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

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

/** Fast GPU-composited stage transition for routes and checkout steps. */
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
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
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
      staggerChildren: 0.025,
    },
  },
}

const gridItemVariants = {
  hidden: { opacity: 0, y: 8 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.2, ease: 'easeOut' as const },
  },
}

/** Staggered cascade container for property & marketplace card grids. */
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
