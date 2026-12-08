import { HelpCircle, PlayCircle } from 'lucide-react'
import { TOUR_ANCHORS } from './anchors'
import type { TourId } from './tours'
import { useTour } from './useTour'

export function TourLauncher({
  variant = 'icon',
  tourId,
  label = 'Platform Tour',
  onLaunched,
  dataTour,
}: {
  variant?: 'icon' | 'button' | 'menuitem' | 'link' | 'mobile' | 'fs-link'
  tourId?: TourId
  label?: string
  onLaunched?: () => void
  dataTour?: string
}) {
  const { startTour } = useTour()

  const handleClick = () => {
    onLaunched?.()
    startTour(tourId)
  }

  if (variant === 'menuitem') {
    return (
      <button
        type="button"
        className="nav-account-item"
        role="menuitem"
        onClick={handleClick}
        data-tour={dataTour}
      >
        <HelpCircle size={16} />
        <span>{label}</span>
      </button>
    )
  }

  if (variant === 'mobile') {
    return (
      <button
        type="button"
        className="nav-mobile-link"
        onClick={handleClick}
        data-tour={dataTour}
        style={{ width: '100%', background: 'transparent', border: 0, textAlign: 'left', cursor: 'pointer' }}
      >
        <span className="row" style={{ gap: '.6rem' }}>
          <PlayCircle size={17} />
          <span>{label}</span>
        </span>
        <span className="small muted">Replay</span>
      </button>
    )
  }

  if (variant === 'fs-link') {
    return (
      <button
        type="button"
        className="nav-fs-meta-link"
        onClick={handleClick}
        data-tour={dataTour}
      >
        {label}
      </button>
    )
  }

  if (variant === 'link') {
    return (
      <button
        type="button"
        className="tour-launcher-link"
        onClick={handleClick}
        data-tour={dataTour}
      >
        <PlayCircle size={14} />
        <span>{label}</span>
      </button>
    )
  }

  if (variant === 'button') {
    return (
      <button
        type="button"
        className="btn btn-gold btn-sm"
        onClick={handleClick}
        data-tour={dataTour}
      >
        <PlayCircle size={15} />
        <span>{label}</span>
      </button>
    )
  }

  return (
    <button
      type="button"
      className="tour-launcher-icon"
      onClick={handleClick}
      aria-label={label}
      title={label}
      data-tour={dataTour ?? TOUR_ANCHORS.TOUR_LAUNCHER}
    >
      <HelpCircle size={16} />
      <span className="hide-m">Tour</span>
    </button>
  )
}
