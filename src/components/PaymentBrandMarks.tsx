import type { CSSProperties } from 'react'

/**
 * Authentic Adinkra "Gye Nyame" symbol path (representing supremacy and enduring grace).
 * Styled cleanly for watermark tiling and architectural hero accents.
 */
export function GyeNyameSymbol({
  className = '',
  style,
}: {
  className?: string
  style?: CSSProperties
}) {
  return (
    <svg
      viewBox="0 0 120 140"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={style}
      aria-hidden="true"
    >
      {/* Top spiral horns */}
      <path
        d="M60 26 C46 26, 36 14, 24 14 C13 14, 10 26, 18 33 C24 38, 32 34, 31 27 C30 23, 26 22, 24 24"
        stroke="currentColor"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M60 26 C74 26, 84 14, 96 14 C107 14, 110 26, 102 33 C96 38, 88 34, 89 27 C90 23, 94 22, 96 24"
        stroke="currentColor"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Upper curved arms & central spine */}
      <path
        d="M44 36 C44 50, 50 58, 60 66 C70 58, 76 50, 76 36"
        stroke="currentColor"
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <path
        d="M60 18 V122"
        stroke="currentColor"
        strokeWidth="7"
        strokeLinecap="round"
      />
      {/* Central Adinkra discs */}
      <circle cx="60" cy="48" r="6.5" fill="currentColor" />
      <circle cx="60" cy="92" r="6.5" fill="currentColor" />
      {/* Waist ribs */}
      <path
        d="M42 70 C50 64, 70 64, 78 70 C70 76, 50 76, 42 70 Z"
        fill="currentColor"
      />
      {/* Lower curved arms */}
      <path
        d="M44 104 C44 90, 50 82, 60 74 C70 82, 76 90, 76 104"
        stroke="currentColor"
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      {/* Bottom spiral horns */}
      <path
        d="M60 114 C46 114, 36 126, 24 126 C13 126, 10 114, 18 107 C24 102, 32 106, 31 113 C30 117, 26 118, 24 116"
        stroke="currentColor"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M60 114 C74 114, 84 126, 96 126 C107 126, 110 114, 102 107 C96 102, 88 106, 89 113 C90 117, 94 118, 96 116"
        stroke="currentColor"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Background layer combining subtle tiled Gye Nyame pattern + large focal emblem */
export function GyeNyameBackground() {
  return (
    <div className="gye-nyame-bg" aria-hidden="true">
      <svg className="gye-nyame-tile-svg" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
        <defs>
          <pattern id="gye-nyame-pattern" width="144" height="168" patternUnits="userSpaceOnUse">
            <g transform="translate(26, 22) scale(0.76)" fill="none" stroke="currentColor">
              <path
                d="M60 26 C46 26, 36 14, 24 14 C13 14, 10 26, 18 33 C24 38, 32 34, 31 27 C30 23, 26 22, 24 24"
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M60 26 C74 26, 84 14, 96 14 C107 14, 110 26, 102 33 C96 38, 88 34, 89 27 C90 23, 94 22, 96 24"
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path d="M44 36 C44 50, 50 58, 60 66 C70 58, 76 50, 76 36" strokeWidth="5.5" strokeLinecap="round" />
              <path d="M60 18 V122" strokeWidth="6" strokeLinecap="round" />
              <circle cx="60" cy="48" r="5.5" fill="currentColor" stroke="none" />
              <circle cx="60" cy="92" r="5.5" fill="currentColor" stroke="none" />
              <path d="M42 70 C50 64, 70 64, 78 70 C70 76, 50 76, 42 70 Z" fill="currentColor" stroke="none" />
              <path d="M44 104 C44 90, 50 82, 60 74 C70 82, 76 90, 76 104" strokeWidth="5.5" strokeLinecap="round" />
              <path
                d="M60 114 C46 114, 36 126, 24 126 C13 126, 10 114, 18 107 C24 102, 32 106, 31 113 C30 117, 26 118, 24 116"
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M60 114 C74 114, 84 126, 96 126 C107 126, 110 114, 102 107 C96 102, 88 106, 89 113 C90 117, 94 118, 96 116"
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#gye-nyame-pattern)" />
      </svg>
      <div className="gye-nyame-centerpiece">
        <GyeNyameSymbol className="gye-nyame-center-svg" />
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
