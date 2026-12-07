import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  Bath,
  BedDouble,
  Bell,
  Bookmark,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  Heart,
  HelpCircle,
  Home as HomeIcon,
  Lightbulb,
  MapPin,
  MessageSquare,
  Phone,
  ShieldAlert,
  ShieldCheck,
  User,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { Kente } from '../../components/Common'
import { PageMeta } from '../../components/MetadataManager'

type GuideMode = 'navigation' | 'booking'

interface NavGuideItem {
  id: string
  number: string
  label: string
  barLabel: string
  shortTitle: string
  lookFor: string
  whatItDoes: string
  whenToUse: string
  whereOnPhone: string
  whereOnComputer: string
  route: string
  actionLabel: string
  icon: typeof HomeIcon
  inBottomBar: boolean
}

interface BookingGuideStep {
  id: string
  number: string
  title: string
  summary: string
  whatToLookFor: string
  tipForBeginners: string
  spokenText: string
}

const TRANSITION = { duration: 0.2, ease: [0.16, 1, 0.3, 1] as const }

export default function PlatformGuide() {
  const { profile } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const initialMode: GuideMode = searchParams.get('tab') === 'booking' ? 'booking' : 'navigation'

  const [mode, setMode] = useState<GuideMode>(initialMode)
  const [selectedNavId, setSelectedNavId] = useState<string>('home')
  const [bookingStepIdx, setBookingStepIdx] = useState<number>(0)
  const [demoTimeSlot, setDemoTimeSlot] = useState<string>('10:00 AM')
  const [demoDay, setDemoDay] = useState<number>(12)
  const [speaking, setSpeaking] = useState<boolean>(false)

  const isLandlord = profile?.role === 'landlord'

  const navItems: NavGuideItem[] = useMemo(
    () => [
      {
        id: 'home',
        number: '01',
        label: 'Home',
        barLabel: 'Home',
        shortTitle: 'Your main starting page',
        lookFor: 'The small House icon labelled "Home".',
        whatItDoes:
          'Brings you back to the front page of ForRent where you can pick a house type, open the Ghana map, or browse homes in your selected region.',
        whenToUse:
          'Tap Home whenever you feel lost or want to start searching again from the beginning.',
        whereOnPhone: 'First button on the bottom bar of your screen.',
        whereOnComputer: 'First link at the top of the page.',
        route: '/home',
        actionLabel: 'Open Home Page',
        icon: HomeIcon,
        inBottomBar: true,
      },
      {
        id: 'saved',
        number: '02',
        label: isLandlord ? 'Listings (Saved)' : 'Saved',
        barLabel: isLandlord ? 'Listings' : 'Saved',
        shortTitle: isLandlord
          ? 'Your posted houses & saved homes'
          : 'Houses you kept to look at later',
        lookFor: 'The Bookmark ribbon icon labelled "Saved" (or "Listings" for landlords).',
        whatItDoes: isLandlord
          ? 'Opens your landlord listings page so you can edit rent prices, check approvals, or open your saved favourites.'
          : 'Shows every house where you tapped the Heart button, kept neatly in one place so you can compare prices and call landlords later.',
        whenToUse:
          'Tap Saved when you want to show a house to your family or compare two homes you liked earlier.',
        whereOnPhone: 'Second button on the bottom bar of your screen.',
        whereOnComputer: 'Top menu bar labelled "Saved".',
        route: isLandlord ? '/landlord/properties' : '/saved',
        actionLabel: isLandlord ? 'Open My Listings' : 'Open Saved Homes',
        icon: Bookmark,
        inBottomBar: true,
      },
      {
        id: 'ai-chat',
        number: '03',
        label: 'AI Chat',
        barLabel: 'AI Chat',
        shortTitle: 'Ask questions in Twi or English',
        lookFor: 'The glowing Lightbulb icon labelled "AI Chat".',
        whatItDoes:
          'Opens a friendly helper you can talk to or type to in Asante Twi or English. Ask how to search, how fees work, or what a page means.',
        whenToUse:
          'Tap AI Chat anytime you are unsure what a word means or prefer hearing an explanation in Twi.',
        whereOnPhone: 'Middle button on the bottom bar of your screen.',
        whereOnComputer: 'The small Lightbulb button near the top-right corner.',
        route: '/ai-chat',
        actionLabel: 'Open AI Chat Helper',
        icon: Lightbulb,
        inBottomBar: true,
      },
      {
        id: 'alerts',
        number: '04',
        label: 'Alerts',
        barLabel: 'Alerts',
        shortTitle: 'Your updates and messages',
        lookFor: 'The Bell icon labelled "Alerts" (a small number appears when you have unread messages).',
        whatItDoes:
          'Shows important updates such as payment confirmations, viewing reminders, and replies or listing approval notices.',
        whenToUse:
          'Tap Alerts whenever you see a small number dot on the Bell or after you pay or submit a house.',
        whereOnPhone: 'Fourth button on the bottom bar of your screen.',
        whereOnComputer: 'The small Bell button near the top-right corner.',
        route: '/notifications',
        actionLabel: 'Open Alerts',
        icon: Bell,
        inBottomBar: true,
      },
      {
        id: 'profile',
        number: '05',
        label: 'Profile',
        barLabel: 'Profile',
        shortTitle: 'Your name, phone number & settings',
        lookFor: 'The Person icon labelled "Profile" (or your first name at the top-right on a computer).',
        whatItDoes:
          'Lets you update your full name, Ghanaian phone number, profile photo, and see your account settings.',
        whenToUse:
          'Tap Profile if you changed your phone number or want landlords to reach you accurately.',
        whereOnPhone: 'Last button on the right side of the bottom bar.',
        whereOnComputer: 'Tap your name at the top-right corner and choose "Profile Settings".',
        route: '/settings',
        actionLabel: 'Open Profile Settings',
        icon: User,
        inBottomBar: true,
      },
      {
        id: 'explore',
        number: '06',
        label: 'Explore & Map',
        barLabel: 'Explore',
        shortTitle: 'Filter houses by city, price & bedrooms',
        lookFor: 'The "Explore" link in the top bar, or the "Explore Map" card on the Home page.',
        whatItDoes:
          'Lists all available houses across Ghana. You can narrow down by region, city, monthly rent in Ghana Cedis, bedrooms, or view houses on a map.',
        whenToUse:
          'Tap Explore when you are ready to search carefully by budget and neighbourhood.',
        whereOnPhone: 'Open the top-right Menu (three lines) and tap "Explore", or tap "See all" on Home.',
        whereOnComputer: 'Second link at the top of the page labelled "Explore".',
        route: '/explore',
        actionLabel: 'Open Explore Houses',
        icon: Compass,
        inBottomBar: false,
      },
      {
        id: 'payments',
        number: '07',
        label: 'Payments',
        barLabel: 'Payments',
        shortTitle: 'Receipts & 30-day access pass',
        lookFor: 'The "Payments" link in the top bar or inside the Menu.',
        whatItDoes:
          'Shows every Mobile Money or card payment you have made through Paystack, along with your 30-day pass expiry date.',
        whenToUse:
          'Tap Payments to check if a recent Paystack payment went through or view your receipt number.',
        whereOnPhone: 'Open the top-right Menu (three lines) and tap "Payment History".',
        whereOnComputer: 'Top menu bar labelled "Payments".',
        route: '/payments',
        actionLabel: 'Open Payment History',
        icon: Wallet,
        inBottomBar: false,
      },
      {
        id: 'regions-contact',
        number: '08',
        label: 'Regions & Contact',
        barLabel: 'Contact',
        shortTitle: 'Switch Ghana region or message support',
        lookFor: '"Contact" in the top menu, or "Switch region" on the Home page.',
        whatItDoes:
          'Lets you switch between all 16 regions of Ghana or send a direct message to ForRent Ghana staff if you need human help.',
        whenToUse:
          'Use this when you move your search to another region (for example from Accra to Kumasi) or need help with a payment.',
        whereOnPhone: 'Open the top-right Menu (three lines) and choose "Region" or "Contact".',
        whereOnComputer: 'Top menu bar labelled "Contact", or inside your name menu.',
        route: '/contact',
        actionLabel: 'Open Contact Support',
        icon: MessageSquare,
        inBottomBar: false,
      },
    ],
    [isLandlord],
  )

  const bookingSteps: BookingGuideStep[] = useMemo(
    () => [
      {
        id: 'pick-house',
        number: '01',
        title: 'Find a house and open its page',
        summary:
          'From Home or Explore, tap any house photo or title you like. You will see more pictures, the monthly rent in Ghana Cedis (GH₵), how many months advance is required, and what utilities are included.',
        whatToLookFor: 'Any house card showing a photo, city name, and monthly rent.',
        tipForBeginners:
          'Tap the small Heart icon if you want to keep the house in your Saved list while you keep looking.',
        spokenText:
          'Step one. Find a house and open its page. From Home or Explore, tap any house photo you like. Check the rent price in Ghana Cedis, the advance months, and the bedrooms.',
      },
      {
        id: 'tap-book',
        number: '02',
        title: 'Tap the gold "Book Viewing" button',
        summary:
          'On the house page (or in Quick View), look for the bright gold button that says "Book Viewing" with a small calendar icon. Tapping it does NOT charge you any money—it simply schedules your visit to see the house.',
        whatToLookFor: 'The bright gold button labelled "Book Viewing".',
        tipForBeginners:
          'Booking a viewing is free once your ForRent pass is active. You can also tap "Contact landlord" right below it to call or WhatsApp directly.',
        spokenText:
          'Step two. Tap the bright gold Book Viewing button. This does not charge you extra money. It only helps you pick a day and time to visit and inspect the house.',
      },
      {
        id: 'pick-time',
        number: '03',
        title: 'Choose a morning or afternoon time',
        summary:
          'Four clear visit times appear on your screen: 10:00 AM, 11:30 AM, 02:00 PM, and 04:30 PM. Tap the box with the time that works best for you.',
        whatToLookFor: 'Four time buttons under "Preferred Time Slot".',
        tipForBeginners:
          'Daylight hours like 10:00 AM or 02:00 PM are best because you can clearly check the rooms, water flow, and neighbourhood.',
        spokenText:
          'Step three. Choose a morning or afternoon time, such as ten A M or two P M. Tap the time box that suits you best. Daylight hours make it easier to inspect the home.',
      },
      {
        id: 'pick-date',
        number: '04',
        title: 'Tap a date on the calendar and confirm',
        summary:
          'Pick the day you want to visit. Past dates are greyed out so you cannot pick an old date by mistake. Check the gold summary box showing the house, date, and time, then tap "Confirm Appointment".',
        whatToLookFor: 'A monthly calendar grid and the gold "Confirm Appointment" button below it.',
        tipForBeginners:
          'Always double-check the day and time in the summary line before tapping Confirm.',
        spokenText:
          'Step four. Tap any open day on the calendar. Check the summary line to make sure the house, date, and time are right, then tap Confirm Appointment.',
      },
      {
        id: 'inspect-safely',
        number: '05',
        title: 'Save your reminder and inspect in person',
        summary:
          'Once confirmed, tap "Add to Calendar" so your phone reminds you before the visit. Meet the landlord or caretaker at the property and inspect everything carefully before paying any rent.',
        whatToLookFor: 'The "Viewing Confirmed!" screen and "Add to Calendar" button.',
        tipForBeginners:
          'Golden Rule: Never send Mobile Money or rent advance before seeing the house with your own eyes.',
        spokenText:
          'Step five. Save your reminder by tapping Add to Calendar. Meet the landlord or caretaker at the property and inspect the house in person before paying any Mobile Money or rent.',
      },
    ],
    [],
  )

  const selectedNav = navItems.find((n) => n.id === selectedNavId) ?? navItems[0]
  const currentNavIndex = navItems.findIndex((n) => n.id === selectedNav.id)
  const currentBooking = bookingSteps[bookingStepIdx] ?? bookingSteps[0]

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    setSpeaking(false)
  }, [])

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  useEffect(() => {
    stopSpeech()
  }, [mode, selectedNavId, bookingStepIdx, stopSpeech])

  const toggleSpeak = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    if (speaking) {
      stopSpeech()
      return
    }
    const text =
      mode === 'navigation'
        ? `${selectedNav.label}. ${selectedNav.shortTitle}. ${selectedNav.lookFor} ${selectedNav.whatItDoes} ${selectedNav.whenToUse}`
        : currentBooking.spokenText

    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(text)
    utter.rate = 0.94
    utter.onend = () => setSpeaking(false)
    utter.onerror = () => setSpeaking(false)
    setSpeaking(true)
    window.speechSynthesis.speak(utter)
  }

  const switchMode = (next: GuideMode) => {
    setMode(next)
    setSearchParams(next === 'booking' ? { tab: 'booking' } : {}, { replace: true })
  }

  const targetDestination = (route: string) => {
    if (profile) return route
    return route === '/about' ? '/about' : '/login'
  }

  return (
    <div className="guide-page">
      <PageMeta
        title="Platform & Booking Guide | ForRent Ghana"
        description="Simple step-by-step guide explaining how Home, Saved, AI Chat, Alerts, Profile, and viewing bookings work on ForRent Ghana."
      />

      {/* Formal Editorial Header */}
      <section className="guide-hero">
        <div className="container guide-hero-inner">
          <div className="guide-hero-copy">
            <div className="guide-eyebrow">
              <span>New User Handbook</span>
              <span aria-hidden="true">·</span>
              <span>Navigation &amp; Viewing Bookings</span>
            </div>
            <h1 className="guide-title">How to use ForRent, step by step</h1>
            <p className="guide-lead">
              New to renting online? Tap any button or step below to see exactly where it takes you
              and how to book a house visit safely in plain everyday language.
            </p>
          </div>

          <div className="guide-mode-wrap" role="tablist" aria-label="Choose guide topic">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'navigation'}
              className={`guide-mode-btn${mode === 'navigation' ? ' active' : ''}`}
              onClick={() => switchMode('navigation')}
            >
              <Compass size={17} />
              <span>01. Platform Buttons</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'booking'}
              className={`guide-mode-btn${mode === 'booking' ? ' active' : ''}`}
              onClick={() => switchMode('booking')}
            >
              <Calendar size={17} />
              <span>02. How Booking Works</span>
            </button>
          </div>
        </div>
        <Kente />
      </section>

      {/* Main Interactive Walkthrough */}
      <section className="container section guide-main-section">
        <AnimatePresence mode="wait">
          {mode === 'navigation' ? (
            <motion.div
              key="guide-nav-mode"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={TRANSITION}
              className="guide-split"
            >
              {/* Left Column: Plain-Language Button Directory */}
              <div className="guide-directory" aria-label="List of navigation buttons">
                <div className="guide-section-head">
                  <h2>Every button on your screen</h2>
                  <p className="muted">
                    Select any item below to see what it looks like and when to use it.
                  </p>
                </div>

                <div className="guide-list" role="listbox" aria-label="Platform buttons">
                  {navItems.map((item) => {
                    const active = item.id === selectedNav.id
                    const Icon = item.icon
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        className={`guide-list-row${active ? ' active' : ''}`}
                        onClick={() => setSelectedNavId(item.id)}
                      >
                        <span className="guide-row-num">{item.number}</span>
                        <span className="guide-row-icon" aria-hidden="true">
                          <Icon size={19} />
                        </span>
                        <span className="guide-row-text">
                          <strong>{item.label}</strong>
                          <span>{item.shortTitle}</span>
                        </span>
                        <ArrowRight size={16} className="guide-row-arrow" aria-hidden="true" />
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Right Column: Interactive Visual Bar Replica + Layperson Explanation */}
              <div className="guide-preview-col">
                <div className="guide-panel">
                  <div className="guide-panel-top">
                    <div className="guide-meta-line">
                      <span>Button {selectedNav.number} of 08</span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedNav.inBottomBar ? 'Main Bottom Bar' : 'Menu & Top Bar'}</span>
                    </div>
                    {typeof window !== 'undefined' && 'speechSynthesis' in window && (
                      <button
                        type="button"
                        className={`guide-listen-btn${speaking ? ' active' : ''}`}
                        onClick={toggleSpeak}
                      >
                        {speaking ? <VolumeX size={16} /> : <Volume2 size={16} />}
                        <span>{speaking ? 'Stop Reading' : 'Read Aloud'}</span>
                      </button>
                    )}
                  </div>

                  {/* Interactive Tap-To-Learn Bottom Navigation Picture */}
                  <div className="guide-mock-screen" aria-label="Interactive button map">
                    <div className="guide-mock-caption">
                      Tap any button in this picture to inspect it:
                    </div>

                    <div className="guide-mock-topbar">
                      <span className="guide-mock-brand">ForRent</span>
                      <div className="guide-mock-top-links">
                        {navItems
                          .filter((n) => !n.inBottomBar)
                          .map((item) => {
                            const active = item.id === selectedNav.id
                            return (
                              <button
                                key={item.id}
                                type="button"
                                className={`guide-mock-topbtn${active ? ' active' : ''}`}
                                onClick={() => setSelectedNavId(item.id)}
                              >
                                {item.barLabel}
                              </button>
                            )
                          })}
                      </div>
                    </div>

                    <div className="guide-mock-bottombar">
                      {navItems
                        .filter((n) => n.inBottomBar)
                        .map((item) => {
                          const Icon = item.icon
                          const active = item.id === selectedNav.id
                          return (
                            <button
                              key={item.id}
                              type="button"
                              className={`guide-mock-tab${active ? ' active' : ''}`}
                              onClick={() => setSelectedNavId(item.id)}
                            >
                              <Icon size={20} strokeWidth={active ? 2.3 : 1.8} />
                              <span>{item.barLabel}</span>
                            </button>
                          )
                        })}
                    </div>
                  </div>

                  {/* Plain Explanation Area (separated by hairline dividers, zero card clutter) */}
                  <div className="guide-explain">
                    <div className="guide-explain-head">
                      <span className="guide-explain-icon" aria-hidden="true">
                        <selectedNav.icon size={24} />
                      </span>
                      <div>
                        <h3>{selectedNav.label}</h3>
                        <p className="guide-explain-sub">{selectedNav.shortTitle}</p>
                      </div>
                    </div>

                    <div className="guide-qa-list">
                      <div className="guide-qa-row">
                        <span className="guide-qa-q">What to look for</span>
                        <p className="guide-qa-a">{selectedNav.lookFor}</p>
                      </div>
                      <div className="guide-qa-row">
                        <span className="guide-qa-q">What happens when you tap it</span>
                        <p className="guide-qa-a">{selectedNav.whatItDoes}</p>
                      </div>
                      <div className="guide-qa-row">
                        <span className="guide-qa-q">When you should use it</span>
                        <p className="guide-qa-a">{selectedNav.whenToUse}</p>
                      </div>
                      <div className="guide-qa-row">
                        <span className="guide-qa-q">Where to find it</span>
                        <p className="guide-qa-a">
                          <strong>On a phone:</strong> {selectedNav.whereOnPhone}
                          <br />
                          <strong>On a computer:</strong> {selectedNav.whereOnComputer}
                        </p>
                      </div>
                    </div>

                    <div className="guide-panel-actions">
                      <Link
                        to={targetDestination(selectedNav.route)}
                        className="btn btn-gold"
                      >
                        <span>
                          {profile ? selectedNav.actionLabel : `Sign in to open ${selectedNav.label}`}
                        </span>
                        <ArrowRight size={16} />
                      </Link>
                      <div className="guide-step-pager">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={currentNavIndex <= 0}
                          onClick={() => setSelectedNavId(navItems[currentNavIndex - 1].id)}
                        >
                          <ArrowLeft size={15} />
                          <span>Previous</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            if (currentNavIndex < navItems.length - 1) {
                              setSelectedNavId(navItems[currentNavIndex + 1].id)
                            } else {
                              switchMode('booking')
                            }
                          }}
                        >
                          <span>
                            {currentNavIndex < navItems.length - 1
                              ? 'Next Button'
                              : 'Learn Booking'}
                          </span>
                          <ArrowRight size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="guide-booking-mode"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={TRANSITION}
              className="guide-split"
            >
              {/* Left Column: 5 Clear Steps of Booking */}
              <div className="guide-directory" aria-label="Steps to book a house viewing">
                <div className="guide-section-head">
                  <h2>How to book a house visit</h2>
                  <p className="muted">
                    Follow these five calm steps from picking a house to seeing it in person.
                  </p>
                </div>

                <div className="guide-list" role="listbox" aria-label="Booking steps">
                  {bookingSteps.map((step, idx) => {
                    const active = idx === bookingStepIdx
                    const done = idx < bookingStepIdx
                    return (
                      <button
                        key={step.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        className={`guide-list-row${active ? ' active' : ''}`}
                        onClick={() => setBookingStepIdx(idx)}
                      >
                        <span className={`guide-row-num${done ? ' done' : ''}`}>
                          {done ? <Check size={15} /> : step.number}
                        </span>
                        <span className="guide-row-text">
                          <strong>{step.title}</strong>
                          <span>Step {step.number} of 05</span>
                        </span>
                        <ArrowRight size={16} className="guide-row-arrow" aria-hidden="true" />
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Right Column: Interactive Visual Preview of Exact Booking Screens */}
              <div className="guide-preview-col">
                <div className="guide-panel">
                  <div className="guide-panel-top">
                    <div className="guide-meta-line">
                      <span>Booking Step {currentBooking.number} of 05</span>
                      <span aria-hidden="true">·</span>
                      <span>Free with active pass</span>
                    </div>
                    {'speechSynthesis' in window && (
                      <button
                        type="button"
                        className={`guide-listen-btn${speaking ? ' active' : ''}`}
                        onClick={toggleSpeak}
                      >
                        {speaking ? <VolumeX size={16} /> : <Volume2 size={16} />}
                        <span>{speaking ? 'Stop Reading' : 'Read Aloud'}</span>
                      </button>
                    )}
                  </div>

                  {/* Visual Stage Preview Frame */}
                  <div className="guide-booking-stage" aria-live="polite">
                    {bookingStepIdx === 0 && (
                      <div className="guide-stage-card">
                        <div className="guide-stage-caption">Example of a house listing card:</div>
                        <div className="guide-sample-house">
                          <div className="guide-sample-house-top">
                            <div>
                              <strong>2-Bedroom Self-Contained</strong>
                              <span className="guide-sample-loc">
                                <MapPin size={13} /> East Legon, Accra
                              </span>
                            </div>
                            <span className="guide-sample-heart" aria-label="Save button example">
                              <Heart size={16} />
                            </span>
                          </div>
                          <div className="guide-sample-price">
                            GH₵ 2,400 <small>/ month</small>
                          </div>
                          <div className="guide-sample-facts">
                            <span>
                              <BedDouble size={14} /> 2 Bedrooms
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              <Bath size={14} /> 2 Baths
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>12 mo. advance</span>
                          </div>
                          <div className="guide-stage-hint">
                            Tap anywhere on the house card to see full photos &amp; details.
                          </div>
                        </div>
                      </div>
                    )}

                    {bookingStepIdx === 1 && (
                      <div className="guide-stage-card">
                        <div className="guide-stage-caption">
                          Buttons you will see on the house details page:
                        </div>
                        <div className="guide-sample-actions">
                          <button
                            type="button"
                            className="btn btn-gold btn-block"
                            onClick={() => setBookingStepIdx(2)}
                          >
                            <Calendar size={17} />
                            <span>Book Viewing (Tap this to test step 3)</span>
                          </button>
                          <div className="guide-sample-btn-muted">
                            <Phone size={15} />
                            <span>Contact landlord (Call or WhatsApp)</span>
                          </div>
                          <div className="guide-sample-btn-muted">
                            <Heart size={15} />
                            <span>Save to compare later</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {bookingStepIdx === 2 && (
                      <div className="guide-stage-card">
                        <div className="guide-stage-caption">
                          Try tapping a preferred time slot below:
                        </div>
                        <div className="guide-demo-slots">
                          {['10:00 AM', '11:30 AM', '02:00 PM', '04:30 PM'].map((slot) => (
                            <button
                              key={slot}
                              type="button"
                              className={`guide-demo-slot${demoTimeSlot === slot ? ' active' : ''}`}
                              onClick={() => setDemoTimeSlot(slot)}
                            >
                              <Clock size={14} />
                              <span>{slot}</span>
                            </button>
                          ))}
                        </div>
                        <div className="guide-stage-hint">
                          Selected time: <strong>{demoTimeSlot}</strong>
                        </div>
                      </div>
                    )}

                    {bookingStepIdx === 3 && (
                      <div className="guide-stage-card">
                        <div className="guide-stage-caption">
                          Try tapping an available date, then look at the summary below:
                        </div>
                        <div className="guide-demo-cal">
                          {[8, 9, 10, 11, 12, 13, 14].map((day) => {
                            const past = day < 10
                            const active = demoDay === day
                            return (
                              <button
                                key={day}
                                type="button"
                                disabled={past}
                                className={`guide-demo-day${active ? ' active' : ''}`}
                                onClick={() => setDemoDay(day)}
                              >
                                {day}
                              </button>
                            )
                          })}
                        </div>
                        <div className="guide-demo-summary">
                          2-Bedroom House · Dec {demoDay} at {demoTimeSlot}
                        </div>
                        <button
                          type="button"
                          className="btn btn-gold btn-block"
                          onClick={() => setBookingStepIdx(4)}
                        >
                          Confirm Appointment
                        </button>
                      </div>
                    )}

                    {bookingStepIdx === 4 && (
                      <div className="guide-stage-card">
                        <div className="guide-demo-confirmed">
                          <CheckCircle2 size={32} color="var(--ok)" />
                          <strong>Viewing Confirmed!</strong>
                          <span>
                            Dec {demoDay} at {demoTimeSlot} · East Legon, Accra
                          </span>
                        </div>
                        <div className="guide-sample-btn-muted">
                          <Download size={15} />
                          <span>Add to Calendar (Saves reminder on your phone)</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Plain Explanation Area */}
                  <div className="guide-explain">
                    <div className="guide-explain-head">
                      <span className="guide-explain-num">{currentBooking.number}</span>
                      <div>
                        <h3>{currentBooking.title}</h3>
                        <p className="guide-explain-sub">{currentBooking.whatToLookFor}</p>
                      </div>
                    </div>

                    <div className="guide-qa-list">
                      <div className="guide-qa-row">
                        <span className="guide-qa-q">What to do</span>
                        <p className="guide-qa-a">{currentBooking.summary}</p>
                      </div>
                      <div className="guide-qa-row">
                        <span className="guide-qa-q">Helpful tip</span>
                        <p className="guide-qa-a">{currentBooking.tipForBeginners}</p>
                      </div>
                    </div>

                    <div className="guide-panel-actions">
                      <Link
                        to={profile ? '/explore' : '/signup'}
                        className="btn btn-gold"
                      >
                        <span>
                          {profile ? 'Browse Real Houses to Book' : 'Create Account to Start'}
                        </span>
                        <ArrowRight size={16} />
                      </Link>
                      <div className="guide-step-pager">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={bookingStepIdx <= 0}
                          onClick={() => setBookingStepIdx((i) => Math.max(0, i - 1))}
                        >
                          <ArrowLeft size={15} />
                          <span>Previous</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            if (bookingStepIdx < bookingSteps.length - 1) {
                              setBookingStepIdx((i) => i + 1)
                            } else {
                              switchMode('navigation')
                            }
                          }}
                        >
                          <span>
                            {bookingStepIdx < bookingSteps.length - 1
                              ? 'Next Step'
                              : 'Review Buttons'}
                          </span>
                          <ArrowRight size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Formal Safety & Support Charter */}
      <section className="guide-safety-band">
        <div className="container">
          <div className="guide-safety-head">
            <h2>Three simple rules to stay safe on ForRent</h2>
            <p className="muted">
              Keep these rules in mind whenever you arrange to inspect or rent a house in Ghana.
            </p>
          </div>

          <div className="guide-safety-grid">
            <div className="guide-safety-card">
              <ShieldCheck size={22} className="guide-safety-icon" aria-hidden="true" />
              <h3>01. Inspect the house in person first</h3>
              <p>
                Never send rent advance, deposit, or transport fare before walking inside the home
                and meeting the landlord or caretaker face to face.
              </p>
            </div>

            <div className="guide-safety-card">
              <ShieldAlert size={22} className="guide-safety-icon" aria-hidden="true" />
              <h3>02. Keep your Mobile Money PIN private</h3>
              <p>
                Platform pass payments go through Paystack only. No ForRent staff member or landlord
                will ever ask you for your MoMo PIN or verification code.
              </p>
            </div>

            <div className="guide-safety-card">
              <HelpCircle size={22} className="guide-safety-icon" aria-hidden="true" />
              <h3>03. Ask for help anytime</h3>
              <p>
                If a button confuses you or a listing looks suspicious, use the{' '}
                <Link to={profile ? '/ai-chat' : '/login'}>AI Chat helper</Link> in Twi or English,
                or visit our <Link to={profile ? '/contact' : '/about'}>Support desk</Link>.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
