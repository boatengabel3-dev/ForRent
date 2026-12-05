import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Bath,
  BedDouble,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { typeLabel } from '../lib/constants'
import { extractRentPeriod, ghs, rentPeriodUnit } from '../lib/format'
import { getCityImage } from '../lib/media'
import { isConfigured, supabase } from '../lib/supabase'
import { useToast } from '../lib/toast'
import type { PropertyCardData } from '../lib/types'

export interface ViewingBookingSheetProps {
  property: (PropertyCardData & { facilities?: string[]; rating?: number }) | null
  open: boolean
  onClose: () => void
  initialStage?: 'sheet' | 'calendar'
  onContactOwner?: () => void
}

const TIME_SLOTS = ['10:00 AM', '11:30 AM', '02:00 PM', '04:30 PM'] as const
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function parseTimeSlotToHourMin(slot: string): { hour: number; min: number } {
  const m = slot.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i)
  if (!m) return { hour: 10, min: 0 }
  let hour = Number(m[1])
  const min = Number(m[2])
  const ap = m[3].toUpperCase()
  if (ap === 'PM' && hour < 12) hour += 12
  if (ap === 'AM' && hour === 12) hour = 0
  return { hour, min }
}

function formatIcsUtc(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

function downloadViewingIcs(
  property: PropertyCardData,
  selectedDate: Date,
  timeSlot: string
) {
  const { hour, min } = parseTimeSlotToHourMin(timeSlot)
  const start = new Date(selectedDate)
  start.setHours(hour, min, 0, 0)
  const end = new Date(start.getTime() + 45 * 60 * 1000)

  const loc = [property.neighbourhood, property.city, property.region, 'Ghana']
    .filter(Boolean)
    .join(', ')

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ForRent Ghana//Property Viewing//EN',
    'BEGIN:VEVENT',
    `UID:forrent-viewing-${property.id}-${start.getTime()}@forrent.gh`,
    `DTSTAMP:${formatIcsUtc(new Date())}`,
    `DTSTART:${formatIcsUtc(start)}`,
    `DTEND:${formatIcsUtc(end)}`,
    `SUMMARY:ForRent Viewing - ${property.title.replace(/[\r\n]/g, ' ')}`,
    `LOCATION:${loc.replace(/[\r\n]/g, ' ')}`,
    `DESCRIPTION:Scheduled property inspection via ForRent Ghana (${ghs(property.monthly_rent)} / ${rentPeriodUnit(extractRentPeriod(property))}).`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `forrent-viewing-${property.city.toLowerCase().replace(/\s+/g, '-')}.ics`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function ViewingBookingSheet({
  property,
  open,
  onClose,
  initialStage = 'sheet',
  onContactOwner,
}: ViewingBookingSheetProps) {
  const { profile } = useAuth()
  const toast = useToast()

  const today = useMemo(() => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d
  }, [])

  const defaultDate = useMemo(() => {
    const d = new Date(today)
    d.setDate(d.getDate() + 2)
    return d
  }, [today])

  const [stage, setStage] = useState<'sheet' | 'calendar' | 'confirmed'>(initialStage)
  const [timeSlot, setTimeSlot] = useState<string>(TIME_SLOTS[0])
  const [viewMonth, setViewMonth] = useState<Date>(
    () => new Date(defaultDate.getFullYear(), defaultDate.getMonth(), 1)
  )
  const [selectedDate, setSelectedDate] = useState<Date>(defaultDate)
  const [submitting, setSubmitting] = useState(false)
  const [imgFailed, setImgFailed] = useState(false)

  useEffect(() => {
    if (!open) return
    setStage(initialStage)
    setTimeSlot(TIME_SLOTS[0])
    setSelectedDate(defaultDate)
    setViewMonth(new Date(defaultDate.getFullYear(), defaultDate.getMonth(), 1))
    setImgFailed(false)
  }, [open, property?.id, initialStage, defaultDate])

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear()
    const month = viewMonth.getMonth()
    const firstWeekday = new Date(year, month, 1).getDay()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const cells: (Date | null)[] = []
    for (let i = 0; i < firstWeekday; i++) cells.push(null)
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(new Date(year, month, day))
    }
    return cells
  }, [viewMonth])

  if (!property) return null

  const coverUrl = !imgFailed ? property.cover_url || getCityImage(property.city) : null
  const locationText = [property.neighbourhood, property.city, property.region]
    .filter(Boolean)
    .join(', ')

  const amenities =
    property.facilities && property.facilities.length > 0
      ? property.facilities.slice(0, 4)
      : ['Verified Owner', 'Pre-paid Meter', 'Water Storage', 'Secure Access']

  const formattedDate = selectedDate.toLocaleDateString('en-GH', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })

  const formattedMonth = viewMonth.toLocaleDateString('en-GH', {
    month: 'long',
    year: 'numeric',
  })

  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()

  const confirmAppointment = async () => {
    setSubmitting(true)
    try {
      if (
        isConfigured &&
        profile?.id &&
        profile.role === 'tenant' &&
        !property.is_seed &&
        !property.id.startsWith('showcase-')
      ) {
        const { error } = await supabase.from('property_inquiries').insert({
          property_id: property.id,
          tenant_id: profile.id,
          message: `Viewing request for ${formattedDate} at ${timeSlot}.`,
        })
        if (error) {
          toast('Appointment booked locally. Visit Details to send a direct note.', 'ok')
        }
      }
      setStage('confirmed')
    } finally {
      setSubmitting(false)
    }
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="viewing-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose()
          }}
          role="dialog"
          aria-modal="true"
          aria-label={`Book viewing for ${property.title}`}
        >
          <motion.div
            className="viewing-sheet"
            initial={{ opacity: 0, y: 42, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 28, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
          >
            <AnimatePresence mode="wait">
              {stage === 'sheet' && (
                <motion.div
                  key="stage-sheet"
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.2 }}
                  className="stack"
                  style={{ gap: '.8rem' }}
                >
                  <div className="row between" style={{ alignItems: 'center' }}>
                    <span className="small" style={{ color: 'var(--gold)', fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase' }}>
                      Schedule Inspection
                    </span>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={onClose}
                      aria-label="Close viewing sheet"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="viewing-hero-img">
                    {coverUrl && (
                      <img
                        src={coverUrl}
                        alt={property.title}
                        referrerPolicy="no-referrer"
                        onError={() => setImgFailed(true)}
                      />
                    )}
                    <div
                      style={{
                        position: 'absolute',
                        top: '.65rem',
                        left: '.65rem',
                        display: 'flex',
                        gap: '.4rem',
                      }}
                    >
                      {property.landlord_verified && (
                        <span className="badge ok">
                          <ShieldCheck size={12} /> Verified
                        </span>
                      )}
                      <span className="badge gold">
                        <Star size={11} fill="currentColor" /> {property.rating ?? '4.9'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.35rem', color: '#FFFFFF' }}>
                      {property.title}
                    </h3>
                    <p
                      className="small"
                      style={{
                        margin: '.22rem 0 0',
                        color: 'rgba(247,246,241,0.74)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '.3rem',
                      }}
                    >
                      <MapPin size={14} color="#E5BA58" />
                      {locationText}
                    </p>
                  </div>

                  <div className="row between" style={{ flexWrap: 'wrap', gap: '.5rem' }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.55rem', fontWeight: 700, color: '#E5BA58' }}>
                      {ghs(property.monthly_rent)}{' '}
                      <small style={{ fontFamily: 'var(--font-ui)', fontSize: '.78rem', color: 'rgba(247,246,241,0.7)' }}>
                        / {rentPeriodUnit(extractRentPeriod(property))}
                      </small>
                    </div>
                    <div className="row" style={{ gap: '.65rem', fontSize: '.82rem', color: 'rgba(247,246,241,0.86)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.25rem' }}>
                        <BedDouble size={14} color="#E5BA58" /> {property.bedrooms} Beds
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.25rem' }}>
                        <Bath size={14} color="#E5BA58" /> {property.bathrooms} Baths
                      </span>
                    </div>
                  </div>

                  <div className="chips">
                    <span className="chip">{typeLabel(property.property_type)}</span>
                    {amenities.slice(0, 3).map((item) => (
                      <span key={item} className="chip">
                        {item}
                      </span>
                    ))}
                  </div>

                  <div className="stack" style={{ gap: '.45rem' }}>
                    <span
                      className="small"
                      style={{
                        fontWeight: 700,
                        color: 'rgba(247,246,241,0.9)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '.35rem',
                      }}
                    >
                      <Clock size={14} color="#E5BA58" /> Preferred Time Slot
                    </span>
                    <div className="viewing-slot-grid">
                      {TIME_SLOTS.map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          className={`viewing-slot-btn${timeSlot === slot ? ' active' : ''}`}
                          onClick={() => setTimeSlot(slot)}
                        >
                          {slot}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="row" style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '.6rem', marginTop: '.2rem' }}>
                    <button
                      type="button"
                      className="btn btn-gold"
                      onClick={() => setStage('calendar')}
                    >
                      <CalendarIcon size={16} />
                      Book Viewing
                    </button>
                    {onContactOwner ? (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => {
                          onClose()
                          onContactOwner()
                        }}
                      >
                        <MessageSquare size={15} />
                        Contact Owner
                      </button>
                    ) : (
                      <Link
                        to={`/properties/${property.id}`}
                        className="btn btn-ghost"
                        onClick={onClose}
                      >
                        <MessageSquare size={15} />
                        Contact Owner
                      </Link>
                    )}
                  </div>
                </motion.div>
              )}

              {stage === 'calendar' && (
                <motion.div
                  key="stage-calendar"
                  initial={{ opacity: 0, x: 18 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.2 }}
                  className="stack"
                  style={{ gap: '.85rem' }}
                >
                  <div className="row between" style={{ alignItems: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setStage('sheet')}
                    >
                      <ChevronLeft size={15} /> Back
                    </button>
                    <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.18rem', color: '#FFFFFF' }}>
                      Pick Viewing Date
                    </strong>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={onClose}
                      aria-label="Close calendar"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div
                    className="row between"
                    style={{
                      padding: '.4rem .6rem',
                      borderRadius: '14px',
                      background: 'rgba(255,255,255,0.06)',
                      border: '1px solid rgba(255,255,255,0.12)',
                    }}
                  >
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 34, height: 34 }}
                      onClick={() =>
                        setViewMonth(
                          (m) => new Date(m.getFullYear(), m.getMonth() - 1, 1)
                        )
                      }
                      aria-label="Previous month"
                    >
                      <ChevronLeft size={15} />
                    </button>
                    <span style={{ fontWeight: 700, fontSize: '.95rem', color: '#FFFFFF' }}>
                      {formattedMonth}
                    </span>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 34, height: 34 }}
                      onClick={() =>
                        setViewMonth(
                          (m) => new Date(m.getFullYear(), m.getMonth() + 1, 1)
                        )
                      }
                      aria-label="Next month"
                    >
                      <ChevronRight size={15} />
                    </button>
                  </div>

                  <div className="lg-calendar-grid">
                    {WEEKDAYS.map((wd) => (
                      <div key={wd} className="lg-calendar-dow">
                        {wd}
                      </div>
                    ))}
                    {calendarCells.map((cell, idx) => {
                      if (!cell) return <div key={`empty-${idx}`} />
                      const isPast = cell < today
                      const active = isSameDay(cell, selectedDate)
                      return (
                        <button
                          key={cell.toISOString()}
                          type="button"
                          disabled={isPast}
                          className={`lg-calendar-day${active ? ' active' : ''}`}
                          onClick={() => setSelectedDate(cell)}
                        >
                          {cell.getDate()}
                        </button>
                      )
                    })}
                  </div>

                  <div className="viewing-slot-grid">
                    {TIME_SLOTS.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        className={`viewing-slot-btn${timeSlot === slot ? ' active' : ''}`}
                        onClick={() => setTimeSlot(slot)}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>

                  <div
                    className="small"
                    style={{
                      padding: '.65rem .85rem',
                      borderRadius: '14px',
                      background: 'rgba(229, 186, 88, 0.12)',
                      border: '1px solid rgba(229, 186, 88, 0.34)',
                      color: '#FFF4CE',
                      textAlign: 'center',
                      fontWeight: 600,
                    }}
                  >
                    {property.title} · {formattedDate} at {timeSlot}
                  </div>

                  <button
                    type="button"
                    className="btn btn-gold btn-block"
                    disabled={submitting}
                    onClick={() => void confirmAppointment()}
                  >
                    {submitting ? 'Confirming…' : 'Confirm Appointment'}
                  </button>
                </motion.div>
              )}

              {stage === 'confirmed' && (
                <motion.div
                  key="stage-confirmed"
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                  className="confirm-celebration"
                >
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={onClose}
                    aria-label="Close confirmation"
                    style={{ position: 'absolute', top: 0, right: 0 }}
                  >
                    <X size={16} />
                  </button>

                  <div className="confirm-check-stage" aria-hidden="true">
                    <span className="confirm-orbit-ring" />
                    <span className="confirm-sparkle" style={{ top: 6, left: 20, animationDelay: '0s' }} />
                    <span className="confirm-sparkle" style={{ top: 14, right: 12, animationDelay: '.25s' }} />
                    <span className="confirm-sparkle" style={{ bottom: 16, left: 10, animationDelay: '.45s' }} />
                    <span className="confirm-sparkle" style={{ bottom: 8, right: 22, animationDelay: '.65s' }} />
                    <span className="confirm-sparkle" style={{ top: 44, left: -2, animationDelay: '.35s' }} />
                    <span className="confirm-sparkle" style={{ top: 48, right: -4, animationDelay: '.55s' }} />

                    <svg
                      className="confirm-check-svg"
                      viewBox="0 0 64 64"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <circle
                        cx="32"
                        cy="32"
                        r="29"
                        fill="rgba(229, 186, 88, 0.16)"
                        stroke="#E5BA58"
                        strokeWidth="2.5"
                      />
                      <path
                        className="confirm-check-path"
                        d="M19 33L28 42L45 23"
                        stroke="#FFF3C6"
                        strokeWidth="4.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>

                  <h2 style={{ margin: 0, fontSize: '1.7rem', color: '#FFFFFF' }}>
                    Viewing Confirmed!
                  </h2>
                  <p className="small" style={{ margin: 0, color: 'rgba(247,246,241,0.82)', maxWidth: '34ch' }}>
                    Your viewing for <strong>{property.title}</strong> is scheduled for{' '}
                    <strong style={{ color: '#E5BA58' }}>
                      {formattedDate} at {timeSlot}
                    </strong>{' '}
                    ({locationText}).
                  </p>

                  <div className="stack" style={{ width: '100%', gap: '.55rem', marginTop: '.4rem' }}>
                    <button
                      type="button"
                      className="btn btn-gold btn-block"
                      onClick={() => {
                        downloadViewingIcs(property, selectedDate, timeSlot)
                        toast('Calendar invite (.ics) downloaded.', 'ok')
                      }}
                    >
                      <Download size={16} />
                      Add to Calendar
                    </button>
                    <div className="row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.55rem' }}>
                      <Link
                        to={`/properties/${property.id}`}
                        className="btn btn-ghost btn-sm"
                        onClick={onClose}
                      >
                        View Listing
                      </Link>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={onClose}
                      >
                        Back to Explore
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}
