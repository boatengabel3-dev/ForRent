import type { CSSProperties } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

/**
 * Displays the Gye Nyame symbol cleanly with background removed,
 * shaded with rich metallic emerald/gold gradients that adapt automatically to Light & Dark modes.
 */
export function GyeNyameSymbol({
  className = '',
  style,
}: {
  className?: string
  style?: CSSProperties
}) {
  return (
    <span
      className={`gye-nyame-mask ${className}`.trim()}
      style={style}
      aria-hidden="true"
    />
  )
}

/**
 * Sculpted interactive 3D Adinkra Medallion housing the Gye Nyame emblem
 * inside concentric rotating geometric rings and warm brushed-gold light.
 */
export function GyeNyameCrest({
  size = 56,
  interactive = true,
  tone = 'gold',
  className = '',
}: {
  size?: number
  interactive?: boolean
  tone?: 'gold' | 'banner'
  className?: string
}) {
  const reduceMotion = useReducedMotion()

  const content = (
    <div
      className={`gye-crest gye-crest--${tone} ${className}`.trim()}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <span className="gye-crest-halo" />
      <span className="gye-crest-ring-outer" />
      <span className="gye-crest-ring-inner" />
      <GyeNyameSymbol className="gye-crest-emblem" />
    </div>
  )

  if (!interactive || reduceMotion) {
    return content
  }

  return (
    <motion.div
      className="gye-crest-motion"
      whileHover={{ scale: 1.08, rotateY: 14, rotateX: -8, y: -2 }}
      whileTap={{ scale: 0.94, rotateY: -6 }}
      transition={{ type: 'spring', stiffness: 320, damping: 20 }}
      style={{ transformPerspective: 700, display: 'inline-grid', placeItems: 'center' }}
    >
      {content}
    </motion.div>
  )
}

/**
 * Full-bleed Gye Nyame background design combining a radially masked Adinkra pattern,
 * sacred concentric orbital rings, and a sculpted 3D floating centerpiece.
 */
export function GyeNyameBackground({ subtle = false }: { subtle?: boolean }) {
  const reduceMotion = useReducedMotion()

  return (
    <div
      className={`gye-nyame-bg${subtle ? ' subtle' : ''}`}
      aria-hidden="true"
    >
      <div className="gye-nyame-aura" />
      <div className="gye-nyame-tile-layer" />
      <div className="gye-nyame-centerpiece">
        <div className="gye-nyame-orbit-outer" />
        <div className="gye-nyame-orbit-inner" />
        {reduceMotion ? (
          <GyeNyameSymbol className="gye-nyame-center-img" />
        ) : (
          <motion.div
            className="gye-nyame-float-wrap"
            animate={{
              rotateY: [-10, 10, -10],
              rotateX: [4, -4, 4],
              y: [-6, 6, -6],
              scale: [0.97, 1.04, 0.97],
            }}
            transition={{
              duration: 14,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            style={{ transformPerspective: 1000 }}
          >
            <GyeNyameSymbol className="gye-nyame-center-img" />
          </motion.div>
        )}
      </div>
    </div>
  )
}

export function MtnMomoBadge() {
  return (
    <span className="pay-logo-chip pay-chip-mtn" title="MTN Mobile Money" aria-label="MTN MoMo">
      <svg viewBox="0 0 44 26" width="38" height="22" aria-hidden="true">
        <rect width="44" height="26" rx="5" fill="#FFCC00" />
        <ellipse cx="22" cy="13" rx="17" ry="9" fill="none" stroke="#111111" strokeWidth="1.5" />
        <text
          x="22"
          y="16.5"
          textAnchor="middle"
          fontFamily="system-ui, -apple-system, sans-serif"
          fontWeight="900"
          fontSize="9.5"
          fill="#111111"
          letterSpacing="-0.3"
        >
          MTN
        </text>
      </svg>
    </span>
  )
}

export function TelecelBadge() {
  return (
    <span className="pay-logo-chip pay-chip-telecel" title="Telecel Cash" aria-label="Telecel Cash">
      <svg viewBox="0 0 44 26" width="38" height="22" aria-hidden="true">
        <rect width="44" height="26" rx="5" fill="#E60000" />
        <text
          x="22"
          y="16.5"
          textAnchor="middle"
          fontFamily="system-ui, -apple-system, sans-serif"
          fontWeight="800"
          fontSize="8.5"
          fill="#FFFFFF"
          letterSpacing="-0.2"
        >
          telecel
        </text>
      </svg>
    </span>
  )
}

export function AtMoneyBadge() {
  return (
    <span className="pay-logo-chip pay-chip-at" title="AT Money" aria-label="AT Money">
      <svg viewBox="0 0 40 26" width="34" height="22" aria-hidden="true">
        <rect width="40" height="26" rx="5" fill="#0B2E7A" />
        <circle cx="11" cy="13" r="4.5" fill="#E61E2A" />
        <text
          x="25.5"
          y="16.8"
          textAnchor="middle"
          fontFamily="system-ui, -apple-system, sans-serif"
          fontWeight="900"
          fontSize="11.5"
          fill="#FFFFFF"
        >
          AT
        </text>
      </svg>
    </span>
  )
}

export function VisaBadge() {
  return (
    <span className="pay-logo-chip pay-chip-visa" title="Visa" aria-label="Visa">
      <svg viewBox="0 0 44 26" width="38" height="22" aria-hidden="true">
        <rect width="44" height="26" rx="5" fill="#FFFFFF" stroke="#D8D4C8" strokeWidth="1" />
        <text
          x="22"
          y="16.8"
          textAnchor="middle"
          fontFamily="Georgia, serif"
          fontStyle="italic"
          fontWeight="900"
          fontSize="11"
          fill="#1A1F71"
          letterSpacing="0.4"
        >
          VISA
        </text>
      </svg>
    </span>
  )
}

export function MastercardBadge() {
  return (
    <span className="pay-logo-chip pay-chip-mc" title="Mastercard" aria-label="Mastercard">
      <svg viewBox="0 0 44 26" width="38" height="22" aria-hidden="true">
        <rect width="44" height="26" rx="5" fill="#1A1D24" />
        <circle cx="17.5" cy="13" r="6.8" fill="#EB001B" />
        <circle cx="26.5" cy="13" r="6.8" fill="#F79E1B" fillOpacity="0.92" />
      </svg>
    </span>
  )
}

export function PaystackLogoMark() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" className="paystack-mark">
      <rect x="3" y="4" width="18" height="3.2" rx="1.4" fill="#00C3F7" />
      <rect x="3" y="9" width="14" height="3.2" rx="1.4" fill="#00C3F7" />
      <rect x="3" y="14" width="18" height="3.2" rx="1.4" fill="#00C3F7" />
      <rect x="3" y="19" width="9" height="3.2" rx="1.4" fill="#011B33" className="paystack-bar-dark" />
    </svg>
  )
}

export function ChannelLogos({ channel }: { channel: 'all' | 'mobile_money' | 'card' }) {
  if (channel === 'mobile_money') {
    return (
      <div className="pay-channel-logos">
        <MtnMomoBadge />
        <TelecelBadge />
        <AtMoneyBadge />
      </div>
    )
  }
  if (channel === 'card') {
    return (
      <div className="pay-channel-logos">
        <VisaBadge />
        <MastercardBadge />
      </div>
    )
  }
  return (
    <div className="pay-channel-logos">
      <MtnMomoBadge />
      <VisaBadge />
      <MastercardBadge />
    </div>
  )
}
