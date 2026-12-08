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
  const staticMode = subtle || reduceMotion

  return (
    <div
      className={`gye-nyame-bg${subtle ? ' subtle' : ''}`}
      aria-hidden="true"
    >
      <div className="gye-nyame-aura" />
      <div className="gye-nyame-centerpiece">
        <div className="gye-nyame-orbit-outer" />
        <div className="gye-nyame-orbit-inner" />
        {staticMode ? (
          <GyeNyameSymbol className="gye-nyame-center-img" />
        ) : (
          <motion.div
            className="gye-nyame-float-wrap"
            animate={{
              y: [-4, 4, -4],
              scale: [0.99, 1.02, 0.99],
            }}
            transition={{
              duration: 16,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          >
            <GyeNyameSymbol className="gye-nyame-center-img" />
          </motion.div>
        )}
      </div>
    </div>
  )
}

/**
 * Architectural full-bleed background pattern composed of 9 traditional Ghanaian & West African
 * Adinkra symbols (Fihankra, Dwennimmen, Bese Saka, Akoma, Gye Nyame, Nyame Dua, Mate Masie,
 * Sankofa, and Nkyinkyim). Used exclusively on main site and dashboard layouts.
 */
export function AfricanSymbolsBackground() {
  return (
    <div className="african-symbols-bg" aria-hidden="true">
      <svg className="african-symbols-svg" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern
            id="adinkra-heritage-tile"
            width="360"
            height="360"
            patternUnits="userSpaceOnUse"
          >
            {/* Subtle woven cloth grid dividers */}
            <path
              d="M120 12 v10 M120 338 v10 M240 12 v10 M240 338 v10 M12 120 h10 M338 120 h10 M12 240 h10 M338 240 h10"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeOpacity="0.58"
              strokeLinecap="round"
            />
            <circle cx="120" cy="120" r="2.6" fill="currentColor" fillOpacity="0.55" />
            <circle cx="240" cy="120" r="2.6" fill="currentColor" fillOpacity="0.55" />
            <circle cx="120" cy="240" r="2.6" fill="currentColor" fillOpacity="0.55" />
            <circle cx="240" cy="240" r="2.6" fill="currentColor" fillOpacity="0.55" />

            {/* 1. Fihankra (Compound house — safety, security & home) at (60, 60) */}
            <g transform="translate(60 60) rotate(-6)" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="-22" y="-22" width="44" height="44" rx="4" />
              <rect x="-10" y="-10" width="20" height="20" rx="2" />
              <circle cx="-22" cy="-22" r="4.5" />
              <circle cx="22" cy="-22" r="4.5" />
              <circle cx="-22" cy="22" r="4.5" />
              <circle cx="22" cy="22" r="4.5" />
              <circle cx="0" cy="0" r="3.4" fill="currentColor" stroke="none" />
            </g>

            {/* 2. Dwennimmen (Ram's horns — strength & humility) at (180, 60) */}
            <g transform="translate(180 60) rotate(4)" fill="none" stroke="currentColor" strokeWidth="2.55" strokeLinecap="round" strokeLinejoin="round">
              <path d="M 0 -24 V 24" />
              <path d="M 0 -10 C -14 -28, -32 -16, -24 -2 C -19 7, -8 4, -10 -4 C -11 -9, -18 -9, -17 -3" />
              <path d="M 0 -10 C 14 -28, 32 -16, 24 -2 C 19 7, 8 4, 10 -4 C 11 -9, 18 -9, 17 -3" />
              <path d="M 0 10 C -14 28, -32 16, -24 2 C -19 -7, -8 -4, -10 4" />
              <path d="M 0 10 C 14 28, 32 16, 24 2 C 19 -7, 8 -4, 10 4" />
            </g>

            {/* 3. Bese Saka (Bunch of kola nuts — unity & abundance) at (300, 60) */}
            <g transform="translate(300 60) rotate(-8)" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M 0 -4 C 10 -14, 10 -26, 0 -30 C -10 -26, -10 -14, 0 -4 Z" />
              <path d="M 0 4 C 10 14, 10 26, 0 30 C -10 26, -10 14, 0 4 Z" />
              <path d="M -4 0 C -14 -10, -26 -10, -30 0 C -26 10, -14 10, -4 0 Z" />
              <path d="M 4 0 C 14 -10, 26 -10, 30 0 C 26 10, 14 10, 4 0 Z" />
              <circle cx="0" cy="0" r="5" />
            </g>

            {/* 4. Akoma (Adinkra heart — patience & goodwill) at (60, 180) */}
            <g transform="translate(60 180) rotate(6)" fill="none" stroke="currentColor" strokeWidth="2.55" strokeLinecap="round" strokeLinejoin="round">
              <path d="M 0 24 C -20 12, -28 -6, -16 -18 C -9 -25, 0 -17, 0 -8 C 0 -17, 9 -25, 16 -18 C 28 -6, 20 12, 0 24 Z" />
              <path d="M 0 -8 V 12" />
              <path d="M -9 -2 H 9" />
            </g>

            {/* 5. Gye Nyame (Crescent & double-spiral motif) at (180, 180) */}
            <g transform="translate(180 180) rotate(-4)" fill="none" stroke="currentColor" strokeWidth="2.55" strokeLinecap="round" strokeLinejoin="round">
              <path d="M -6 -26 V 26 M 6 -26 V 26" />
              <path d="M -6 -18 C -22 -22, -28 -6, -16 0 C -28 6, -22 22, -6 18" />
              <path d="M 6 -18 C 22 -22, 28 -6, 16 0 C 28 6, 22 22, 6 18" />
              <circle cx="0" cy="0" r="6" />
              <circle cx="0" cy="-22" r="3" />
              <circle cx="0" cy="22" r="3" />
            </g>

            {/* 6. Nyame Dua (God's altar — protection & sanctuary) at (300, 180) */}
            <g transform="translate(300 180) rotate(5)" fill="none" stroke="currentColor" strokeWidth="2.55" strokeLinecap="round" strokeLinejoin="round">
              <path d="M 0 22 V -22" />
              <path d="M 0 -4 C -14 -4, -18 -14, -18 -22" />
              <path d="M 0 -4 C 14 -4, 18 -14, 18 -22" />
              <path d="M -16 14 H 16" />
              <path d="M -10 22 H 10" />
              <circle cx="0" cy="-25" r="2.8" fill="currentColor" stroke="none" />
              <circle cx="-18" cy="-25" r="2.8" fill="currentColor" stroke="none" />
              <circle cx="18" cy="-25" r="2.8" fill="currentColor" stroke="none" />
            </g>

            {/* 7. Mate Masie (Four-circle wisdom & prudence) at (60, 300) */}
            <g transform="translate(60 300) rotate(-5)" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="-12" cy="-12" r="11" />
              <circle cx="12" cy="-12" r="11" />
              <circle cx="-12" cy="12" r="11" />
              <circle cx="12" cy="12" r="11" />
              <circle cx="0" cy="0" r="4.8" fill="currentColor" stroke="none" />
            </g>

            {/* 8. Sankofa (Heritage & returning to learn) at (180, 300) */}
            <g transform="translate(180 300) rotate(4)" fill="none" stroke="currentColor" strokeWidth="2.55" strokeLinecap="round" strokeLinejoin="round">
              <path d="M 0 22 C -18 14, -24 -2, -16 -14 C -10 -22, -1 -16, -4 -7 C -6 -2, -12 -3, -11 -9" />
              <path d="M 0 22 C 18 14, 24 -2, 16 -14 C 10 -22, 1 -16, 4 -7 C 6 -2, 12 -3, 11 -9" />
              <path d="M 0 -22 V 22" />
              <circle cx="0" cy="-24" r="3" />
            </g>

            {/* 9. Nkyinkyim (Twisted geometric resilience pattern) at (300, 300) */}
            <g transform="translate(300 300) rotate(-6)" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M -22 -14 L -8 -26 L 8 -10 L 22 -22" />
              <path d="M -22 4 L -8 -8 L 8 8 L 22 -4" />
              <path d="M -22 22 L -8 10 L 8 26 L 22 14" />
              <path d="M -8 -26 V 26 M 8 -26 V 26" strokeOpacity="0.6" />
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#adinkra-heritage-tile)" />
      </svg>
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
