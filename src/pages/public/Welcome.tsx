import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Compass, Info, LogIn, UserPlus } from 'lucide-react'
import { Logo, Kente } from '../../components/Common'
import { GyeNyameSymbol } from '../../components/PaymentBrandMarks'
import { PWAInstallButton } from '../../components/PWAInstallButton'
import { useAuth } from '../../context/AuthContext'
import { MEDIA } from '../../lib/media'

const WELCOME_VIDEO_SRC = '/assets/aistudio/WhatsApp_Video_2026-12-03_at_5.23.07_PM_6a417777.mp4'

export default function Welcome() {
  const { profile } = useAuth()
  const [videoFailed, setVideoFailed] = useState(false)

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
          className="welcome-bg"
          src={WELCOME_VIDEO_SRC}
          poster={MEDIA.heroResidence}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          aria-hidden="true"
          onError={() => setVideoFailed(true)}
        />
      )}
      <div className="welcome-bg-scrim" aria-hidden />
      <motion.div
        aria-hidden="true"
        animate={{ rotateY: [-5, 5, -5], rotateX: [2, -2, 2], scale: [0.98, 1.02, 0.98] }}
        transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
        style={{
          position: 'absolute',
          right: 'clamp(1rem, 7vw, 6rem)',
          top: '50%',
          marginTop: '-170px',
          width: 'clamp(220px, 28vw, 340px)',
          aspectRatio: '736 / 694',
          color: 'var(--gold)',
          opacity: 0.11,
          pointerEvents: 'none',
          zIndex: 1,
          transformPerspective: 900,
        }}
      >
        <GyeNyameSymbol style={{ width: '100%', height: '100%' }} />
      </motion.div>
      <div className="welcome-accent" aria-hidden />

      <div className="welcome-overlay">
        <header className="welcome-top">
          <Logo to={profile ? '/home' : '/'} />
        </header>

        <motion.main
          className="welcome-center"
          initial={{ opacity: 0, y: 20, rotateX: -6, transformPerspective: 1000 }}
          animate={{ opacity: 1, y: 0, rotateX: 0 }}
          transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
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
          <Kente />
        </div>
      </div>
    </div>
  )
}
