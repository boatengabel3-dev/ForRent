import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Compass, Info, LogIn, UserPlus } from 'lucide-react'
import { Logo } from '../../components/Common'
import { PWAInstallButton } from '../../components/PWAInstallButton'
import { useAuth } from '../../context/AuthContext'
import { MEDIA } from '../../lib/media'

const WELCOME_VIDEO_SRC = '/assets/aistudio/WhatsApp_Video_2026-12-03_at_5.23.07_PM_6a417777.mp4'

export default function Welcome() {
  const { profile } = useAuth()
  const [videoFailed, setVideoFailed] = useState(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    const el = videoRef.current
    if (!el || videoFailed) return
    el.defaultMuted = true
    el.muted = true
    el.setAttribute('muted', '')
    el.setAttribute('playsinline', '')
    const tryPlay = () => {
      el.muted = true
      const p = el.play()
      if (p && typeof p.catch === 'function') {
        p.catch(() => {})
      }
    }
    tryPlay()
    el.addEventListener('canplay', tryPlay)
    return () => el.removeEventListener('canplay', tryPlay)
  }, [videoFailed])

  return (
    <div className="welcome-page">
      {videoFailed ? (
        <img
          src={MEDIA.heroResidence}
          alt="Modern residential apartments in East Legon, Accra, Ghana"
          className="welcome-bg"
          referrerPolicy="no-referrer"
        />
      ) : (
        <video
          ref={videoRef}
          className="welcome-bg"
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          aria-hidden="true"
          onError={() => setVideoFailed(true)}
        >
          <source src={WELCOME_VIDEO_SRC} type="video/mp4" />
        </video>
      )}
      <div className="welcome-bg-scrim" aria-hidden />
      <div className="welcome-accent" aria-hidden />

      <div className="welcome-overlay">
        <motion.header
          className="welcome-top"
          initial={{ opacity: 0, y: -18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
        >
          <Logo to={profile ? '/home' : '/'} />
        </motion.header>

        <motion.main
          className="welcome-center"
          initial={{ opacity: 0, y: 34, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.48, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
        >
          <p className="welcome-kicker">Ghana Rental Marketplace</p>
          <h1 className="welcome-title">Welcome to ForRent. Find a home that fits your life.</h1>
          <p className="welcome-lead">
            Discover reviewed rental homes, apartments, and family compounds across Ghana with
            transparent GH₵ pricing and direct landlord connections.
          </p>

          <div className="welcome-actions">
            {profile ? (
              <>
                <Link to="/home" className="btn btn-gold welcome-btn">
                  <Compass size={18} />
                  Open Website
                </Link>
                <Link to="/about" className="btn welcome-btn welcome-btn-outline">
                  <Info size={18} />
                  About ForRent
                </Link>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-gold welcome-btn">
                  <LogIn size={18} />
                  Sign In
                </Link>
                <Link to="/signup" className="btn welcome-btn welcome-btn-outline">
                  <UserPlus size={18} />
                  Create Account
                </Link>
                <Link to="/about" className="btn welcome-btn welcome-btn-outline">
                  <Info size={18} />
                  About ForRent
                </Link>
              </>
            )}
            <PWAInstallButton variant="welcome" />
          </div>

          <p className="welcome-subnote">
            {profile ? (
              <>Signed in as {profile.full_name || profile.email}.</>
            ) : (
              <>
                An account is required to browse listings and contact landlords.{' '}
                <Link to="/signup">Sign up to get started</Link>
              </>
            )}
          </p>
        </motion.main>

        <div className="welcome-foot">
          <span className="oval-divider" aria-hidden="true" />
        </div>
      </div>
    </div>
  )
}
